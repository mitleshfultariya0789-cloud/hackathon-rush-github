import { spawn, execSync } from "child_process";
import http from "http";
import assert from "assert";

const PORT = 3105;

function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(url, () => resolve(true));
      req.on("error", () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error("Server start timeout"));
        } else {
          setTimeout(check, 300);
        }
      });
      req.end();
    };
    check();
  });
}

async function main() {
  const server = spawn("cmd.exe", ["/c", `npx next start -p ${PORT}`], {
    stdio: "pipe",
    detached: false,
  });

  let exitCode = 0;
  try {
    await waitForServer(`http://127.0.0.1:${PORT}`);
    const base = `http://127.0.0.1:${PORT}`;

    // 1. HTTP Methods (405)
    assert.strictEqual((await fetch(`${base}/api/score`, { method: "GET" })).status, 405);
    assert.strictEqual((await fetch(`${base}/api/crew/chat`, { method: "DELETE" })).status, 405);
    assert.strictEqual((await fetch(`${base}/api/problem/draw`, { method: "POST" })).status, 405);
    console.log("PASS: Wrong HTTP methods rejected with 405");

    // 2. Content-Type check (415)
    const ctRes = await fetch(`${base}/api/score`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ problemId: "prob-01" }),
    });
    assert.strictEqual(ctRes.status, 415);
    console.log("PASS: Non-JSON Content-Type rejected with 415");

    // 3. Cross-origin check (403)
    const corsRes = await fetch(`${base}/api/score`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil-attacker.example",
      },
      body: JSON.stringify({ problemId: "prob-01" }),
    });
    assert.strictEqual(corsRes.status, 403);
    assert.strictEqual(corsRes.headers.get("access-control-allow-origin"), null);
    console.log("PASS: Cross-origin request rejected with 403 and no wildcard CORS");

    // 4. Malicious JSON payloads (prototype pollution, deep nesting, unknown fields, SQLi, XSS, unicode, null bytes)
    const maliciousPayloads = [
      { label: "__proto__ pollution", body: '{"__proto__":{"polluted":true},"phase":"stack"}' },
      { label: "constructor pollution", body: '{"constructor":{"prototype":{"x":1}}}' },
      { label: "unknown strict field", body: JSON.stringify({ phase: "stack", meters: { execution: 10, feasibility: 10, b2b: 10, pitch: 10 }, selectedTechIds: [], selectedFeatureIds: [], extraEvilField: 123 }) },
      { label: "deep nesting > 8", body: JSON.stringify({ a: { b: { c: { d: { e: { f: { g: { h: { i: { j: 1 } } } } } } } } } }) },
      { label: "null byte injection", body: JSON.stringify({ phase: "stack\u0000", meters: { execution: 10, feasibility: 10, b2b: 10, pitch: 10 }, selectedTechIds: [], selectedFeatureIds: [] }) },
      { label: "oversized string 20k", body: JSON.stringify({ trigger: "A".repeat(20_000) }) },
    ];

    for (const mp of maliciousPayloads) {
      const res = await fetch(`${base}/api/organizer/recommend`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.1" },
        body: mp.body,
      });
      assert.strictEqual(res.status, 400, `${mp.label} expected 400, got ${res.status}`);
    }
    console.log("PASS: Prototype pollution, strict unknown fields, deep nesting, null bytes, and 20k strings rejected with 400");

    // 5. SQLi, script tags, and RTL unicode safely handled (rejected or sanitized without crash)
    const xssSqlRes = await fetch(`${base}/api/crew/poll`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.2" },
      body: JSON.stringify({
        stateSummary: {
          phase: "building",
          meters: { execution: 50, feasibility: 50, b2b: 50, pitch: 50 },
          hoursRemaining: 10,
          crewEnergy: { "crew-1": 80 },
          crewMorale: { "crew-1": 80 },
          selectedTechIds: ["tech-01"],
          selectedFeatureIds: ["feat-01"],
        },
        question: "<script>alert(1)</script>'; DROP TABLE users; -- \u202E",
        options: ["Yes", "No"],
      }),
    });
    assert.strictEqual(xssSqlRes.status, 200);
    console.log("PASS: SQLi / XSS / RTL unicode payloads safely handled with zero crash");

    // 6. Server-side /api/score integrity: ignores forged score/meters and recalculates from choices
    const integrityRes = await fetch(`${base}/api/score`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.3" },
      body: JSON.stringify({
        problemId: "prob-01",
        selectedTechIds: ["tech-01"],
        completedFeatureIds: ["feat-15"],
        eventChoices: [],
        qaChoices: [{ qIndex: 0, answerIndex: 2 }],
        slideOrder: ["slide-ask", "slide-tech", "slide-market", "slide-team", "slide-problem"],
        hoursUsed: 1,
        totalHours: 36,
      }),
    });
    assert.strictEqual(integrityRes.status, 200);
    const scoreJson = await integrityRes.json();
    assert.ok(scoreJson.score < 25, `Expected low authoritative score for bad choices, got ${scoreJson.score}`);

    // Forging extra meters field must be rejected by strict schema
    const forgedRes = await fetch(`${base}/api/score`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.8.8.4" },
      body: JSON.stringify({
        problemId: "prob-01",
        selectedTechIds: ["tech-01"],
        completedFeatureIds: ["feat-15"],
        eventChoices: [],
        qaChoices: [],
        slideOrder: ["slide-problem", "slide-solution", "slide-demo", "slide-market", "slide-ask"],
        hoursUsed: 10,
        totalHours: 36,
        meters: { execution: 100, feasibility: 100, b2b: 100, pitch: 100 },
      }),
    });
    assert.strictEqual(forgedRes.status, 400);
    console.log("PASS: Server-side /api/score integrity enforced & forged fields rejected with 400");

    // 7. Stricter rate limit on LLM-backed route (/api/crew/chat: 40/min -> 429 + Retry-After)
    let llmOk = 0;
    let llm429 = 0;
    for (let i = 0; i < 45; i++) {
      const r = await fetch(`${base}/api/crew/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.7.7.7" },
        body: JSON.stringify({
          stateSummary: {
            phase: "building",
            meters: { execution: 50, feasibility: 50, b2b: 50, pitch: 50 },
            hoursRemaining: 10,
            crewEnergy: { "crew-1": 80 },
            crewMorale: { "crew-1": 80 },
            selectedTechIds: ["tech-01"],
            selectedFeatureIds: ["feat-01"],
          },
          trigger: "burst",
        }),
      });
      if (r.status === 200) llmOk++;
      else if (r.status === 429) {
        assert.ok(r.headers.get("retry-after"));
        llm429++;
      }
    }
    assert.strictEqual(llmOk, 40);
    assert.strictEqual(llm429, 5);
    console.log(`PASS: Stricter LLM route rate limit (${llmOk} x 200, ${llm429} x 429 + Retry-After)`);
  } catch (err) {
    console.error("API security suite failed:", err);
    exitCode = 1;
  } finally {
    try {
      execSync(`taskkill /F /T /PID ${server.pid}`, { stdio: "ignore" });
    } catch {
      // ignore
    }
    process.exit(exitCode);
  }
}

main();
