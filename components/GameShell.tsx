"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  PHASE_LABELS,
  PHASE_ORDER,
  TOTAL_ROUNDS,
  useGameStore,
} from "@/store/gameStore";
import type { Phase } from "@/types";
import {
  Check,
  ChevronRight,
  Clock,
  Eye,
  HelpCircle,
  RotateCcw,
  Terminal,
} from "lucide-react";
import { HowToPlayModal } from "@/components/HowToPlayModal";

const STEPPER_ITEMS: Array<{ phase: Phase; shortLabel: string }> = [
  { phase: "lobby", shortLabel: "Lobby" },
  { phase: "problem", shortLabel: "Problem" },
  { phase: "stack", shortLabel: "Tech Stack" },
  { phase: "features", shortLabel: "Features" },
  { phase: "building", shortLabel: "Building" },
  { phase: "pitch", shortLabel: "Pitch" },
  { phase: "judging", shortLabel: "Judging" },
  { phase: "results", shortLabel: "Results" },
];

interface GameShellProps {
  renderPhase: (phase: Phase, isReadOnly: boolean) => React.ReactNode;
}

export function GameShell({ renderPhase }: GameShellProps) {
  const [mounted, setMounted] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const phase = useGameStore((s) => s.phase);
  const round = useGameStore((s) => s.round);
  const day = useGameStore((s) => s.day);
  const clock = useGameStore((s) => s.clock);
  const seed = useGameStore((s) => s.seed);
  const reviewPhase = useGameStore((s) => s.reviewPhase);
  const setReviewPhase = useGameStore((s) => s.setReviewPhase);
  const resetGame = useGameStore((s) => s.resetGame);

  useEffect(() => {
    setMounted(true);
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (mounted && typeof window !== "undefined") {
      window.scrollTo(0, 0);
    }
  }, [mounted, phase, reviewPhase]);

  if (!mounted) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground">
        <div className="flex items-center gap-3 font-mono text-sm uppercase tracking-widest text-zinc-400">
          <Terminal className="h-4 w-4 animate-pulse" />
          <span>INITIALIZING CODESPRINT ENGINE...</span>
        </div>
      </div>
    );
  }

  const activePhase = reviewPhase ?? phase;
  const isReadOnly = reviewPhase !== null && reviewPhase !== phase;
  const currentPhaseIndex = PHASE_ORDER.indexOf(phase);

  const handleStepClick = (targetPhase: Phase) => {
    const targetIdx = PHASE_ORDER.indexOf(targetPhase);
    if (targetPhase === phase) {
      setReviewPhase(null);
      return;
    }
    if (targetIdx < currentPhaseIndex || phase === "results") {
      setReviewPhase(targetPhase);
    }
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => setConfirmReset(false), 3000);
      return;
    }
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    setConfirmReset(false);
    resetGame();
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-background text-foreground">
        {/* Top Header Bar */}
        <header className="z-30 border-b border-card-border bg-background/95 backdrop-blur md:sticky md:top-0">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded border border-zinc-700 bg-zinc-900 font-mono text-sm font-bold text-white">
                CS
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold uppercase tracking-widest text-zinc-100">
                    ROUND {round} OF {TOTAL_ROUNDS} {"//"} {PHASE_LABELS[activePhase]}
                  </span>
                  <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-accent-amber">
                    CLASSIC
                  </span>
                </div>
                <p className="font-mono text-[11px] text-zinc-400">
                  CODESPRINT: HACKATHON RUSH · SEED #{seed}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2 rounded border border-card-border bg-card px-3 py-1.5 font-mono text-xs text-zinc-300">
                <Clock className="h-3.5 w-3.5 text-zinc-400" />
                <span>
                  DAY {day} · {clock}
                </span>
              </div>

              <button
                type="button"
                aria-label="Open how to play guide"
                onClick={() => setShowGuide(true)}
                className="flex items-center gap-1.5 rounded border border-card-border bg-card px-3 py-1.5 font-mono text-xs uppercase text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
              >
                <HelpCircle className="h-3.5 w-3.5 text-accent-amber" />
                <span>HOW TO PLAY</span>
              </button>

              <button
                type="button"
                aria-label={confirmReset ? "Confirm reset game" : "Start new run"}
                onClick={handleReset}
                className={`flex items-center gap-1.5 rounded border px-3 py-1.5 font-mono text-xs uppercase transition-colors ${
                  confirmReset
                    ? "border-accent-red bg-red-500/20 text-red-300 hover:bg-red-500/30"
                    : "border-card-border bg-card text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{confirmReset ? "CONFIRM RESET?" : "NEW RUN"}</span>
              </button>
            </div>
          </div>

          {/* Stepper Bar */}
          <nav
            aria-label="Hackathon progress"
            className="border-t border-card-border bg-zinc-950/80"
          >
            <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-2">
              {STEPPER_ITEMS.map((item, idx) => {
                const isCompleted = idx < currentPhaseIndex;
                const isCurrent = item.phase === phase;
                const isViewing = item.phase === activePhase;
                const isFuture = idx > currentPhaseIndex;

                return (
                  <div key={item.phase} className="flex items-center shrink-0">
                    <button
                      type="button"
                      disabled={isFuture}
                      onClick={() => handleStepClick(item.phase)}
                      className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                        isViewing
                          ? "bg-foreground font-bold text-background"
                          : isCurrent
                          ? "border border-zinc-600 bg-zinc-900 text-zinc-100"
                          : isCompleted
                          ? "text-emerald-400 hover:bg-zinc-900"
                          : "cursor-not-allowed text-zinc-400"
                      }`}
                    >
                      {isCompleted && !isViewing && (
                        <Check className="h-3 w-3 text-accent-green" />
                      )}
                      <span>{item.shortLabel}</span>
                    </button>
                    {idx < STEPPER_ITEMS.length - 1 && (
                      <ChevronRight className="mx-0.5 h-3.5 w-3.5 text-zinc-700 shrink-0" />
                    )}
                  </div>
                );
              })}
            </div>
          </nav>
        </header>

        {/* Read-only Review Banner */}
        {isReadOnly && (
          <div className="border-b border-amber-500/30 bg-amber-500/10">
            <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2">
              <div className="flex items-center gap-2 font-mono text-xs text-amber-300">
                <Eye className="h-4 w-4" />
                <span>
                  READ-ONLY REVIEW // VIEWING {PHASE_LABELS[activePhase]}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setReviewPhase(null)}
                className="rounded border border-amber-400/50 bg-amber-500/20 px-3 py-1 font-mono text-xs font-semibold uppercase text-amber-200 hover:bg-amber-500/30"
              >
                RETURN TO {PHASE_LABELS[phase]}
              </button>
            </div>
          </div>
        )}

        {/* Main Phase Content */}
        <main className="mx-auto max-w-7xl px-4 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activePhase}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {renderPhase(activePhase, isReadOnly)}
            </motion.div>
          </AnimatePresence>
        </main>

        <HowToPlayModal open={showGuide} onClose={() => setShowGuide(false)} />
      </div>
    </MotionConfig>
  );
}
