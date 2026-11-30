"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useGameStore } from "@/store/gameStore";
import { problems as localProblems } from "@/data";
import { SeededRNG } from "@/lib/rng";
import type { Problem } from "@/types";
import {
  CheckCircle2,
  Dices,
  Flame,
  Lock,
  RefreshCw,
  Sparkles,
  Terminal,
} from "lucide-react";

const DIFFICULTY_META: Record<1 | 2 | 3, { label: string; color: string }> = {
  1: {
    label: "LVL 1 // APPROACHABLE",
    color: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
  },
  2: {
    label: "LVL 2 // CHALLENGING",
    color: "border-amber-500/40 bg-amber-500/10 text-amber-400",
  },
  3: {
    label: "LVL 3 // HARDCORE",
    color: "border-red-500/40 bg-red-500/10 text-red-400",
  },
};

export function ProblemPhase({ isReadOnly }: { isReadOnly: boolean }) {
  const {
    seed,
    problem,
    rerollsLeft,
    rejectedProblemIds,
    drawProblem,
    acceptProblem,
  } = useGameStore();

  const [shuffling, setShuffling] = useState(false);
  const [shufflePreview, setShufflePreview] = useState<string>("");
  const [apiError, setApiError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleDraw = async (isReroll: boolean) => {
    if (isReadOnly || shuffling) return;
    if (isReroll && rerollsLeft <= 0) return;

    setShuffling(true);
    setApiError(null);

    // Quick card shuffle visual animation
    const titles = localProblems.map((p) => `${p.domain.toUpperCase()} // ${p.title}`);
    let step = 0;
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      if (mountedRef.current) {
        setShufflePreview(titles[step % titles.length] ?? "SHUFFLING...");
      }
      step++;
    }, 80);

    try {
      const excludeList = [
        ...rejectedProblemIds,
        ...(problem ? [problem.id] : []),
      ].join(",");

      const drawSeed = `${seed}-${rerollsLeft}-${Date.now()}`;
      const res = await fetch(
        `/api/problem/draw?seed=${encodeURIComponent(drawSeed)}&exclude=${encodeURIComponent(
          excludeList
        )}`
      );

      let drawn: Problem | undefined;
      if (res.ok) {
        const data = (await res.json()) as { problem?: Problem };
        drawn = data.problem;
      }

      if (!drawn) {
        throw new Error("Fallback to local deck");
      }

      await new Promise<void>((resolve) => {
        timeoutRef.current = setTimeout(() => resolve(), 400);
      });
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (mountedRef.current) {
        drawProblem(drawn, isReroll);
      }
    } catch {
      if (intervalRef.current) clearInterval(intervalRef.current);
      // Local fallback so game never gets stuck
      const rng = new SeededRNG(seed + (2 - rerollsLeft) * 31 + Date.now());
      const excluded = new Set([
        ...rejectedProblemIds,
        ...(problem ? [problem.id] : []),
      ]);
      const candidates = localProblems.filter((p) => !excluded.has(p.id));
      const fallback =
        rng.pick(candidates.length > 0 ? candidates : localProblems) ??
        localProblems[0];
      if (mountedRef.current) {
        drawProblem(fallback, isReroll);
        setApiError("API unavailable — drew challenge from local deck.");
      }
    } finally {
      if (mountedRef.current) {
        setShuffling(false);
      }
    }
  };

  const diffMeta = problem ? DIFFICULTY_META[problem.difficulty] : null;
  const isLocked = problem !== null && rerollsLeft === 0;

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="card flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="label">PHASE 02 // CHALLENGE SELECTION</p>
          <h1 className="mt-1 font-mono text-2xl font-bold tracking-tight text-white">
            Draw Your Hackathon Prompt
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Draw a problem statement from the organizer deck. You have up to 2 rerolls
            before your challenge locks.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-md border border-card-border bg-zinc-950 px-3 py-2 text-right font-mono">
            <div className="text-[10px] uppercase text-zinc-400">REROLLS LEFT</div>
            <div
              className={`text-lg font-bold ${
                rerollsLeft > 0 ? "text-accent-amber" : "text-accent-red"
              }`}
            >
              {rerollsLeft} / 2
            </div>
          </div>
        </div>
      </div>

      {/* Status Bar */}
      <div className="flex items-center justify-between rounded-md border border-zinc-800 bg-zinc-950 px-4 py-2.5 font-mono text-xs">
        <div className="flex items-center gap-2 text-zinc-300">
          <Terminal className="h-3.5 w-3.5 text-accent-green" />
          <span>
            {problem
              ? "STATUS: READY // TIMER STARTS WHEN YOU ACCEPT"
              : "STATUS: WAITING FOR DRAW // CLICK DRAW CHALLENGE"}
          </span>
        </div>
        {isLocked && (
          <span className="flex items-center gap-1 rounded border border-red-500/40 bg-red-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-red-400">
            <Lock className="h-3 w-3" />
            LOCKED
          </span>
        )}
      </div>

      {apiError && (
        <div className="rounded border border-amber-500/40 bg-amber-500/10 px-4 py-2 font-mono text-xs text-amber-300">
          {apiError}
        </div>
      )}

      {/* Draw / Shuffle / Problem Display */}
      <div className="mx-auto max-w-3xl">
        <AnimatePresence mode="wait">
          {shuffling ? (
            <motion.div
              key="shuffling"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="card flex min-h-[280px] flex-col items-center justify-center gap-4 border-zinc-600 bg-zinc-950 p-8 text-center"
            >
              <Dices className="h-10 w-10 animate-spin text-accent-amber" />
              <div className="font-mono text-xs uppercase tracking-widest text-zinc-400">
                SHUFFLING CHALLENGE DECK...
              </div>
              <div className="rounded border border-zinc-800 bg-zinc-900 px-4 py-2 font-mono text-sm font-bold text-white">
                {shufflePreview}
              </div>
            </motion.div>
          ) : problem ? (
            <motion.div
              key={problem.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
              className="card space-y-5 border-zinc-700 bg-card p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border pb-4">
                <div className="flex items-center gap-2">
                  <span className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-wider text-white">
                    {problem.domain}
                  </span>
                  {diffMeta && (
                    <span
                      className={`flex items-center gap-1 rounded border px-2.5 py-1 font-mono text-[11px] font-bold uppercase ${diffMeta.color}`}
                    >
                      <Flame className="h-3 w-3" />
                      {diffMeta.label}
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs text-zinc-400">
                  ID: {problem.id.toUpperCase()}
                </span>
              </div>

              <div>
                <h2 className="font-mono text-2xl font-bold text-white">
                  {problem.title}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                  {problem.description}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 rounded-lg border border-card-border bg-zinc-950 p-4 sm:grid-cols-2">
                <div>
                  <span className="label block pb-2">SUGGESTED TECH</span>
                  <div className="flex flex-wrap gap-1.5">
                    {problem.suggestedTech.map((tech) => (
                      <span
                        key={tech}
                        className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-xs text-zinc-300"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="label flex items-center gap-1 pb-2 text-accent-amber">
                    <Sparkles className="h-3 w-3" />
                    STRETCH OBJECTIVE
                  </span>
                  <p className="text-xs leading-relaxed text-zinc-300">
                    {problem.stretchObjective}
                  </p>
                </div>
              </div>

              {!isReadOnly && (
                <div className="flex flex-col justify-between gap-3 border-t border-card-border pt-4 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    disabled={rerollsLeft <= 0}
                    onClick={() => handleDraw(true)}
                    className="btn-secondary flex items-center justify-center gap-2 font-mono text-xs uppercase"
                  >
                    {rerollsLeft > 0 ? (
                      <>
                        <RefreshCw className="h-4 w-4" />
                        <span>REROLL ({rerollsLeft} LEFT)</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-4 w-4 text-accent-red" />
                        <span>PROBLEM LOCKED (0 REROLLS)</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={acceptProblem}
                    className="btn-primary flex items-center justify-center gap-2 font-mono text-xs uppercase tracking-wider"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>ACCEPT CHALLENGE & START TIMER →</span>
                  </button>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="card flex min-h-[260px] flex-col items-center justify-center gap-4 border-dashed border-zinc-700 p-8 text-center"
            >
              <Dices className="h-10 w-10 text-zinc-400" />
              <div>
                <h2 className="font-mono text-lg font-bold text-white">
                  Ready to Draw Challenge
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Pull a sealed prompt card from the 15-problem organizer pool.
                </p>
              </div>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => handleDraw(false)}
                  className="btn-primary flex items-center gap-2 font-mono text-xs uppercase tracking-wider"
                >
                  <Dices className="h-4 w-4" />
                  <span>DRAW CHALLENGE</span>
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
