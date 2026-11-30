"use client";

import { features as allFeatures } from "@/data";
import {
  HOURS_BUDGET,
  useGameStore,
  validatePhaseTransition,
} from "@/store/gameStore";
import { AlertTriangle, CheckSquare, Clock, Layers, Square } from "lucide-react";

export function FeaturesPhase({ isReadOnly }: { isReadOnly: boolean }) {
  const state = useGameStore();
  const { features: selected, hoursLeft, toggleFeature, advancePhase } = state;

  const hoursUsed = HOURS_BUDGET - hoursLeft;
  const budgetPct = Math.min(100, Math.round((hoursUsed / HOURS_BUDGET) * 100));
  const validation = validatePhaseTransition(state);

  const tooFewWarning = selected.length > 0 && selected.length < 3;
  const tooManyWarning = selected.length > 7 || hoursUsed > 30;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="label">PHASE 04 // FEATURE ROADMAP</p>
          <h1 className="mt-1 font-mono text-2xl font-bold tracking-tight text-white">
            Scope Your MVP Features
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Allocate your 36-hour engineering budget wisely. Balance pitch impact
            against execution risk.
          </p>
        </div>

        <div className="rounded-md border border-card-border bg-zinc-950 px-3 py-2 text-right font-mono">
          <div className="text-[10px] uppercase text-zinc-400">HOURS BUDGET</div>
          <div className="text-lg font-bold text-white">
            {hoursUsed}h / {HOURS_BUDGET}h
          </div>
        </div>
      </div>

      {/* Budget Progress Bar + Scope Warnings */}
      <div className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-zinc-200">
            <Clock className="h-4 w-4 text-zinc-400" />
            <span>SPRINT CAPACITY ALLOCATION</span>
          </div>
          <span
            className={`font-mono text-xs font-bold ${
              hoursLeft === 0
                ? "text-accent-red"
                : hoursLeft <= 6
                ? "text-accent-amber"
                : "text-accent-green"
            }`}
          >
            {hoursLeft}h REMAINING
          </span>
        </div>

        <div className="h-3 w-full overflow-hidden rounded-full bg-zinc-900">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              budgetPct > 85
                ? "bg-accent-amber"
                : budgetPct > 0
                ? "bg-accent-green"
                : "bg-zinc-700"
            }`}
            style={{ width: `${budgetPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
          <span className="text-zinc-400">
            SELECTED: <strong className="text-white">{selected.length}</strong>{" "}
            FEATURES
          </span>

          {tooFewWarning && (
            <span className="flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              too few features -&gt; weak pitch
            </span>
          )}

          {tooManyWarning && (
            <span className="flex items-center gap-1.5 rounded border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-red-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              too many -&gt; execution risk
            </span>
          )}
        </div>
      </div>

      {/* Feature Pool Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {allFeatures.map((feat) => {
          const isPicked = selected.some((f) => f.id === feat.id);
          const exceedsBudget = !isPicked && feat.hours > hoursLeft;

          return (
            <button
              key={feat.id}
              type="button"
              disabled={isReadOnly || exceedsBudget}
              onClick={() => toggleFeature(feat)}
              className={`flex flex-col justify-between gap-3 rounded-lg border p-4 text-left transition-all ${
                isPicked
                  ? "border-white bg-zinc-900 ring-1 ring-white"
                  : exceedsBudget
                  ? "cursor-not-allowed border-zinc-800 bg-zinc-950/80"
                  : "border-card-border bg-card hover:border-zinc-600"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  {isPicked ? (
                    <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-accent-green" />
                  ) : (
                    <Square className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                  )}
                  <div>
                    <h2 className="font-mono text-sm font-bold text-white">
                      {feat.name}
                    </h2>
                    <span className="font-mono text-[11px] text-zinc-400">
                      VALUE: {feat.value}/10
                    </span>
                  </div>
                </div>

                <span
                  className={`shrink-0 rounded border px-2 py-0.5 font-mono text-xs font-bold ${
                    isPicked
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                      : exceedsBudget
                      ? "border-red-500/40 bg-red-500/10 text-red-400"
                      : "border-zinc-700 bg-zinc-950 text-zinc-300"
                  }`}
                >
                  {feat.hours}h
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-900 pt-2.5 font-mono text-[10px] uppercase text-zinc-400">
                <div className="flex flex-wrap gap-2">
                  {feat.effects.execution !== undefined && (
                    <span>EXE +{feat.effects.execution}</span>
                  )}
                  {feat.effects.feasibility !== undefined && (
                    <span>FEAS +{feat.effects.feasibility}</span>
                  )}
                  {feat.effects.b2b !== undefined && (
                    <span>B2B +{feat.effects.b2b}</span>
                  )}
                  {feat.effects.pitch !== undefined && (
                    <span>PTC +{feat.effects.pitch}</span>
                  )}
                </div>
                {exceedsBudget && (
                  <span className="text-red-400">OVER BUDGET</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Footer CTA */}
      {!isReadOnly && (
        <div className="card flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 font-mono text-xs">
            <Layers className="h-4 w-4 text-zinc-400" />
            <span
              className={
                validation.canAdvance ? "text-accent-green" : "text-accent-amber"
              }
            >
              {validation.reason}
            </span>
          </div>

          <button
            type="button"
            disabled={!validation.canAdvance}
            onClick={advancePhase}
            className="btn-primary shrink-0 font-mono text-xs uppercase tracking-wider"
          >
            START BUILDING SPRINT →
          </button>
        </div>
      )}
    </div>
  );
}
