import "server-only";
import { z } from "zod";

const ServerEnvSchema = z.object({
  USE_LLM: z.enum(["true", "false"]).optional().default("false"),
  OPENAI_API_KEY: z.string().max(256).optional().default(""),
  ANTHROPIC_API_KEY: z.string().max(256).optional().default(""),
  LLM_DAILY_CAP: z.coerce.number().int().min(0).max(10000).optional().default(100),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

let cachedEnv: ServerEnv | null = null;

/**
 * Validates server-side environment variables with Zod.
 * Throws immediately if called from a browser runtime so server secrets
 * can never be accessed client-side.
 */
export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("Server environment variables cannot be accessed in the browser.");
  }

  if (cachedEnv) return cachedEnv;

  const parsed = ServerEnvSchema.safeParse({
    USE_LLM: process.env.USE_LLM,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    LLM_DAILY_CAP: process.env.LLM_DAILY_CAP,
  });

  if (!parsed.success) {
    // Fallback safely to non-LLM mode on malformed optional config rather than crashing
    cachedEnv = {
      USE_LLM: "false",
      OPENAI_API_KEY: "",
      ANTHROPIC_API_KEY: "",
      LLM_DAILY_CAP: 100,
    };
    return cachedEnv;
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

/** Reset cached env (for unit tests only) */
export function _resetEnvCacheForTest(): void {
  cachedEnv = null;
}
