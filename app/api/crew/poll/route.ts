import { NextResponse } from "next/server";
import { CrewPollRequestSchema } from "@/data/schemas";
import { generatePollVotes, computeConsensus } from "@/lib/crewAI";
import { DEFAULT_CREW } from "@/lib/crew";
import {
  checkRouteRateLimit,
  methodNotAllowed,
  parseValidatedBody,
  verifySameOrigin,
} from "@/lib/apiHelpers";

export async function POST(request: Request) {
  try {
    const originBlock = verifySameOrigin(request);
    if (originBlock) return originBlock;

    const limited = checkRouteRateLimit(request, "poll", 60);
    if (limited) return limited;

    const validated = await parseValidatedBody(request, CrewPollRequestSchema);
    if (!validated.ok) return validated.response;

    const { stateSummary, question, options, crew } = validated.data;
    const activeCrew = crew && crew.length > 0 ? crew : DEFAULT_CREW;
    const seed = Date.now();

    const votes = generatePollVotes(
      activeCrew,
      stateSummary,
      question,
      options,
      seed
    );

    const consensus = computeConsensus(votes);

    return NextResponse.json({
      question,
      votes,
      consensus,
    });
  } catch (err) {
    console.error("[API] /api/crew/poll:", err instanceof Error ? err.name : "Error");
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export function GET() {
  return methodNotAllowed("POST");
}
export function PUT() {
  return methodNotAllowed("POST");
}
export function DELETE() {
  return methodNotAllowed("POST");
}
export function PATCH() {
  return methodNotAllowed("POST");
}
