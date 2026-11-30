"use client";

import { useCallback, useEffect, useState } from "react";
import { useGameStore, validatePhaseTransition } from "@/store/gameStore";
import { HealthMonitor } from "./HealthMonitor";
import {
  computeConsensus,
  generateChatMessages,
  generatePollVotes,
  generateSuggestion,
  type CrewAIState,
} from "@/lib/crewAI";
import type { ChatMessage, Meters, Poll, Suggestion } from "@/types";
import {
  AlertCircle,
  Battery,
  CheckCircle2,
  Clock,
  Heart,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  Users,
  Vote,
  Zap,
} from "lucide-react";

const POLL_PRESETS = [
  "Should we pivot our demo to focus on B2B enterprise buyers?",
  "Should we ship an experimental AI widget right before freeze?",
  "Should we spend the next 2 hours writing automated tests instead of new UI?",
  "Should we cut secondary screens to polish the core live demo?",
];

function formatDeltaList(delta: Partial<Meters>): string[] {
  const parts: string[] = [];
  if (delta.execution) parts.push(`EXE ${delta.execution > 0 ? "+" : ""}${delta.execution}`);
  if (delta.feasibility) parts.push(`FEAS ${delta.feasibility > 0 ? "+" : ""}${delta.feasibility}`);
  if (delta.b2b) parts.push(`B2B ${delta.b2b > 0 ? "+" : ""}${delta.b2b}`);
  if (delta.pitch) parts.push(`PTC ${delta.pitch > 0 ? "+" : ""}${delta.pitch}`);
  return parts;
}

