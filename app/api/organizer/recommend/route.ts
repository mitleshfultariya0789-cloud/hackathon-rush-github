import { NextResponse } from "next/server";
import { OrganizerRecommendRequestSchema } from "@/data/schemas";
import { generateOrganizerRecommendation } from "@/lib/crewAI";
import { rewriteWithLLM } from "@/lib/llm";
import { getClientIP } from "@/lib/rateLimit";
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

    const limited = checkRouteRateLimit(request, "llm-org", 40);
    if (limited) return limited;

    const validated = await parseValidatedBody(
      request,
      OrganizerRecommendRequestSchema
    );
    if (!validated.ok) return validated.response;

    const { phase, meters, selectedTechIds, selectedFeatureIds } = validated.data;
    const seed = Date.now();
    const clientIp = getClientIP(request);

    const recommendation = generateOrganizerRecommendation(
      phase,
      meters,
      selectedTechIds,
      selectedFeatureIds,
      seed
    );

    const rewrittenAdvice = await rewriteWithLLM(
      recommendation.advice,
      `Hackathon organizer or mentor giving advice during ${phase} phase`,
      clientIp
    );

    return NextResponse.json({
      ...recommendation,
      advice: rewrittenAdvice,
    });
  } catch (err) {
    console.error("[API] /api/organizer/recommend:", err instanceof Error ? err.name : "Error");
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
