"use client";

import { useMemo, useState } from "react";
import { techs as allTechs } from "@/data";
import { useGameStore, validatePhaseTransition } from "@/store/gameStore";
import { HealthMonitor } from "./HealthMonitor";
import { generateOrganizerRecommendation } from "@/lib/crewAI";
import type { TechOption } from "@/types";
import {
  AlertTriangle,
  Check,
  Cpu,
  Database,
  Layers,
  Lightbulb,
  Search,
  Server,
  Sparkles,
  X,
} from "lucide-react";

type CategoryFilter = "all" | TechOption["category"];

const CATEGORY_TABS: Array<{ id: CategoryFilter; label: string }> = [
  { id: "all", label: "ALL" },
  { id: "frontend", label: "FRONTEND" },
  { id: "backend", label: "BACKEND" },
  { id: "database", label: "DATABASE" },
  { id: "infra", label: "INFRA" },
  { id: "ai", label: "AI (OPTIONAL)" },
];

const TAG_FILTERS = ["fast", "scalable", "mature", "new", "risky"] as const;

const ARCH_SLOTS: Array<{
  category: TechOption["category"];
  slotTitle: string;
  required: boolean;
  icon: React.ReactNode;
}> = [
  {
    category: "frontend",
    slotTitle: "Frontend Layout",
    required: true,
    icon: <Layers className="h-4 w-4 text-zinc-400" />,
  },
  {
    category: "backend",
    slotTitle: "Backend Controller",
    required: true,
    icon: <Server className="h-4 w-4 text-zinc-400" />,
  },
  {
    category: "database",
    slotTitle: "Database",
    required: true,
    icon: <Database className="h-4 w-4 text-zinc-400" />,
  },
  {
    category: "infra",
    slotTitle: "Infra",
    required: true,
    icon: <Cpu className="h-4 w-4 text-zinc-400" />,
  },
  {
    category: "ai",
    slotTitle: "AI Layer (Optional)",
    required: false,
    icon: <Sparkles className="h-4 w-4 text-zinc-400" />,
  },
];

function detectIncompatibilities(stack: TechOption[]): string[] {
  const warnings: string[] = [];
  const names = new Set(stack.map((t) => t.name));

  // Vercel works best with JS/Next/Frontend rather than Django/Rails/Docker
  if (names.has("Vercel") && (names.has("Django") || names.has("Rails"))) {
    warnings.push(
      "Incompatibility: Vercel serverless functions have poor support for stateful Django/Rails monoliths."
    );
  }
  if (names.has("Vercel") && names.has("Docker")) {
    warnings.push(
      "Conflict: Vercel does not run arbitrary Docker containers — consider Fly.io or Railway."
    );
  }
  // Bun + Ollama or heavy risky AI
  if (names.has("Bun") && (names.has("LangChain") || names.has("Hugging Face Models"))) {
    warnings.push(
      "Stability warning: Bun runtime compatibility with heavy Python/ML SDKs can cause hackathon crashes."
    );
  }
  // SQLite + AWS Lambda
  if (names.has("SQLite") && names.has("AWS (Lambda + S3)")) {
    warnings.push(
      "Architecture warning: SQLite file-based DB does not persist across stateless AWS Lambda invocations."
    );
  }
  // HTMX + Go/Python works, HTMX + Next.js is redundant
  if (names.has("HTMX") && names.has("Next.js")) {
    warnings.push(
      "Redundancy warning: Combining HTMX with Next.js React SSR adds unnecessary complexity."
    );
  }
  // Too many high-risk items
  const riskyCount = stack.filter((t) => t.risk >= 25).length;
  if (riskyCount >= 2) {
    warnings.push(
      `High risk stack: ${riskyCount} experimental/high-risk technologies selected. Expect runtime surprises.`
    );
  }

  return warnings;
}

