"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { computeFinal } from "@/lib/scoring";
import { HOURS_BUDGET, useGameStore } from "@/store/gameStore";
import { HealthMonitor } from "./HealthMonitor";
import {
  Check,
  Copy,
  History,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
  Trophy,
} from "lucide-react";

export function ResultsPhase() {
  const {
    leader,
    problem,
    stack,
    completedFeatureIds,
    hoursLeft,
    meters,
    judgeResults,
    finalResult,
    eventLog,
    seed,
    setReviewPhase,
    resetGame,
  } = useGameStore();

  const [copied, setCopied] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Fallback computation if user navigated directly or finalResult wasn't cached
  const result = useMemo(() => {
    if (finalResult) return finalResult;
    return computeFinal(
      meters,
      judgeResults,
      HOURS_BUDGET - hoursLeft,
      HOURS_BUDGET,
      completedFeatureIds.length,
      stack.length
    );
  }, [finalResult, meters, judgeResults, hoursLeft, completedFeatureIds.length, stack.length]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && result.score >= 35) {
      confetti({
        particleCount: 60,
        spread: 65,
        origin: { y: 0.6 },
      });
    }
  }, [result.score]);

  const { bestDecision, worstDecision } = useMemo(() => {
    if (eventLog.length === 0) {
      return { bestDecision: null, worstDecision: null };
    }
    const sorted = [...eventLog].sort((a, b) => b.impactScore - a.impactScore);
    return {
      bestDecision: sorted[0],
      worstDecision: sorted[sorted.length - 1],
    };
  }, [eventLog]);

  const isApproved = result.score >= 32;

  const handleCopy = async () => {
    const summaryText = [
      `CODESPRINT // HACKATHON RUSH RESULTS`,
      `Leader: ${leader.avatar} ${leader.name || "Team Captain"}`,
      `Challenge: ${problem?.title ?? "Custom"} (${problem?.domain ?? "General"})`,
      `Score: ${result.score.toFixed(1)} / 50 | Grade: ${result.grade}`,
      `Status: ${isApproved ? "Project Approved" : "Needs Work"} — ${result.status}`,
      `Meters: EXE ${result.breakdown.execution} | FEAS ${result.breakdown.feasibility} | B2B ${result.breakdown.b2b} | PTC ${result.breakdown.pitch}`,
      `Seed: #${seed}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="card space-y-4 border-zinc-700 bg-card p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="label">PHASE 08 // FINAL ROUND</p>
            <h1 className="mt-1 font-mono text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Final Round: Hackathon Results
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              {leader.avatar} {leader.name || "Team Captain"} ·{" "}
              {problem ? `${problem.title} (${problem.domain})` : "Hackathon Entry"}
            </p>
          </div>

          <span
            className={`self-start rounded border px-3 py-1.5 font-mono text-xs font-bold uppercase tracking-wider sm:self-center ${
              isApproved
                ? "border-emerald-500/40 bg-emerald-500/10 text-accent-green"
                : "border-red-500/40 bg-red-500/10 text-accent-red"
            }`}
          >
            {isApproved ? "PROJECT APPROVED" : "NEEDS WORK"}
          </span>
        </div>

        {/* Big Score + Grade Box */}
        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-12">
          <div className="flex items-center justify-between rounded-lg border border-card-border bg-zinc-950 p-5 sm:col-span-5">
            <div>
              <span className="label block">FINAL SCORE</span>
              <div className="mt-1 font-mono text-4xl font-bold text-white sm:text-5xl">
                {result.score.toFixed(1)}
                <span className="text-xl text-zinc-400">/50</span>
              </div>
            </div>
            <Trophy
              className={`h-10 w-10 ${
                result.score >= 42
                  ? "text-accent-amber"
                  : result.score >= 32
                  ? "text-accent-green"
                  : "text-zinc-400"
              }`}
            />
          </div>

          <div className="flex flex-col items-center justify-center rounded-lg border border-card-border bg-zinc-950 p-5 text-center sm:col-span-3">
            <span className="label block">FINAL GRADE</span>
            <div
              className={`mt-1 font-mono text-5xl font-bold ${
                result.grade.startsWith("A")
                  ? "text-accent-green"
                  : result.grade.startsWith("B")
                  ? "text-accent-amber"
                  : "text-accent-red"
              }`}
            >
              {result.grade}
            </div>
          </div>

          <div className="flex flex-col justify-center rounded-lg border border-card-border bg-zinc-950 p-5 sm:col-span-4">
            <span className="label block">VERDICT</span>
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-zinc-200">
              {result.status}
            </p>
          </div>
        </div>
      </div>

      {/* Breakdown & Best/Worst Decisions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <HealthMonitor
            meters={result.breakdown}
            evaluated
            title="FINAL METER BREAKDOWN"
          />
        </div>

        <div className="space-y-4 lg:col-span-7">
          {/* Best & Worst Decisions */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="card space-y-2 border-emerald-500/30 bg-emerald-500/5">
              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-accent-green">
                <ThumbsUp className="h-4 w-4" />
                <span>BEST DECISION</span>
              </div>
              {bestDecision ? (
                <>
                  <div className="font-mono text-sm font-bold text-white">
                    {bestDecision.title}
                  </div>
                  <p className="text-xs text-zinc-300">
                    {bestDecision.choiceLabel}
                  </p>
                  <span className="inline-block rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                    NET IMPACT: {bestDecision.impactScore >= 0 ? "+" : ""}
                    {bestDecision.impactScore}
                  </span>
                </>
              ) : (
                <p className="text-xs text-zinc-400">No logged decisions.</p>
              )}
            </div>

            <div className="card space-y-2 border-red-500/30 bg-red-500/5">
              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-accent-red">
                <ThumbsDown className="h-4 w-4" />
                <span>WORST DECISION</span>
              </div>
              {worstDecision ? (
                <>
                  <div className="font-mono text-sm font-bold text-white">
                    {worstDecision.title}
                  </div>
                  <p className="text-xs text-zinc-300">
                    {worstDecision.choiceLabel}
                  </p>
                  <span className="inline-block rounded border border-red-500/30 bg-red-500/10 px-2 py-0.5 font-mono text-[10px] text-red-300">
                    NET IMPACT: {worstDecision.impactScore >= 0 ? "+" : ""}
                    {worstDecision.impactScore}
                  </span>
                </>
              ) : (
                <p className="text-xs text-zinc-400">No logged decisions.</p>
              )}
            </div>
          </div>

          {/* Written Jury Evaluation */}
          <div className="card space-y-3">
            <h2 className="border-b border-card-border pb-2.5 font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
              WRITTEN JURY EVALUATION
            </h2>
            <div className="space-y-3">
              {result.judgeResults.map((j) => (
                <div
                  key={j.judgeName}
                  className="rounded border border-card-border bg-zinc-950 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="font-bold text-white">
                      {j.judgeName}{" "}
                      <span className="text-zinc-400 uppercase">
                        ({j.judgeType})
                      </span>
                    </span>
                    <span className="font-bold text-accent-amber">
                      {j.score.toFixed(1)}/10
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-300">
                    {j.comment}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="btn-secondary flex items-center gap-2 font-mono text-xs uppercase"
          >
            {copied ? (
              <Check className="h-4 w-4 text-accent-green" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            <span>{copied ? "COPIED RESULT!" : "COPY RESULT"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLog((prev) => !prev)}
            className="btn-secondary flex items-center gap-2 font-mono text-xs uppercase"
          >
            <History className="h-4 w-4" />
            <span>{showLog ? "HIDE DECISION LOG" : "REVIEW DECISIONS"}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => resetGame()}
          className="btn-primary flex items-center gap-2 font-mono text-xs uppercase tracking-wider"
        >
          <RotateCcw className="h-4 w-4" />
          <span>PLAY AGAIN (NEW SEED)</span>
        </button>
      </div>

      {/* Full Decision Log Drawer */}
      {showLog && (
        <div className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border pb-3">
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
              DECISION TIMELINE ({eventLog.length} ENTRIES)
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(["problem", "stack", "features", "building", "pitch", "judging"] as const).map(
                (p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setReviewPhase(p)}
                    className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-[10px] uppercase text-zinc-300 hover:bg-zinc-800"
                  >
                    INSPECT {p}
                  </button>
                )
              )}
            </div>
          </div>

          {eventLog.length === 0 ? (
            <p className="text-xs text-zinc-400">No decisions recorded.</p>
          ) : (
            <div className="space-y-2">
              {eventLog.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-zinc-900 bg-zinc-950 px-3 py-2 font-mono text-xs"
                >
                  <div>
                    <span className="text-zinc-400">
                      R{entry.round} {"// "}
                    </span>
                    <span className="font-bold text-zinc-200">{entry.title}: </span>
                    <span className="text-zinc-400">{entry.choiceLabel}</span>
                  </div>
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                      entry.impactScore > 0
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                        : entry.impactScore < 0
                        ? "border-red-500/40 bg-red-500/10 text-red-400"
                        : "border-zinc-700 bg-zinc-900 text-zinc-400"
                    }`}
                  >
                    {entry.impactScore > 0 ? "+" : ""}
                    {entry.impactScore} IMPACT
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
