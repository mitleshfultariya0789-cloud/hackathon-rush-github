import { NextResponse } from "next/server";
import { ProblemDrawQuerySchema } from "@/data/schemas";
import { problems } from "@/data";
import { SeededRNG, seedFromString, randomSeed } from "@/lib/rng";
import {
  checkRouteRateLimit,
  methodNotAllowed,
  verifySameOrigin,
} from "@/lib/apiHelpers";

export async function GET(request: Request) {
  try {
    const originBlock = verifySameOrigin(request);
    if (originBlock) return originBlock;

    const limited = checkRouteRateLimit(request, "draw", 100);
    if (limited) return limited;

    const { searchParams } = new URL(request.url);
    const rawQuery = {
      seed: searchParams.get("seed") ?? undefined,
      exclude: searchParams.get("exclude") ?? undefined,
    };

    const parsed = ProblemDrawQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query parameters" },
        { status: 400 }
      );
    }

    const { seed: seedParam, exclude: excludeParam } = parsed.data;

    const seed = seedParam ? seedFromString(seedParam) : randomSeed();
    const rng = new SeededRNG(seed);

    const excludeSet = new Set(
      excludeParam ? excludeParam.split(",").map((s) => s.trim()) : []
    );

    let candidates = problems.filter((p) => !excludeSet.has(p.id));
    if (candidates.length === 0) {
      candidates = problems;
    }

    const problem = rng.pick(candidates) ?? problems[0];

    return NextResponse.json({ problem, seed });
  } catch (err) {
    console.error("[API] /api/problem/draw:", err instanceof Error ? err.name : "Error");
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export function POST() {
  return methodNotAllowed("GET");
}
export function PUT() {
  return methodNotAllowed("GET");
}
export function DELETE() {
  return methodNotAllowed("GET");
}
export function PATCH() {
  return methodNotAllowed("GET");
}
