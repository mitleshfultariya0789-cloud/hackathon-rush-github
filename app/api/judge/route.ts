import { NextResponse } from "next/server";
import { JudgeRequestSchema } from "@/data/schemas";
import { judgesConfig } from "@/data";
import { computeJudgeScores, scoreTier } from "@/lib/scoring";
import { SeededRNG } from "@/lib/rng";
import { rewriteWithLLM } from "@/lib/llm";
import { getClientIP } from "@/lib/rateLimit";
import {
  checkRouteRateLimit,
  methodNotAllowed,
  parseValidatedBody,
  verifySameOrigin,
} from "@/lib/apiHelpers";
import type { JudgeResult } from "@/types";

export async function POST(request: Request) {
  try {
    const originBlock = verifySameOrigin(request);
    if (originBlock) return originBlock;

    const limited = checkRouteRateLimit(request, "llm-judge", 40);
    if (limited) return limited;

    const validated = await parseValidatedBody(request, JudgeRequestSchema);
    if (!validated.ok) return validated.response;

    const {
      meters,
      selectedTech,
      completedFeatureIds,
      slideOrder,
      problem,
    } = validated.data;

    const scores = computeJudgeScores(meters);
    const rng = new SeededRNG(Date.now());
    const clientIp = getClientIP(request);

    const results: JudgeResult[] = await Promise.all(
      judgesConfig.judges.map(async (judge) => {
        const score = scores[judge.type];
        const tier = scoreTier(score);
        const templateList = judge.templates[tier];
        const rawComment =
          rng.pick(templateList) ?? templateList[0] ?? "Good presentation.";

        const comment = await rewriteWithLLM(
          rawComment,
          `${judge.name} (${judge.type} judge) feedback for project solving ${problem.title}`,
          clientIp
        );

        const highlights: string[] = [];
        const concerns: string[] = [];

        if (judge.type === "technical") {
          if (score >= 7) {
            highlights.push("Robust architecture and smart tech selection");
            highlights.push(`Effective use of ${selectedTech.length} stack components`);
          } else if (score >= 4) {
            highlights.push("Working prototype demonstrated core functionality");
            concerns.push("Edge-case handling and scalability need attention");
          } else {
            concerns.push("Significant architectural debt and unhandled error paths");
            concerns.push("Core integrations appear fragile under stress");
          }
        } else if (judge.type === "business") {
          if (score >= 7) {
            highlights.push(`Compelling value proposition in ${problem.domain}`);
            highlights.push("Clear path to monetization and customer acquisition");
          } else if (score >= 4) {
            highlights.push("Identified viable niche and target audience");
            concerns.push("Go-to-market strategy lacks differentiation");
          } else {
            concerns.push("Unclear customer willingness to pay");
            concerns.push("Market sizing and competitors not adequately addressed");
          }
        } else {
          if (score >= 7) {
            highlights.push("Intuitive user flow and polished UI aesthetics");
            highlights.push("Clear presentation narrative in pitch deck");
          } else if (score >= 4) {
            highlights.push("Clean layout with functional UX hierarchy");
            concerns.push("Some interaction flows feel unpolished");
          } else {
            concerns.push("Confusing navigation and visual hierarchy");
            concerns.push("Slide deck flow lacked coherent storytelling");
          }
        }

        if (completedFeatureIds.length < 3) {
          concerns.push("Limited feature set delivered during hackathon");
        } else {
          highlights.push(`${completedFeatureIds.length} features shipped in prototype`);
        }

        if (slideOrder.length >= 6) {
          highlights.push("Comprehensive slide coverage");
        }

        return {
          judgeName: judge.name,
          judgeType: judge.type,
          score,
          comment,
          highlights,
          concerns,
        };
      })
    );

    return NextResponse.json({ judgeResults: results });
  } catch (err) {
    console.error("[API] /api/judge:", err instanceof Error ? err.name : "Error");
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
