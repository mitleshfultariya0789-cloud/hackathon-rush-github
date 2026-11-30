import { NextResponse } from "next/server";
import type { ZodSchema } from "zod";
import { cleanupRateLimit, getClientIP, rateLimit } from "./rateLimit";

const MAX_BODY_BYTES = 10_240; // 10 KB cap
const MAX_JSON_DEPTH = 8;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Rejects cross-origin browser requests by comparing Origin/Sec-Fetch-Site with Host.
 */
export function verifySameOrigin(request: Request): NextResponse | null {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") {
    return NextResponse.json(
      { error: "Cross-origin requests are not allowed" },
      { status: 403 }
    );
  }

  const origin = request.headers.get("origin");
  if (origin) {
    const host =
      request.headers.get("x-forwarded-host") || request.headers.get("host");
    if (!host) {
      return NextResponse.json(
        { error: "Missing host header" },
        { status: 403 }
      );
    }
    try {
      const originUrl = new URL(origin);
      if (originUrl.host !== host) {
        return NextResponse.json(
          { error: "Cross-origin requests are not allowed" },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid origin header" },
        { status: 403 }
      );
    }
  }

  return null;
}

export function checkRouteRateLimit(
  request: Request,
  bucketPrefix: string = "api",
  maxPerMin: number = 100
): NextResponse | null {
  cleanupRateLimit();
  const ip = getClientIP(request);
  const { allowed, retryAfterSeconds } = rateLimit(
    `${bucketPrefix}:${ip}`,
    maxPerMin,
    60_000
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please retry later." },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSeconds),
        },
      }
    );
  }
  return null;
}

export function methodNotAllowed(allowed: string): NextResponse {
  return NextResponse.json(
    { error: `Method not allowed. Use ${allowed}.` },
    {
      status: 405,
      headers: { Allow: allowed },
    }
  );
}

function inspectJsonSafety(value: unknown, depth: number = 0): string | null {
  if (depth > MAX_JSON_DEPTH) {
    return "Request nesting depth exceeded";
  }
  if (typeof value === "string") {
    if (value.includes("\u0000")) {
      return "Null bytes are not allowed";
    }
    return null;
  }
  if (Array.isArray(value)) {
    if (value.length > 100) {
      return "Array exceeds maximum allowed length";
    }
    for (const item of value) {
      const err = inspectJsonSafety(item, depth + 1);
      if (err) return err;
    }
    return null;
  }
  if (value !== null && typeof value === "object") {
    const keys = Object.getOwnPropertyNames(value);
    if (keys.length > 50) {
      return "Object has too many keys";
    }
    for (const k of keys) {
      if (FORBIDDEN_KEYS.has(k)) {
        return "Disallowed object key";
      }
      const err = inspectJsonSafety(
        (value as Record<string, unknown>)[k],
        depth + 1
      );
      if (err) return err;
    }
  }
  return null;
}

export async function parseValidatedBody<T>(
  request: Request,
  schema: ZodSchema<T>
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Content-Type must be application/json" },
        { status: 415 }
      ),
    };
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unable to read request body" },
        { status: 400 }
      ),
    };
  }

  if (!rawText || rawText.trim().length === 0) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Request body cannot be empty" },
        { status: 400 }
      ),
    };
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Request payload exceeds 10 KB limit" },
        { status: 400 }
      ),
    };
  }

  // Reject prototype pollution literals early even before JSON.parse turns __proto__ into prototype chain
  if (/"__proto__"\s*:|"constructor"\s*:|"prototype"\s*:/i.test(rawText)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Disallowed key in request body" },
        { status: 400 }
      ),
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Malformed JSON in request body" },
        { status: 400 }
      ),
    };
  }

  const safetyError = inspectJsonSafety(parsedJson);
  if (safetyError) {
    return {
      ok: false,
      response: NextResponse.json({ error: safetyError }, { status: 400 }),
    };
  }

  const parsed = schema.safeParse(parsedJson);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      ),
    };
  }

  return { ok: true, data: parsed.data };
}