export function StackPhase({ isReadOnly }: { isReadOnly: boolean }) {
  const state = useGameStore();
  const {
    stack,
    meters,
    techEvaluated,
    organizerTip,
    seed,
    features,
    selectTech,
    removeTech,
    setOrganizerTip,
    respondOrganizerTip,
    advancePhase,
  } = state;

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [loadingTip, setLoadingTip] = useState(false);
  const [tipError, setTipError] = useState<string | null>(null);

  const validation = validatePhaseTransition(state);
  const warnings = useMemo(() => detectIncompatibilities(stack), [stack]);

  const filteredTechs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTechs.filter((t) => {
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      if (tagFilter && !t.tags.includes(tagFilter)) return false;
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !t.note.toLowerCase().includes(q) &&
        !t.tags.some((tg) => tg.includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [searchQuery, categoryFilter, tagFilter]);

  const handleRequestTip = async () => {
    if (isReadOnly || loadingTip) return;
    setLoadingTip(true);
    setTipError(null);

    try {
      const res = await fetch("/api/organizer/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phase: "stack",
          meters,
          selectedTechIds: stack.map((t) => t.id),
          selectedFeatureIds: features.map((f) => f.id),
        }),
      });

      if (!res.ok) throw new Error("Failed to load organizer tip");
      const data = (await res.json()) as {
        advice: string;
        isTrap: boolean;
        effects: Partial<typeof meters>;
      };
      setOrganizerTip(data);
    } catch {
      const fallback = generateOrganizerRecommendation(
        "stack",
        meters,
        stack.map((t) => t.id),
        features.map((f) => f.id),
        seed + stack.length * 13
      );
      setOrganizerTip(fallback);
      setTipError("Organizer API unreachable — using local mentor tip.");
    } finally {
      setLoadingTip(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="label">PHASE 03 // ARCHITECTURE & STACK</p>
          <h1 className="mt-1 font-mono text-2xl font-bold tracking-tight text-white">
            Assemble Your Tech Stack
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Select 1 technology for each core layer (Frontend, Backend, Database, Infra).
            AI tooling is optional.
          </p>
        </div>

        <div className="rounded-md border border-card-border bg-zinc-950 px-3 py-2 text-right font-mono">
          <div className="text-[10px] uppercase text-zinc-400">STACK SLOTS</div>
          <div className="text-lg font-bold text-white">
            {stack.filter((t) => t.category !== "ai").length} / 4 REQUIRED
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Health Monitor + Architecture Preview + Organizer Tip */}
        <div className="space-y-6 lg:col-span-5">
          <HealthMonitor meters={meters} evaluated={techEvaluated} />

          {/* Architecture Preview Slots */}
          <div className="card space-y-3">
            <div className="flex items-center justify-between border-b border-card-border pb-3">
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                ARCHITECTURE PREVIEW
              </h2>
              <span className="font-mono text-[10px] uppercase text-zinc-400">
                SYSTEM DIAGRAM
              </span>
            </div>

            <div className="space-y-2">
              {ARCH_SLOTS.map((slot) => {
                const chosen = stack.find((t) => t.category === slot.category);
                return (
                  <div
                    key={slot.category}
                    className={`flex items-center justify-between rounded-md border px-3 py-2.5 ${
                      chosen
                        ? "border-zinc-600 bg-zinc-900"
                        : "border-dashed border-zinc-800 bg-zinc-950"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {slot.icon}
                      <div>
                        <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                          {slot.slotTitle}
                          {!slot.required && " · OPT"}
                        </div>
                        <div className="font-mono text-xs font-bold text-zinc-100">
                          {chosen ? chosen.name : "EMPTY SLOT"}
                        </div>
                      </div>
                    </div>

                    {chosen && !isReadOnly ? (
                      <button
                        type="button"
                        onClick={() => removeTech(chosen.id)}
                        aria-label={`Remove ${chosen.name}`}
                        title={`Remove ${chosen.name}`}
                        className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span
                        className={`font-mono text-[10px] uppercase ${
                          chosen
                            ? "text-accent-green"
                            : slot.required
                            ? "text-accent-amber"
                            : "text-zinc-400"
                        }`}
                      >
                        {chosen ? "LINKED" : slot.required ? "REQUIRED" : "OPTIONAL"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Incompatibility Warnings */}
          {warnings.length > 0 && (
            <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-amber-300">
                <AlertTriangle className="h-4 w-4" />
                <span>STACK COMPATIBILITY ALERTS</span>
              </div>
              <ul className="space-y-1.5 text-xs text-amber-200/90">
                {warnings.map((w, i) => (
                  <li key={i}>• {w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Organizer Recommendation Box */}
          <div className="card space-y-3">
            <div className="flex items-center justify-between border-b border-card-border pb-3">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-accent-amber" />
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                  ORGANIZER RECOMMENDATION
                </h2>
              </div>
              {!isReadOnly && !organizerTip && (
                <button
                  type="button"
                  disabled={loadingTip}
                  onClick={handleRequestTip}
                  className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
                >
                  {loadingTip ? "ASKING..." : "ASK ORGANIZER"}
                </button>
              )}
            </div>

            {tipError && (
              <p className="font-mono text-[11px] text-amber-400">{tipError}</p>
            )}

            {organizerTip ? (
              <div className="space-y-3">
                <p className="rounded border border-zinc-800 bg-zinc-950 p-3 text-xs leading-relaxed text-zinc-200">
                  &ldquo;{organizerTip.advice}&rdquo;
                </p>

                {organizerTip.decision === "pending" && !isReadOnly ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => respondOrganizerTip(true)}
                      className="btn-primary flex-1 py-1.5 font-mono text-xs uppercase"
                    >
                      ACCEPT ADVICE
                    </button>
                    <button
                      type="button"
                      onClick={() => respondOrganizerTip(false)}
                      className="btn-secondary flex-1 py-1.5 font-mono text-xs uppercase"
                    >
                      IGNORE
                    </button>
                  </div>
                ) : (
                  <div className="font-mono text-[11px] uppercase text-zinc-400">
                    STATUS:{" "}
                    <span
                      className={
                        organizerTip.decision === "accepted"
                          ? "text-accent-green"
                          : "text-zinc-400"
                      }
                    >
                      {organizerTip.decision === "accepted"
                        ? "APPLIED TO PLAN"
                        : "IGNORED"}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-zinc-400">
                Need strategic guidance? Request an organizer tip — though keep in mind
                not every mentor knows your project best.
              </p>
            )}
          </div>
        </div>

        {/* Right Column: Search, Filters, Tech Cards */}
        <div className="space-y-4 lg:col-span-7">
          <div className="card space-y-4">
            {/* Search + Tag Filters */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search 35 technologies..."
                  className="w-full rounded-md border border-card-border bg-zinc-950 py-2 pl-9 pr-3 font-mono text-xs text-white placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TAG_FILTERS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                    className={`rounded border px-2 py-1 font-mono text-[10px] uppercase transition-colors ${
                      tagFilter === tag
                        ? "border-white bg-white font-bold text-black"
                        : "border-card-border bg-zinc-950 text-zinc-400 hover:border-zinc-600"
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-card-border pb-3">
              {CATEGORY_TABS.map((tab) => {
                const hasSelection =
                  tab.id !== "all" && stack.some((t) => t.category === tab.id);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`flex items-center gap-1.5 rounded px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                      categoryFilter === tab.id
                        ? "bg-foreground font-bold text-background"
                        : "border border-card-border bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {hasSelection && <Check className="h-3 w-3 text-accent-green" />}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tech Grid */}
            <div className="grid max-h-[560px] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredTechs.map((tech) => {
                const isSelected = stack.some((t) => t.id === tech.id);
                return (
                  <button
                    key={tech.id}
                    type="button"
                    disabled={isReadOnly}
                    onClick={() =>
                      isSelected ? removeTech(tech.id) : selectTech(tech)
                    }
                    className={`flex flex-col justify-between gap-2.5 rounded-lg border p-3.5 text-left transition-all ${
                      isSelected
                        ? "border-white bg-zinc-900 ring-1 ring-white"
                        : "border-card-border bg-zinc-950 hover:border-zinc-600"
                    } disabled:cursor-not-allowed`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[10px] uppercase text-zinc-400">
                            {tech.category}
                          </span>
                          <h3 className="font-mono text-sm font-bold text-white">
                            {tech.name}
                          </h3>
                        </div>
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                            tech.risk >= 25
                              ? "border-red-500/40 bg-red-500/10 text-red-400"
                              : tech.risk >= 15
                              ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
                              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                          }`}
                        >
                          RISK {tech.risk}%
                        </span>
                      </div>

                      <p className="text-xs leading-snug text-zinc-400">
                        {tech.note}
                      </p>
                    </div>

                    <div className="space-y-2 border-t border-zinc-900 pt-2">
                      <div className="flex flex-wrap gap-1">
                        {tech.tags.map((tg) => (
                          <span
                            key={tg}
                            className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-400"
                          >
                            {tg}
                          </span>
                        ))}
                      </div>
                      <div className="grid grid-cols-4 gap-1 font-mono text-[10px] text-zinc-400">
                        <span>EXE +{tech.effects.execution}</span>
                        <span>FEAS +{tech.effects.feasibility}</span>
                        <span>B2B +{tech.effects.b2b}</span>
                        <span>PTC +{tech.effects.pitch}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Footer Action */}
            {!isReadOnly && (
              <div className="flex flex-col justify-between gap-3 border-t border-card-border pt-4 sm:flex-row sm:items-center">
                <p
                  className={`font-mono text-xs ${
                    validation.canAdvance
                      ? "text-accent-green"
                      : "text-accent-amber"
                  }`}
                >
                  {validation.reason}
                </p>
                <button
                  type="button"
                  disabled={!validation.canAdvance}
                  onClick={advancePhase}
                  className="btn-primary shrink-0 font-mono text-xs uppercase tracking-wider"
                >
                  LOCK STACK & PICK FEATURES →
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