export function BuildingPhase({ isReadOnly }: { isReadOnly: boolean }) {
  const state = useGameStore();
  const {
    round,
    day,
    clock,
    seed,
    crew,
    problem,
    stack,
    features,
    completedFeatureIds,
    hoursLeft,
    meters,
    currentEvent,
    lastEventOutcome,
    chat,
    lastChatRound,
    pendingSuggestion,
    activePoll,
    pollBanner,
    resolveEvent,
    appendChat,
    markChatRound,
    applySuggestion,
    ignoreSuggestion,
    castPoll,
    advancePhase,
  } = state;

  const [activeTab, setActiveTab] = useState<"crew" | "chat">("chat");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [pollLoading, setPollLoading] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);
  const [selectedQuestion, setSelectedQuestion] = useState(POLL_PRESETS[0]);
  const [customQuestion, setCustomQuestion] = useState("");

  const validation = validatePhaseTransition(state);
  const sprintNum = Math.max(1, round - 4);

  const buildAIStateSummary = useCallback((): CrewAIState => {
    const crewEnergy: Record<string, number> = {};
    const crewMorale: Record<string, number> = {};
    for (const m of crew) {
      crewEnergy[m.id] = m.energy;
      crewMorale[m.id] = m.morale;
    }
    return {
      phase: "building",
      meters,
      hoursRemaining: hoursLeft,
      crewEnergy,
      crewMorale,
      selectedTechIds: stack.map((t) => t.id),
      selectedFeatureIds: features.map((f) => f.id),
      problemId: problem?.id,
    };
  }, [crew, meters, hoursLeft, stack, features, problem?.id]);

  const fetchCrewChat = useCallback(
    async (trigger: string) => {
      if (isReadOnly) return;
      setChatLoading(true);
      setChatError(null);
      const summary = buildAIStateSummary();

      try {
        const res = await fetch("/api/crew/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stateSummary: summary,
            trigger,
            crew,
          }),
        });
        if (!res.ok) throw new Error("Chat endpoint failed");
        const data = (await res.json()) as {
          messages: ChatMessage[];
          suggestion?: Suggestion | null;
        };
        appendChat(data.messages, data.suggestion ?? null);
      } catch {
        // Fallback to local rule-based engine
        const fallbackMsgs = generateChatMessages(
          crew,
          summary,
          trigger,
          seed + round * 17 + Date.now()
        );
        const fallbackSug = generateSuggestion(
          crew,
          summary,
          seed + round * 19 + Date.now()
        );
        appendChat(fallbackMsgs, fallbackSug);
        setChatError("Chat API unavailable — using local crew simulation.");
      } finally {
        setChatLoading(false);
      }
    },
    [isReadOnly, buildAIStateSummary, crew, appendChat, seed, round]
  );

  // Trigger a crew check-in once per sprint round automatically (persisted across refresh)
  useEffect(() => {
    if (isReadOnly) return;
    if (lastChatRound !== round) {
      markChatRound(round);
      fetchCrewChat("sprint_update");
    }
  }, [round, lastChatRound, isReadOnly, markChatRound, fetchCrewChat]);

  const handleRunPoll = async () => {
    if (isReadOnly || pollLoading) return;
    const question = customQuestion.trim() || selectedQuestion;
    if (!question) return;

    setPollLoading(true);
    setPollError(null);
    const summary = buildAIStateSummary();

    try {
      const res = await fetch("/api/crew/poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stateSummary: summary,
          question,
          options: ["Approve", "Reject"],
          crew,
        }),
      });
      if (!res.ok) throw new Error("Poll endpoint failed");
      const poll = (await res.json()) as Poll;
      castPoll(poll);
    } catch {
      const votes = generatePollVotes(
        crew,
        summary,
        question,
        ["Approve", "Reject"],
        seed + round * 29 + Date.now()
      );
      const consensus = computeConsensus(votes);
      castPoll({ question, votes, consensus });
      setPollError("Poll API unavailable — computed votes locally.");
    } finally {
      setPollLoading(false);
    }
  };

  // Compute alignment metrics for activePoll
  const pollStats = activePoll
    ? (() => {
        const yes = activePoll.votes.filter((v) => v.vote === "approve").length;
        const no = activePoll.votes.filter((v) => v.vote === "reject").length;
        const totalDecisive = yes + no;
        const alignment =
          totalDecisive > 0
            ? Math.round((Math.max(yes, no) / totalDecisive) * 100)
            : 0;
        return { yes, no, alignment };
      })()
    : null;

  return (
    <div className="space-y-6">
      {/* Sprint Header */}
      <div className="card flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="label">PHASE 05 // BUILDING SPRINT {sprintNum} OF 4</p>
          <h1 className="mt-1 font-mono text-2xl font-bold tracking-tight text-white">
            Hackathon War Room
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Resolve incoming hackathon crises, coordinate with your crew, and ship
            features before pitch freeze.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-md border border-card-border bg-zinc-950 px-3 py-2 font-mono">
            <div className="text-[10px] uppercase text-zinc-400">SIM CLOCK</div>
            <div className="flex items-center gap-1.5 text-base font-bold text-accent-amber">
              <Clock className="h-4 w-4" />
              <span>
                Day {day}, {clock}
              </span>
            </div>
          </div>

          <div className="rounded-md border border-card-border bg-zinc-950 px-3 py-2 text-right font-mono">
            <div className="text-[10px] uppercase text-zinc-400">SHIPPED</div>
            <div className="text-base font-bold text-accent-green">
              {completedFeatureIds.length} / {features.length}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Active Event + Health Monitor + Feature Queue */}
        <div className="space-y-6 lg:col-span-6">
          {/* Event Card */}
          <div className="card space-y-4 border-zinc-700">
            <div className="flex items-center justify-between border-b border-card-border pb-3">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-accent-amber" />
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                  SPRINT EVENT FEED
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase text-zinc-400">
                ROUND {round} / 8
              </span>
            </div>

            {currentEvent ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-accent-amber">
                    INCOMING INCIDENT // {currentEvent.id.toUpperCase()}
                  </span>
                  <h3 className="mt-1 font-mono text-lg font-bold text-white">
                    {currentEvent.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
                    {currentEvent.text}
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="label block">CHOOSE TEAM RESPONSE</span>
                  {currentEvent.choices.map((choice, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => resolveEvent(idx)}
                      className="flex w-full items-center justify-between gap-3 rounded-md border border-card-border bg-zinc-950 px-4 py-3 text-left transition-colors hover:border-zinc-500 hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="text-sm font-medium text-zinc-100">
                        {choice.label}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] uppercase text-zinc-400">
                        DECIDE →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {lastEventOutcome ? (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2.5">
                    <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-accent-green">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>RESOLVED: {lastEventOutcome.title}</span>
                    </div>
                    <p className="text-xs text-zinc-300">
                      Decision: <strong>{lastEventOutcome.choiceLabel}</strong>
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {formatDeltaList(lastEventOutcome.effects).map((txt) => (
                        <span
                          key={txt}
                          className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${
                            txt.includes("-")
                              ? "border-red-500/40 bg-red-500/10 text-red-400"
                              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                          }`}
                        >
                          {txt}
                        </span>
                      ))}
                      {lastEventOutcome.crewEffects.map((ce, i) => (
                        <span
                          key={i}
                          className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-300"
                        >
                          {ce.targetRole ? `${ce.targetRole.toUpperCase()}: ` : ""}
                          {ce.energy ? `ENG ${ce.energy > 0 ? "+" : ""}${ce.energy} ` : ""}
                          {ce.morale ? `MOR ${ce.morale > 0 ? "+" : ""}${ce.morale} ` : ""}
                          {ce.skill ? `SKL ${ce.skill > 0 ? "+" : ""}${ce.skill}` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-zinc-400">
                    Sprint {sprintNum} clear. Review crew chat or run a poll before
                    advancing.
                  </p>
                )}

                {!isReadOnly && (
                  <button
                    type="button"
                    disabled={!validation.canAdvance}
                    onClick={advancePhase}
                    className="btn-primary w-full font-mono text-xs uppercase tracking-wider"
                  >
                    {round < 8
                      ? `COMPLETE SPRINT ${sprintNum} & ADVANCE CLOCK →`
                      : "FREEZE CODE & ENTER PITCH DECK ROUND →"}
                  </button>
                )}
              </div>
            )}
          </div>

          <HealthMonitor meters={meters} evaluated />

          {/* Feature Checklist */}
          <div className="card space-y-3">
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
              FEATURE BUILD PROGRESS
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {features.map((feat) => {
                const done = completedFeatureIds.includes(feat.id);
                return (
                  <div
                    key={feat.id}
                    className={`flex items-center justify-between rounded border px-3 py-2 font-mono text-xs ${
                      done
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-card-border bg-zinc-950 text-zinc-400"
                    }`}
                  >
                    <span className="truncate">{feat.name}</span>
                    <span className="ml-2 shrink-0 text-[10px] uppercase">
                      {done ? "SHIPPED" : "QUEUED"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: CREW / CHAT Tabs + CREW POLL BOT */}
        <div className="space-y-6 lg:col-span-6">
          {/* Tabs Card */}
          <div className="card space-y-4">
            <div className="flex items-center justify-between border-b border-card-border pb-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("chat")}
                  className={`flex items-center gap-1.5 rounded px-3 py-1.5 font-mono text-xs uppercase transition-colors ${
                    activeTab === "chat"
                      ? "bg-foreground font-bold text-background"
                      : "border border-card-border bg-zinc-950 text-zinc-400 hover:text-white"
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>CHAT ({chat.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("crew")}
                  className={`flex items-center gap-1.5 rounded px-3 py-1.5 font-mono text-xs uppercase transition-colors ${
                    activeTab === "crew"
                      ? "bg-foreground font-bold text-background"
                      : "border border-card-border bg-zinc-950 text-zinc-400 hover:text-white"
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>CREW ({crew.length})</span>
                </button>
              </div>

              {activeTab === "chat" && !isReadOnly && (
                <button
                  type="button"
                  disabled={chatLoading}
                  onClick={() => fetchCrewChat("manual_checkin")}
                  className="flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-[10px] uppercase text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
                >
                  {chatLoading ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Send className="h-3 w-3" />
                  )}
                  <span>PING TEAM</span>
                </button>
              )}
            </div>

            {activeTab === "crew" ? (
              <div className="space-y-3">
                {crew.map((member) => (
                  <div
                    key={member.id}
                    className="rounded-md border border-card-border bg-zinc-950 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl">{member.avatar}</span>
                        <div>
                          <div className="font-mono text-sm font-bold text-white">
                            {member.name}
                          </div>
                          <div className="font-mono text-[10px] uppercase text-zinc-400">
                            {member.role} · {member.personality}
                          </div>
                        </div>
                      </div>
                      <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                        SKILL {member.skill}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                          <span className="flex items-center gap-1">
                            <Battery className="h-3 w-3" /> ENERGY
                          </span>
                          <span>{member.energy}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-zinc-900">
                          <div
                            className={`h-full rounded-full ${
                              member.energy < 35
                                ? "bg-accent-red"
                                : member.energy < 65
                                ? "bg-accent-amber"
                                : "bg-accent-green"
                            }`}
                            style={{ width: `${member.energy}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                          <span className="flex items-center gap-1">
                            <Heart className="h-3 w-3" /> MORALE
                          </span>
                          <span>{member.morale}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-zinc-900">
                          <div
                            className={`h-full rounded-full ${
                              member.morale < 35
                                ? "bg-accent-red"
                                : member.morale < 65
                                ? "bg-accent-amber"
                                : "bg-accent-green"
                            }`}
                            style={{ width: `${member.morale}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {chatError && (
                  <div className="flex items-center gap-2 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 font-mono text-[11px] text-amber-300">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{chatError}</span>
                  </div>
                )}

                {/* Pending Suggestion Card */}
                {pendingSuggestion && (
                  <div className="rounded-lg border border-amber-500/40 bg-zinc-950 p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                      <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-accent-amber">
                        <Sparkles className="h-4 w-4" />
                        <span>
                          SUGGESTION FROM {pendingSuggestion.from} (
                          {pendingSuggestion.fromRole})
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <dl className="space-y-1.5">
                        <div>
                          <dt className="font-mono text-[10px] uppercase text-zinc-400">
                            OBSERVATION
                          </dt>
                          <dd className="text-zinc-200">{pendingSuggestion.observation}</dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[10px] uppercase text-zinc-400">
                            CONCERN
                          </dt>
                          <dd className="text-zinc-300">{pendingSuggestion.concern}</dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[10px] uppercase text-zinc-400">
                            RECOMMENDATION
                          </dt>
                          <dd className="font-medium text-white">
                            {pendingSuggestion.recommendation}
                          </dd>
                        </div>
                      </dl>
                      <dl className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                        <div>
                          <dt className="font-mono text-[10px] uppercase text-emerald-400">
                            EXPECTED OUTCOME
                          </dt>
                          <dd className="text-zinc-300">
                            {pendingSuggestion.expectedOutcome}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[10px] uppercase text-amber-400">
                            TRADE-OFFS
                          </dt>
                          <dd className="text-zinc-300">{pendingSuggestion.tradeoffs}</dd>
                        </div>
                      </dl>
                    </div>

                    {!isReadOnly && (
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          onClick={applySuggestion}
                          className="btn-primary flex-1 py-1.5 font-mono text-xs uppercase"
                        >
                          APPLY SUGGESTION
                        </button>
                        <button
                          type="button"
                          onClick={ignoreSuggestion}
                          className="btn-secondary flex-1 py-1.5 font-mono text-xs uppercase"
                        >
                          IGNORE
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Message Feed */}
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Team chat history"
                  className="max-h-64 space-y-2 overflow-y-auto pr-1"
                >
                  {chat
                    .slice()
                    .reverse()
                    .map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded border px-3 py-2 text-xs ${
                          msg.senderRole === "system"
                            ? "border-zinc-800 bg-zinc-900/60 font-mono text-zinc-400"
                            : "border-card-border bg-zinc-950 text-zinc-200"
                        }`}
                      >
                        <div className="mb-0.5 flex items-center justify-between font-mono text-[10px] uppercase text-zinc-400">
                          <span className="font-bold text-zinc-300">
                            {msg.sender}{" "}
                            {msg.senderRole !== "system" && `// ${msg.senderRole}`}
                          </span>
                        </div>
                        <p className="leading-relaxed">{msg.text}</p>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* Crew Poll Bot */}
          <div className="card space-y-4">
            <div className="flex items-center justify-between border-b border-card-border pb-3">
              <div className="flex items-center gap-2">
                <Vote className="h-4 w-4 text-zinc-400" />
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                  CREW POLL BOT
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase text-zinc-400">
                TEAM CONSENSUS
              </span>
            </div>

            {!isReadOnly && (
              <div className="space-y-2.5">
                <label htmlFor="poll-preset" className="label block">
                  STRATEGIC PROPOSAL
                </label>
                <select
                  id="poll-preset"
                  value={selectedQuestion}
                  onChange={(e) => setSelectedQuestion(e.target.value)}
                  className="w-full rounded-md border border-card-border bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none"
                >
                  {POLL_PRESETS.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </select>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    aria-label="Custom poll proposal"
                    value={customQuestion}
                    onChange={(e) => setCustomQuestion(e.target.value)}
                    placeholder="Or type a custom proposal..."
                    className="flex-1 rounded-md border border-card-border bg-zinc-950 px-3 py-2 font-mono text-xs text-white placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={pollLoading}
                    onClick={handleRunPoll}
                    className="btn-secondary shrink-0 font-mono text-xs uppercase"
                  >
                    {pollLoading ? "VOTING..." : "POLL CREW"}
                  </button>
                </div>
              </div>
            )}

            {pollError && (
              <p className="font-mono text-[11px] text-amber-400">{pollError}</p>
            )}

            {pollBanner && (
              <div
                className={`rounded border px-3 py-2 font-mono text-xs font-bold uppercase ${
                  pollBanner.includes("APPROVED")
                    ? "border-emerald-500/40 bg-emerald-500/10 text-accent-green"
                    : "border-amber-500/40 bg-amber-500/10 text-accent-amber"
                }`}
              >
                {pollBanner}
              </div>
            )}

            {activePoll && pollStats && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-zinc-950 px-3 py-2 font-mono text-xs">
                  <span className="text-zinc-300">CONSENSUS:</span>
                  <span className="font-bold text-white">
                    {pollStats.yes} YES / {pollStats.no} NO ({pollStats.alignment}%
                    alignment)
                  </span>
                </div>

                <div className="space-y-1.5">
                  {activePoll.votes.map((v) => (
                    <div
                      key={v.crewId}
                      className="flex items-start justify-between gap-3 rounded border border-zinc-900 bg-zinc-950 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-zinc-200">
                          {v.crewName}
                        </span>
                        <p className="text-zinc-400">&ldquo;{v.reason}&rdquo;</p>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          v.vote === "approve"
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                            : v.vote === "reject"
                            ? "border-red-500/40 bg-red-500/10 text-red-400"
                            : "border-zinc-700 bg-zinc-900 text-zinc-400"
                        }`}
                      >
                        {v.vote === "approve"
                          ? "YES"
                          : v.vote === "reject"
                          ? "NO"
                          : "ABSTAIN"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
