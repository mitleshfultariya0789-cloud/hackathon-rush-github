import { describe, it, expect, vi, afterEach } from "vitest";
import {
  rewriteWithLLM,
  rewriteBatch,
  sanitizeLlmOutput,
  _resetLlmBudgetForTest,
} from "@/lib/llm";
import { rateLimit, getClientIP, cleanupRateLimit } from "@/lib/rateLimit";
import { getServerEnv, _resetEnvCacheForTest } from "@/lib/env";

describe("Server Env Validation (lib/env.ts)", () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
    _resetEnvCacheForTest();
  });

  it("defaults safely when env vars are unset", () => {
    delete process.env.USE_LLM;
    delete process.env.OPENAI_API_KEY;
    _resetEnvCacheForTest();
    const env = getServerEnv();
    expect(env.USE_LLM).toBe("false");
    expect(env.OPENAI_API_KEY).toBe("");
    expect(env.LLM_DAILY_CAP).toBe(100);
  });

  it("falls back safely on invalid USE_LLM value instead of crashing", () => {
    process.env.USE_LLM = "invalid_bool";
    _resetEnvCacheForTest();
    const env = getServerEnv();
    expect(env.USE_LLM).toBe("false");
  });
});

describe("LLM Wrapper (lib/llm.ts)", () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
    _resetEnvCacheForTest();
    _resetLlmBudgetForTest();
    vi.restoreAllMocks();
  });

  it("returns original text immediately when USE_LLM=false", async () => {
    process.env.USE_LLM = "false";
    process.env.OPENAI_API_KEY = "test-placeholder-value";
    _resetEnvCacheForTest();
    const out = await rewriteWithLLM("Original message", "context");
    expect(out).toBe("Original message");
  });

  it("falls back safely when USE_LLM=true with wrong key / network error", async () => {
    process.env.USE_LLM = "true";
    process.env.OPENAI_API_KEY = "invalid-key";
    _resetEnvCacheForTest();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 401 })
    );

    const out = await rewriteWithLLM("Fallback text", "context");
    expect(out).toBe("Fallback text");
  });

  it("falls back safely when fetch rejects or throws", async () => {
    process.env.USE_LLM = "true";
    process.env.ANTHROPIC_API_KEY = "invalid-key";
    _resetEnvCacheForTest();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Network error"))
    );

    const batch = await rewriteBatch([
      { text: "Msg 1", context: "ctx" },
      { text: "Msg 2", context: "ctx" },
    ]);
    expect(batch).toEqual(["Msg 1", "Msg 2"]);
  });

  it("strips HTML, URLs, and javascript: URIs from LLM output and enforces daily cap", async () => {
    expect(
      sanitizeLlmOutput('<script>alert(1)</script>Check https://evil.example and javascript:void(0) ok')
    ).toBe("alert(1)Check and void(0) ok");

    process.env.USE_LLM = "true";
    process.env.OPENAI_API_KEY = "test-key";
    process.env.LLM_DAILY_CAP = "1";
    _resetEnvCacheForTest();
    _resetLlmBudgetForTest();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: "<b>Clean</b> https://bad.test response!" } }],
        }),
      })
    );

    const first = await rewriteWithLLM("Original", "ctx", "1.2.3.4");
    expect(first).toBe("Clean response!");

    // Second call hits daily cap (1) and falls back to rule-based original text
    const second = await rewriteWithLLM("Fallback", "ctx", "1.2.3.4");
    expect(second).toBe("Fallback");
  });
});

describe("Rate Limiter (lib/rateLimit.ts)", () => {
  it("allows up to max requests per IP and blocks beyond max", () => {
    const testIp = `10.0.0.${Math.floor(Math.random() * 200) + 1}`;
    for (let i = 0; i < 5; i++) {
      const res = rateLimit(testIp, 5, 60_000);
      expect(res.allowed).toBe(true);
    }
    const blocked = rateLimit(testIp, 5, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it("extracts client IP from x-forwarded-for or defaults to 127.0.0.1", () => {
    const req1 = new Request("http://localhost", {
      headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" },
    });
    expect(getClientIP(req1)).toBe("203.0.113.5");

    const req2 = new Request("http://localhost");
    expect(getClientIP(req2)).toBe("127.0.0.1");
    cleanupRateLimit();
  });
});
