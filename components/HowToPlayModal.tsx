"use client";

import { useEffect } from "react";
import { BookOpen, Sparkles, Trophy, X } from "lucide-react";

const GAME_STEPS = [
  {
    step: "01",
    title: "Lobby (Round 1)",
    detail:
      "Enter your Team Leader name, pick an avatar, recruit 3 to 6 crew members, and assign roles (drag & drop or dropdown).",
  },
  {
    step: "02",
    title: "Problem (Round 2)",
    detail:
      "Draw a startup challenge card across Fintech, Health, Climate, Dev Tools, and more. You get up to 2 rerolls before locking it in.",
  },
  {
    step: "03",
    title: "Tech Stack (Round 3)",
    detail:
      "Pick 3–6 technologies across Frontend, Backend, Database, Infra & AI. Balance velocity against risk and avoid stack bloat (> 6 tools).",
  },
  {
    step: "04",
    title: "Features (Round 4)",
    detail:
      "Scope MVP features within your 24-hour build budget. Pick high-impact features without overrunning your sprint hours.",
  },
  {
    step: "05",
    title: "Building (Rounds 5–8)",
    detail:
      "Survive 4 six-hour sprints: handle crisis events, review teammate suggestions, vote in consensus polls, and spot organizer traps.",
  },
  {
    step: "06",
    title: "Pitch Deck (Round 9)",
    detail:
      "Arrange 5 pitch slides into a persuasive narrative arc (Hook → Problem → Solution → Traction → Closing) for bonus Pitch points.",
  },
  {
    step: "07",
    title: "Judging & Q&A (Round 10)",
    detail:
      "Receive feedback from Dr. Chen (Technical), Sarah Kim (Business), and Marcus Rivera (Design), then answer 3 live panel questions.",
  },
  {
    step: "08",
    title: "Results (Round 11)",
    detail:
      "See your final /50 score, letter grade (A+ to F), and exact seed so you can replay or challenge friends with the same seed.",
  },
];

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg border border-zinc-700 bg-zinc-950 p-5 text-foreground shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-card-border pb-4">
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-accent-amber">
              <BookOpen className="h-3.5 w-3.5" />
              <span>PLAYER BRIEFING // 11-ROUND SIMULATION</span>
            </div>
            <h2
              id="how-to-play-title"
              className="mt-1 font-mono text-xl font-bold text-white"
            >
              How CodeSprint — Hackathon Rush Works
            </h2>
            <p className="mt-1 text-sm text-zinc-300">
              Lead an engineering team from idea to demo day in a simulated 24-hour hackathon.
              Your progress auto-saves locally in your browser so you can refresh anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close how to play guide"
            className="rounded border border-card-border bg-card p-1.5 text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* All 8 Steps */}
        <div className="mt-5">
          <h3 className="label mb-3">ALL 8 PHASES STEP BY STEP</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {GAME_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-md border border-card-border bg-card p-3"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent-amber">
                    STEP {item.step}
                  </span>
                  <h4 className="font-mono text-xs font-bold text-zinc-100">
                    {item.title}
                  </h4>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Scoring Breakdown */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-card-border bg-card p-3.5">
            <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-zinc-100">
              <Sparkles className="h-3.5 w-3.5 text-accent-green" />
              <span>4 Core Health Meters (0–100)</span>
            </div>
            <ul className="mt-2 space-y-1 text-xs text-zinc-300">
              <li>
                <strong className="text-zinc-100">Execution:</strong> Feature delivery speed &amp; crisis handling.
              </li>
              <li>
                <strong className="text-zinc-100">Feasibility:</strong> Architecture synergy &amp; low tech risk.
              </li>
              <li>
                <strong className="text-zinc-100">B2B Viability:</strong> Monetization value &amp; Q&amp;A clarity.
              </li>
              <li>
                <strong className="text-zinc-100">Pitch Strength:</strong> Narrative order, polls &amp; polish.
              </li>
            </ul>
          </div>

          <div className="rounded-md border border-card-border bg-card p-3.5">
            <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-zinc-100">
              <Trophy className="h-3.5 w-3.5 text-accent-amber" />
              <span>Final Score Breakdown (Out of 50)</span>
            </div>
            <ul className="mt-2 space-y-1 text-xs text-zinc-300">
              <li>
                <strong className="text-zinc-100">30 pts:</strong> Combined scores from 3 Judges (0–10 each).
              </li>
              <li>
                <strong className="text-zinc-100">15 pts:</strong> Average across your 4 Health Meters.
              </li>
              <li>
                <strong className="text-zinc-100">5 pts:</strong> Hours efficiency, shipped MVP &amp; stack balance.
              </li>
              <li>
                <strong className="text-zinc-100">Grades:</strong> A+ (48–50) down to F (&lt;15).
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-5 flex justify-end border-t border-card-border pt-4">
          <button type="button" onClick={onClose} className="btn-primary">
            Got It — Back to Sprint
          </button>
        </div>
      </div>
    </div>
  );
}
