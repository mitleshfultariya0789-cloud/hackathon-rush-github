import { NextResponse } from "next/server";
import { ScoreRequestSchema } from "@/data/schemas";
import {
  events as allEvents,
  features as allFeatures,
  judgesConfig,
  problems as allProblems,
  techs as allTechs,
} from "@/data";
import { QA_QUESTIONS } from "@/lib/qaData";
import {
  clampMeters,
  computeFinal,
  computeJudgeScores,
  computeMeters,
  computeNarrativeScore,
  scoreTier,
} from "@/lib/scoring";
import {
  checkRouteRateLimit,
  methodNotAllowed,
  parseValidatedBody,
  verifySameOrigin,
} from "@/lib/apiHelpers";
import type { JudgeResult, Meters } from "@/types";

/**
 * Authoritative server-side score calculation from recorded choices.
 * Never trusts precomputed meters or judge scores sent by the client.
 */
export async function POST(request: Request) {
  try {
    const originBlock = verifySameOrigin(request);
    if (originBlock) return originBlock;

    const limited = checkRouteRateLimit(request, "score", 100);
    if (limited) return limited;

    const validated = await parseValidatedBody(request, ScoreRequestSchema);
    if (!validated.ok) return validated.response;

    const {
      problemId,
      selectedTechIds,
      completedFeatureIds,
      eventChoices,
      qaChoices,
      slideOrder,
      pollApprovedCount = 0,
      suggestionAppliedDeltas = [],
      organizerTrapApplied = false,
      organizerTrapDelta,
      organizerGenuineDelta,
      hoursUsed,
      totalHours,
    } = validated.data;

    // Look up authoritative entities from server-side datasets
    const problem = allProblems.find((p) => p.id === problemId);
    if (!problem) {
      return NextResponse.json({ error: "Unknown problem ID" }, { status: 400 });
    }

    const uniqueTechIds = Array.from(new Set(selectedTechIds));
    const selectedTech = uniqueTechIds
      .map((id) => allTechs.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));

    const uniqueFeatIds = Array.from(new Set(completedFeatureIds));
    const completedFeatures = uniqueFeatIds
      .map((id) => allFeatures.find((f) => f.id === id))
      .filter((f): f is NonNullable<typeof f> => Boolean(f));

    // Recompute base meters from authoritative tech + shipped features
    let meters: Meters = computeMeters(selectedTech, completedFeatures, {});

    // Apply authoritative event choice deltas
    for (const ec of eventChoices) {
      const evt = allEvents.find((e) => e.id === ec.eventId);
      const choice = evt?.choices[ec.choiceIndex];
      if (choice) {
        meters = clampMeters({
          execution: meters.execution + (choice.effects.execution ?? 0),
          feasibility: meters.feasibility + (choice.effects.feasibility ?? 0),
          b2b: meters.b2b + (choice.effects.b2b ?? 0),
          pitch: meters.pitch + (choice.effects.pitch ?? 0),
        });
      }
    }

    // Apply capped poll & suggestion deltas (each bounded to valid game range)
    const boundedPolls = Math.min(pollApprovedCount, 4);
    if (boundedPolls > 0) {
      meters = clampMeters({ ...meters, pitch: meters.pitch + boundedPolls * 4 });
    }

    for (const sDelta of suggestionAppliedDeltas.slice(0, 4)) {
      meters = clampMeters({
        execution: meters.execution + Math.min(10, Math.max(-10, sDelta.execution ?? 0)),
        feasibility: meters.feasibility + Math.min(10, Math.max(-10, sDelta.feasibility ?? 0)),
        b2b: meters.b2b + Math.min(10, Math.max(-10, sDelta.b2b ?? 0)),
        pitch: meters.pitch + Math.min(10, Math.max(-10, sDelta.pitch ?? 0)),
      });
    }

    if (organizerGenuineDelta) {
      meters = clampMeters({
        execution: meters.execution + Math.min(6, Math.max(-6, organizerGenuineDelta.execution ?? 0)),
        feasibility: meters.feasibility + Math.min(6, Math.max(-6, organizerGenuineDelta.feasibility ?? 0)),
        b2b: meters.b2b + Math.min(6, Math.max(-6, organizerGenuineDelta.b2b ?? 0)),
        pitch: meters.pitch + Math.min(6, Math.max(-6, organizerGenuineDelta.pitch ?? 0)),
      });
    }

    if (organizerTrapApplied && organizerTrapDelta) {
      meters = clampMeters({
        execution: meters.execution + Math.min(5, Math.max(-15, organizerTrapDelta.execution ?? 0)),
        feasibility: meters.feasibility + Math.min(5, Math.max(-15, organizerTrapDelta.feasibility ?? 0)),
        b2b: meters.b2b + Math.min(5, Math.max(-15, organizerTrapDelta.b2b ?? 0)),
        pitch: meters.pitch + Math.min(5, Math.max(-15, organizerTrapDelta.pitch ?? 0)),
      });
    }

    // Apply pitch deck narrative bonus
    const narrative = computeNarrativeScore(slideOrder);
    meters = clampMeters({ ...meters, pitch: meters.pitch + narrative.bonus });

    // Apply authoritative Q&A choice deltas (prevent duplicate qIndex abuse)
    const seenQ = new Set<number>();
    let qaScoreDelta = 0;
    for (const qa of qaChoices) {
      if (seenQ.has(qa.qIndex)) continue;
      seenQ.add(qa.qIndex);
      const qObj = QA_QUESTIONS[qa.qIndex];
      const opt = qObj?.options[qa.answerIndex];
      if (opt) {
        meters = clampMeters({
          execution: meters.execution + (opt.effects.execution ?? 0),
          feasibility: meters.feasibility + (opt.effects.feasibility ?? 0),
          b2b: meters.b2b + (opt.effects.b2b ?? 0),
          pitch: meters.pitch + (opt.effects.pitch ?? 0),
        });
        qaScoreDelta +=
          ((opt.effects.execution ?? 0) +
            (opt.effects.feasibility ?? 0) +
            (opt.effects.b2b ?? 0) +
            (opt.effects.pitch ?? 0)) /
          10;
      }
    }

    // Recompute authoritative judge results from final meters
    const judgeScores = computeJudgeScores(meters);
    const judgeResults: JudgeResult[] = judgesConfig.judges.map((j) => {
      const base = judgeScores[j.type];
      const adjusted = Math.min(10, Math.max(0, Math.round((base + qaScoreDelta * 0.2) * 10) / 10));
      const tier = scoreTier(adjusted);
      return {
        judgeName: j.name,
        judgeType: j.type,
        score: adjusted,
        comment: j.templates[tier][0],
        highlights:
          adjusted >= 7
            ? [`Strong ${j.type} execution for ${problem.domain}`]
            : [`Demonstrated working ${problem.title} prototype`],
        concerns:
          adjusted < 6 ? [`${j.type.toUpperCase()} depth needs further polish`] : [],
      };
    });

    const finalResult = computeFinal(
      meters,
      judgeResults,
      hoursUsed,
      totalHours,
      completedFeatures.length,
      selectedTech.length
    );

    return NextResponse.json(finalResult);
  } catch (err) {
    console.error("[API] /api/score:", err instanceof Error ? err.name : "Error");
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
