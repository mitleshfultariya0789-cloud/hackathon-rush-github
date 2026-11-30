"use client";

import { useEffect, useState } from "react";
import { judgesConfig } from "@/data";
import { QA_QUESTIONS } from "@/lib/qaData";
import { computeFinal, computeJudgeScores, scoreTier } from "@/lib/scoring";
import { HOURS_BUDGET, useGameStore, validatePhaseTransition } from "@/store/gameStore";
import type { FinalResult, JudgeResult } from "@/types";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Gavel,
  HelpCircle,
  Loader2,
  MessageCircle,
  RefreshCw,
} from "lucide-react";

export function JudgingPhase({ isReadOnly }: { isReadOnly: boolean }) {
  const state = useGameStore();
  const {
    leader,
    problem,
    stack,
    features,
    completedFeatureIds,
    hoursLeft,
    crew,
    meters,
    pitchOrder,
    organizerTip,
    trapPenalty,
    judgeResults,
    qaAnswered,
    qaAnswerIndices,
    eventChoices,
    pollApprovedCount,
    suggestionAppliedDeltas,
    setJudgeResults,
    answerQA,
    setFinalResult,
    advancePhase,
  } = state;

  const [loadingJudges, setLoadingJudges] = useState(false);
  const [judgeError, setJudgeError] = useState<string | null>(null);
  const [finalizing, setFinalizing] = useState(false);

  const validation = validatePhaseTransition(state);

  const hoursUsed = HOURS_BUDGET - hoursLeft;
  const crewAvgEnergy =
    crew.length > 0
      ? Math.round(crew.reduce((s, c) => s + c.energy, 0) / crew.length)
      : 75;
  const crewAvgMorale =
    crew.length > 0
      ? Math.round(crew.reduce((s, c) => s + c.morale, 0) / crew.length)
      : 75;

  const runJudging = async () => {
    if (!problem || loadingJudges) return;
    setLoadingJudges(true);
    setJudgeError(null);

    try {
      const res = await fetch("/api/judge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamName: leader.name || "CodeSprint Team",
          problem,
          selectedTech: stack,
          selectedFeatures: features,
          meters,
          slideOrder: pitchOrder.filter(Boolean),
          completedFeatureIds,
          hoursUsed,
          crewAvgEnergy,
          crewAvgMorale,
        }),
      });

      if (!res.ok) throw new Error("Judge API failed");
      const data = (await res.json()) as { judgeResults: JudgeResult[] };
      setJudgeResults(data.judgeResults);
    } catch {
      // Deterministic local fallback
      const scores = computeJudgeScores(meters);
      const fallback: JudgeResult[] = judgesConfig.judges.map((j) => {
        const s = scores[j.type];
        const tier = scoreTier(s);
        return {
          judgeName: j.name,
          judgeType: j.type,
          score: s,
          comment: j.templates[tier][0],
          highlights:
            s >= 6
              ? [`Solid ${j.type} execution for ${problem.domain}`]
              : [`Prototype demonstrated core ${problem.title} concept`],
          concerns:
            s < 6
              ? [`${j.type.toUpperCase()} depth needs further polish`]
              : [],
        };
      });
      setJudgeResults(fallback);
      setJudgeError("Judge API unavailable — evaluated locally.");
    } finally {
      setLoadingJudges(false);
    }
  };

  useEffect(() => {
    if (!isReadOnly && judgeResults.length === 0 && problem) {
      runJudging();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReadOnly, problem]);

  const handleFinalizeScore = async () => {
    if (isReadOnly || finalizing || !validation.canAdvance) return;
    setFinalizing(true);

    try {
      const qaChoices = Object.entries(qaAnswerIndices).map(([qIdx, answerIndex]) => ({
        qIndex: Number(qIdx),
        answerIndex,
      }));

      const res = await fetch("/api/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problemId: problem?.id ?? "prob-01",
          selectedTechIds: stack.map((t) => t.id),
          completedFeatureIds,
          eventChoices,
          qaChoices,
          slideOrder: pitchOrder.filter(Boolean),
          pollApprovedCount,
          suggestionAppliedDeltas,
          organizerTrapApplied:
            organizerTip?.decision === "accepted" && Boolean(organizerTip.isTrap),
          organizerTrapDelta:
            organizerTip?.decision === "accepted" && organizerTip.isTrap
              ? trapPenalty
              : undefined,
          organizerGenuineDelta:
            organizerTip?.decision === "accepted" && !organizerTip.isTrap
              ? organizerTip.effects
              : undefined,
          hoursUsed,
          totalHours: HOURS_BUDGET,
        }),
      });

      if (!res.ok) throw new Error("Score API failed");
      const finalRes = (await res.json()) as FinalResult;
      setFinalResult(finalRes);
      advancePhase();
    } catch {
      const fallbackFinal = computeFinal(
        meters,
        judgeResults,
        hoursUsed,
        HOURS_BUDGET,
        completedFeatureIds.length,
        stack.length
      );
      setFinalResult(fallbackFinal);
      advancePhase();
    } finally {
      setFinalizing(false);
    }
  };

  const trapTriggered =
    organizerTip?.decision === "accepted" &&
    organizerTip.isTrap &&
    Object.values(trapPenalty).some((v) => (v ?? 0) < 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="label">PHASE 07 // PANEL EVALUATION</p>
          <h1 className="mt-1 font-mono text-2xl font-bold tracking-tight text-white">
            Live Judging & Q&A
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Review written feedback from the 3 hackathon judges and defend your
            decisions in the rapid-fire Q&A round.
          </p>
        </div>

        <div className="rounded-md border border-card-border bg-zinc-950 px-3 py-2 text-right font-mono">
          <div className="text-[10px] uppercase text-zinc-400">Q&A PROGRESS</div>
          <div className="text-lg font-bold text-white">
            {Object.keys(qaAnswered).length} / 3 ANSWERED
          </div>
        </div>
      </div>

      {/* Trap Reveal Alert (only revealed in Judging!) */}
      {trapTriggered && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4">
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-red-400">
            <AlertTriangle className="h-4 w-4" />
            <span>ORGANIZER ADVICE BACKFIRED DURING DEMO!</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-red-200">
            Remember that &ldquo;helpful&rdquo; organizer recommendation you accepted in the
            Tech Stack phase? Judges immediately spotted the over-engineered detour and
            penalized your Execution and Feasibility scores.
          </p>
        </div>
      )}

      {judgeError && (
        <div className="rounded border border-amber-500/40 bg-amber-500/10 px-4 py-2 font-mono text-xs text-amber-300">
          {judgeError}
        </div>
      )}

      {/* Judge Cards */}
      {loadingJudges ? (
        <div className="card flex min-h-[200px] flex-col items-center justify-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-accent-amber" />
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            JUDGES DELIBERATING ON YOUR DEMO...
          </p>
        </div>
      ) : judgeResults.length === 0 ? (
        <div className="card flex flex-col items-center justify-center gap-3 py-8">
          <Gavel className="h-8 w-8 text-zinc-400" />
          <button
            type="button"
            disabled={isReadOnly}
            onClick={runJudging}
            className="btn-primary flex items-center gap-2 font-mono text-xs uppercase"
          >
            <RefreshCw className="h-4 w-4" />
            <span>REQUEST JUDGE EVALUATION</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {judgeResults.map((judge) => {
            const scoreColor =
              judge.score >= 7
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                : judge.score >= 4
                ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
                : "border-red-500/40 bg-red-500/10 text-red-400";

            return (
              <div
                key={judge.judgeName}
                className="card flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-card-border pb-3">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                        {judge.judgeType} JUDGE
                      </span>
                      <h2 className="font-mono text-base font-bold text-white">
                        {judge.judgeName}
                      </h2>
                    </div>
                    <span
                      className={`rounded border px-2.5 py-1 font-mono text-sm font-bold ${scoreColor}`}
                    >
                      {judge.score.toFixed(1)}/10
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-zinc-300">
                    &ldquo;{judge.comment}&rdquo;
                  </p>
                </div>

                <div className="space-y-2 border-t border-zinc-900 pt-3 text-[11px]">
                  {judge.highlights.length > 0 && (
                    <div>
                      <span className="font-mono text-[10px] uppercase text-emerald-400">
                        HIGHLIGHTS
                      </span>
                      <ul className="mt-1 space-y-0.5 text-zinc-400">
                        {judge.highlights.map((h, i) => (
                          <li key={i}>+ {h}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {judge.concerns.length > 0 && (
                    <div>
                      <span className="font-mono text-[10px] uppercase text-amber-400">
                        CONCERNS
                      </span>
                      <ul className="mt-1 space-y-0.5 text-zinc-400">
                        {judge.concerns.map((c, i) => (
                          <li key={i}>- {c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3 Judge Q&A Questions */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between border-b border-card-border pb-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-accent-amber" />
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
              RAPID-FIRE JUDGE Q&A (3 QUESTIONS)
            </h2>
          </div>
          <span className="font-mono text-[10px] uppercase text-zinc-400">
            IMPACTS FINAL SCORE
          </span>
        </div>

        <div className="space-y-4">
          {QA_QUESTIONS.map((q, qIdx) => {
            const answered = qaAnswered[qIdx];
            return (
              <div
                key={qIdx}
                className="rounded-lg border border-card-border bg-zinc-950 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-zinc-400">
                    <MessageCircle className="h-3.5 w-3.5" />
                    {q.judgeName} ({q.judgeType}) asks:
                  </span>
                  {answered && (
                    <span className="flex items-center gap-1 font-mono text-[10px] uppercase text-accent-green">
                      <CheckCircle2 className="h-3 w-3" />
                      ANSWERED
                    </span>
                  )}
                </div>

                <p className="font-mono text-sm font-semibold text-white">
                  &ldquo;{q.question}&rdquo;
                </p>

                <div className="space-y-2">
                  {q.options.map((opt, oIdx) => {
                    const isChosen = answered?.answerLabel === opt.label;
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={isReadOnly || Boolean(answered)}
                        onClick={() =>
                          answerQA(qIdx, q.question, opt.label, opt.effects, oIdx)
                        }
                        className={`w-full rounded border px-3 py-2.5 text-left text-xs transition-colors ${
                          isChosen
                            ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-200"
                            : answered
                            ? "border-zinc-900 bg-zinc-950/50 text-zinc-400"
                            : "border-card-border bg-zinc-900 text-zinc-200 hover:border-zinc-500"
                        } disabled:cursor-not-allowed`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {!isReadOnly && (
          <div className="flex flex-col justify-between gap-3 border-t border-card-border pt-4 sm:flex-row sm:items-center">
            <p
              className={`font-mono text-xs ${
                validation.canAdvance ? "text-accent-green" : "text-accent-amber"
              }`}
            >
              {validation.reason}
            </p>
            <button
              type="button"
              disabled={!validation.canAdvance || finalizing}
              onClick={handleFinalizeScore}
              className="btn-primary flex shrink-0 items-center justify-center gap-2 font-mono text-xs uppercase tracking-wider"
            >
              {finalizing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Award className="h-4 w-4" />
              )}
              <span>
                {finalizing ? "COMPUTING SCORE..." : "REVEAL FINAL RESULTS →"}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
