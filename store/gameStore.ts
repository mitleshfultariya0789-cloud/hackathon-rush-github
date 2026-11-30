import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { z } from "zod";
import { sanitizeUserName } from "@/lib/sanitize";
import {
  CrewMemberSchema,
  FeatureSchema,
  MetersSchema,
  ProblemSchema,
  TechOptionSchema,
} from "@/data/schemas";
import type {
  Avatar,
  ChatMessage,
  CrewEffect,
  CrewMember,
  Feature,
  FinalResult,
  GameEvent,
  JudgeResult,
  Meters,
  Personality,
  Phase,
  Poll,
  Problem,
  Role,
  Suggestion,
  TechOption,
} from "@/types";
import {
  clampMeters,
  computeMeters,
  computeNarrativeScore,
  defaultMeters,
} from "@/lib/scoring";
import { events as allEvents } from "@/data";
import { SeededRNG } from "@/lib/rng";

export const HOURS_BUDGET = 36;
export const MAX_REROLLS = 2;
export const TOTAL_ROUNDS = 11;

export const PHASE_ORDER: Phase[] = [
  "lobby",
  "problem",
  "stack",
  "features",
  "building",
  "pitch",
  "judging",
  "results",
];

export const PHASE_LABELS: Record<Phase, string> = {
  lobby: "ASSEMBLE YOUR CREW",
  problem: "PROBLEM SELECTION",
  stack: "TECH STACK",
  features: "FEATURES SCOPE",
  building: "BUILDING SPRINT",
  pitch: "PITCH DECK ROUND",
  judging: "JUDGING & Q&A",
  results: "HACKATHON RESULTS",
};

export interface DecisionLogEntry {
  id: string;
  round: number;
  phase: Phase;
  title: string;
  choiceLabel: string;
  delta: Partial<Meters>;
  impactScore: number;
}

export interface EventOutcome {
  title: string;
  choiceLabel: string;
  effects: Partial<Meters>;
  crewEffects: CrewEffect[];
}

export interface OrganizerTipState {
  advice: string;
  isTrap: boolean;
  effects: Partial<Meters>;
  decision: "pending" | "accepted" | "ignored";
}

export interface QARecord {
  question: string;
  answerLabel: string;
  effects: Partial<Meters>;
}

export interface LeaderProfile {
  name: string;
  avatar: Avatar;
}

export interface GameStoreState {
  phase: Phase;
  round: number;
  seed: number;
  leader: LeaderProfile;
  crew: CrewMember[];
  problem: Problem | null;
  rerollsLeft: number;
  rejectedProblemIds: string[];
  stack: TechOption[];
  techEvaluated: boolean;
  organizerTip: OrganizerTipState | null;
  trapPenalty: Partial<Meters>;
  features: Feature[];
  completedFeatureIds: string[];
  hoursLeft: number;
  meters: Meters;
  day: number;
  clock: string;
  eventLog: DecisionLogEntry[];
  resolvedEventIds: string[];
  currentEvent: GameEvent | null;
  lastEventOutcome: EventOutcome | null;
  chat: ChatMessage[];
  lastChatRound: number | null;
  pendingSuggestion: Suggestion | null;
  activePoll: Poll | null;
  pollBanner: string | null;
  pitchOrder: string[];
  pitchSubmitted: boolean;
  judgeResults: JudgeResult[];
  qaAnswered: Record<number, QARecord>;
  qaAnswerIndices: Record<number, number>;
  eventChoices: Array<{ eventId: string; choiceIndex: number }>;
  pollApprovedCount: number;
  suggestionAppliedDeltas: Array<Partial<Meters>>;
  finalResult: FinalResult | null;
  reviewPhase: Phase | null;
}

export interface GameStoreActions {
  setLeader: (name: string, avatar: Avatar) => void;
  addMember: (member: {
    name: string;
    avatar: Avatar;
    role: Role;
    personality: Personality;
  }) => { ok: boolean; error?: string };
  removeMember: (id: string) => void;
  assignRole: (memberId: string, role: Role) => void;
  drawProblem: (problem: Problem, isReroll?: boolean) => void;
  acceptProblem: () => void;
  selectTech: (tech: TechOption) => void;
  removeTech: (id: string) => void;
  setOrganizerTip: (tip: Omit<OrganizerTipState, "decision">) => void;
  respondOrganizerTip: (accept: boolean) => void;
  toggleFeature: (feature: Feature) => void;
  resolveEvent: (choiceIndex: number) => void;
  appendChat: (messages: ChatMessage[], suggestion?: Suggestion | null) => void;
  markChatRound: (round: number) => void;
  applySuggestion: () => void;
  ignoreSuggestion: () => void;
  castPoll: (poll: Poll) => void;
  setPitchOrder: (order: string[]) => void;
  submitPitch: () => void;
  setJudgeResults: (results: JudgeResult[]) => void;
  answerQA: (
    qIndex: number,
    question: string,
    answerLabel: string,
    effects: Partial<Meters>,
    answerIndex?: number
  ) => void;
  setFinalResult: (result: FinalResult) => void;
  advancePhase: () => void;
  setReviewPhase: (phase: Phase | null) => void;
  resetGame: (newSeed?: number) => void;
}

function calcImpactScore(delta: Partial<Meters>): number {
  return (
    (delta.execution ?? 0) +
    (delta.feasibility ?? 0) +
    (delta.b2b ?? 0) +
    (delta.pitch ?? 0)
  );
}

function advanceClockForRound(round: number): { day: number; clock: string } {
  switch (round) {
    case 5:
      return { day: 1, clock: "09:41" };
    case 6:
      return { day: 1, clock: "15:20" };
    case 7:
      return { day: 1, clock: "22:15" };
    case 8:
      return { day: 2, clock: "08:30" };
    case 9:
      return { day: 2, clock: "11:00" };
    case 10:
      return { day: 2, clock: "13:30" };
    case 11:
      return { day: 2, clock: "15:00" };
    default:
      return { day: 1, clock: "09:00" };
  }
}

function pickNextEvent(
  seed: number,
  round: number,
  resolvedIds: string[]
): GameEvent | null {
  const rng = new SeededRNG(seed + round * 97);
  const available = allEvents.filter((e) => !resolvedIds.includes(e.id));
  if (available.length === 0) return null;
  return rng.pick(available) ?? available[0] ?? null;
}

function applyCrewDelta(
  crew: CrewMember[],
  effects: CrewEffect[]
): CrewMember[] {
  if (effects.length === 0) return crew;
  return crew.map((member) => {
    const matching = effects.filter(
      (e) => !e.targetRole || e.targetRole === member.role
    );
    if (matching.length === 0) return member;
    let { energy, morale, skill } = member;
    for (const eff of matching) {
      energy = Math.min(100, Math.max(0, energy + (eff.energy ?? 0)));
      morale = Math.min(100, Math.max(0, morale + (eff.morale ?? 0)));
      skill = Math.min(100, Math.max(0, skill + (eff.skill ?? 0)));
    }
    return { ...member, energy, morale, skill };
  });
}

function createInitialState(seed?: number): GameStoreState {
  const activeSeed = seed ?? Math.floor(Math.random() * 900000) + 100000;
  return {
    phase: "lobby",
    round: 1,
    seed: activeSeed,
    leader: { name: "", avatar: "🧑‍💻" },
    crew: [
      {
        id: "crew-1",
        name: "Alex",
        avatar: "👩‍💻",
        role: "frontend",
        personality: "pragmatist",
        energy: 95,
        morale: 85,
        skill: 78,
      },
      {
        id: "crew-2",
        name: "Jordan",
        avatar: "🧑‍🔬",
        role: "backend",
        personality: "perfectionist",
        energy: 95,
        morale: 82,
        skill: 82,
      },
    ],
    problem: null,
    rerollsLeft: MAX_REROLLS,
    rejectedProblemIds: [],
    stack: [],
    techEvaluated: false,
    organizerTip: null,
    trapPenalty: {},
    features: [],
    completedFeatureIds: [],
    hoursLeft: HOURS_BUDGET,
    meters: defaultMeters(),
    day: 1,
    clock: "09:00",
    eventLog: [],
    resolvedEventIds: [],
    currentEvent: null,
    lastEventOutcome: null,
    chat: [
      {
        id: "sys-init",
        sender: "System",
        senderRole: "system",
        text: "Hackathon lobby opened. Assemble 3–6 crew members to begin.",
        timestamp: Date.now(),
      },
    ],
    lastChatRound: null,
    pendingSuggestion: null,
    activePoll: null,
    pollBanner: null,
    pitchOrder: ["", "", "", "", ""],
    pitchSubmitted: false,
    judgeResults: [],
    qaAnswered: {},
    qaAnswerIndices: {},
    eventChoices: [],
    pollApprovedCount: 0,
    suggestionAppliedDeltas: [],
    finalResult: null,
    reviewPhase: null,
  };
}

/** Pure validation helper for phase progression & UI feedback */
export function validatePhaseTransition(state: GameStoreState): {
  canAdvance: boolean;
  reason: string;
} {
  switch (state.phase) {
    case "lobby": {
      if (!state.leader.name.trim()) {
        return { canAdvance: false, reason: "Enter a leader name (max 20 chars)." };
      }
      if (state.leader.name.trim().length > 20) {
        return { canAdvance: false, reason: "Leader name must be 20 chars or fewer." };
      }
      if (state.crew.length < 3) {
        return {
          canAdvance: false,
          reason: `Need at least 3 crew members (${state.crew.length}/3 minimum).`,
        };
      }
      if (state.crew.length > 6) {
        return { canAdvance: false, reason: "Maximum 6 crew members allowed." };
      }
      const names = state.crew.map((c) => c.name.trim().toLowerCase());
      if (new Set(names).size !== names.length) {
        return { canAdvance: false, reason: "Duplicate crew member names are not allowed." };
      }
      return { canAdvance: true, reason: "Crew ready for problem selection." };
    }
    case "problem": {
      if (!state.problem) {
        return { canAdvance: false, reason: "Draw a challenge problem first." };
      }
      return { canAdvance: true, reason: "Ready to accept challenge." };
    }
    case "stack": {
      const requiredCats: Array<TechOption["category"]> = [
        "frontend",
        "backend",
        "database",
        "infra",
      ];
      const missing = requiredCats.filter(
        (cat) => !state.stack.some((t) => t.category === cat)
      );
      if (missing.length > 0) {
        return {
          canAdvance: false,
          reason: `Select 1 option for: ${missing.join(", ").toUpperCase()}.`,
        };
      }
      return { canAdvance: true, reason: "Architecture complete." };
    }
    case "features": {
      if (state.features.length === 0) {
        return { canAdvance: false, reason: "Select at least 1 feature to build." };
      }
      return { canAdvance: true, reason: "Feature scope locked." };
    }
    case "building": {
      if (state.currentEvent) {
        return {
          canAdvance: false,
          reason: "Resolve the active hackathon event before advancing.",
        };
      }
      return {
        canAdvance: true,
        reason:
          state.round < 8
            ? `Advance to Sprint ${state.round - 3} of 4`
            : "Proceed to Pitch Deck Round",
      };
    }
    case "pitch": {
      const filled = state.pitchOrder.filter((id) => Boolean(id)).length;
      if (filled < 5) {
        return {
          canAdvance: false,
          reason: `Place all 5 storyline slides (${filled}/5 placed).`,
        };
      }
      return { canAdvance: true, reason: "Pitch deck ready for judging." };
    }
    case "judging": {
      if (state.judgeResults.length < 3) {
        return { canAdvance: false, reason: "Waiting for judges' evaluations." };
      }
      if (Object.keys(state.qaAnswered).length < 3) {
        return {
          canAdvance: false,
          reason: `Answer all 3 judge Q&A questions (${Object.keys(state.qaAnswered).length}/3).`,
        };
      }
      return { canAdvance: true, reason: "View final hackathon results." };
    }
    case "results":
      return { canAdvance: false, reason: "Hackathon completed." };
  }
}

const PersistedStateSchema = z.object({
  phase: z.enum([
    "lobby",
    "problem",
    "stack",
    "features",
    "building",
    "pitch",
    "judging",
    "results",
  ]),
  round: z.number().int().min(1).max(TOTAL_ROUNDS),
  seed: z.number().int().min(0),
  leader: z.object({
    name: z.string().max(20),
    avatar: z.enum(["🧑‍💻", "👩‍💻", "🧑‍🔬", "👩‍🎨", "🧑‍🚀", "👨‍💼", "👩‍🔧", "🤖"]),
  }),
  crew: z.array(CrewMemberSchema).max(6),
  problem: ProblemSchema.nullable(),
  rerollsLeft: z.number().int().min(0).max(MAX_REROLLS),
  rejectedProblemIds: z.array(z.string()).max(15),
  stack: z.array(TechOptionSchema).max(10),
  techEvaluated: z.boolean(),
  features: z.array(FeatureSchema).max(25),
  completedFeatureIds: z.array(z.string()).max(25),
  hoursLeft: z.number().min(0).max(HOURS_BUDGET),
  meters: MetersSchema,
  day: z.number().int().min(1).max(5),
  clock: z.string().max(16),
  pitchOrder: z.array(z.string()).max(8),
});

export function validatePersistedState(
  raw: unknown,
  fallback: GameStoreState & GameStoreActions
): GameStoreState & GameStoreActions {
  const parsed = PersistedStateSchema.safeParse(raw);
  if (!parsed.success) {
    return { ...fallback, ...createInitialState() };
  }
  // Merge validated slice with full fallback defaults (preserves action functions)
  return {
    ...fallback,
    ...(raw as Partial<GameStoreState>),
  };
}

const noopStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

const safeStorage = createJSONStorage(() =>
  typeof window !== "undefined" &&
  typeof window.localStorage?.setItem === "function"
    ? window.localStorage
    : noopStorage
);

export const useGameStore = create<GameStoreState & GameStoreActions>()(
  persist(
    (set, get) => ({
      ...createInitialState(42026),

      setLeader: (name, avatar) => {
        if (get().phase !== "lobby") return;
        set({ leader: { name: sanitizeUserName(name, 20), avatar } });
      },

      addMember: (member) => {
        const state = get();
        if (state.phase !== "lobby") {
          return { ok: false, error: "Can only edit crew in Lobby." };
        }
        const trimmed = sanitizeUserName(member.name, 20).trim();
        if (!trimmed) {
          return { ok: false, error: "Member name is required." };
        }
        if (state.crew.length >= 6) {
          return { ok: false, error: "Roster is full (6/6)." };
        }
        const lower = trimmed.toLowerCase();
        if (
          state.crew.some((c) => c.name.trim().toLowerCase() === lower) ||
          (state.leader.name.trim().toLowerCase() === lower && lower.length > 0)
        ) {
          return { ok: false, error: `Name "${trimmed}" is already on the team.` };
        }

        const newMember: CrewMember = {
          id: `crew-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: trimmed,
          avatar: member.avatar,
          role: member.role,
          personality: member.personality,
          energy: 95,
          morale: 85,
          skill: 75,
        };
        set({ crew: [...state.crew, newMember] });
        return { ok: true };
      },

      removeMember: (id) => {
        const state = get();
        if (state.phase !== "lobby") return;
        set({ crew: state.crew.filter((c) => c.id !== id) });
      },

      assignRole: (memberId, role) => {
        const state = get();
        if (state.phase !== "lobby") return;
        set({
          crew: state.crew.map((c) => (c.id === memberId ? { ...c, role } : c)),
        });
      },

      drawProblem: (problem, isReroll = false) => {
        const state = get();
        if (state.phase !== "problem") return;
        if (isReroll && state.rerollsLeft <= 0) return;

        const prevId = state.problem?.id;
        set({
          problem,
          rerollsLeft: isReroll ? Math.max(0, state.rerollsLeft - 1) : state.rerollsLeft,
          rejectedProblemIds:
            prevId && !state.rejectedProblemIds.includes(prevId)
              ? [...state.rejectedProblemIds, prevId]
              : state.rejectedProblemIds,
        });
      },

      acceptProblem: () => {
        const state = get();
        if (state.phase !== "problem" || !state.problem) return;
        set({
          phase: "stack",
          round: 3,
          day: 1,
          clock: "09:15",
          reviewPhase: null,
          chat: [
            ...state.chat,
            {
              id: `sys-${Date.now()}`,
              sender: "System",
              senderRole: "system",
              text: `Challenge locked: ${state.problem.title}. Timer started! Choose your tech stack.`,
              timestamp: Date.now(),
            },
          ],
        });
      },

      selectTech: (tech) => {
        const state = get();
        if (state.phase !== "stack") return;

        // Replace existing selection in same category (1 per category)
        const filtered = state.stack.filter((t) => t.category !== tech.category);
        const nextStack = [...filtered, tech];
        const nextMeters = computeMeters(nextStack, [], {});

        set({
          stack: nextStack,
          techEvaluated: true,
          meters: nextMeters,
        });
      },

      removeTech: (id) => {
        const state = get();
        if (state.phase !== "stack") return;
        const nextStack = state.stack.filter((t) => t.id !== id);
        const nextMeters =
          nextStack.length === 0 ? defaultMeters() : computeMeters(nextStack, [], {});
        set({
          stack: nextStack,
          techEvaluated: nextStack.length > 0,
          meters: nextMeters,
        });
      },

      setOrganizerTip: (tip) => {
        const state = get();
        if (state.phase !== "stack") return;
        set({
          organizerTip: {
            ...tip,
            decision: "pending",
          },
        });
      },

      respondOrganizerTip: (accept) => {
        const state = get();
        if (state.phase !== "stack" || !state.organizerTip) return;
        if (state.organizerTip.decision !== "pending") return;

        if (!accept) {
          set({
            organizerTip: { ...state.organizerTip, decision: "ignored" },
            eventLog: [
              ...state.eventLog,
              {
                id: `org-ign-${Date.now()}`,
                round: state.round,
                phase: "stack",
                title: "Organizer Advice",
                choiceLabel: "Ignored organizer tip",
                delta: {},
                impactScore: 0,
              },
            ],
          });
          return;
        }

        // If it's a trap, defer the negative penalty until judging so player only finds out in judging!
        if (state.organizerTip.isTrap) {
          set({
            organizerTip: { ...state.organizerTip, decision: "accepted" },
            trapPenalty: {
              execution:
                (state.trapPenalty.execution ?? 0) +
                (state.organizerTip.effects.execution ?? 0),
              feasibility:
                (state.trapPenalty.feasibility ?? 0) +
                (state.organizerTip.effects.feasibility ?? 0),
              b2b:
                (state.trapPenalty.b2b ?? 0) +
                (state.organizerTip.effects.b2b ?? 0),
              pitch:
                (state.trapPenalty.pitch ?? 0) +
                (state.organizerTip.effects.pitch ?? 0),
            },
            eventLog: [
              ...state.eventLog,
              {
                id: `org-trap-${Date.now()}`,
                round: state.round,
                phase: "stack",
                title: "Organizer Trap Accepted",
                choiceLabel: "Followed risky organizer suggestion",
                delta: state.organizerTip.effects,
                impactScore: calcImpactScore(state.organizerTip.effects),
              },
            ],
          });
        } else {
          const eff = state.organizerTip.effects;
          set({
            organizerTip: { ...state.organizerTip, decision: "accepted" },
            meters: clampMeters({
              execution: state.meters.execution + (eff.execution ?? 0),
              feasibility: state.meters.feasibility + (eff.feasibility ?? 0),
              b2b: state.meters.b2b + (eff.b2b ?? 0),
              pitch: state.meters.pitch + (eff.pitch ?? 0),
            }),
            eventLog: [
              ...state.eventLog,
              {
                id: `org-acc-${Date.now()}`,
                round: state.round,
                phase: "stack",
                title: "Organizer Advice Accepted",
                choiceLabel: "Applied organizer tip",
                delta: eff,
                impactScore: calcImpactScore(eff),
              },
            ],
          });
        }
      },

      toggleFeature: (feature) => {
        const state = get();
        if (state.phase !== "features") return;

        const exists = state.features.some((f) => f.id === feature.id);
        let nextFeatures: Feature[];
        if (exists) {
          nextFeatures = state.features.filter((f) => f.id !== feature.id);
        } else {
          if (state.hoursLeft < feature.hours) return; // Cannot exceed budget
          nextFeatures = [...state.features, feature];
        }

        const usedHours = nextFeatures.reduce((sum, f) => sum + f.hours, 0);
        set({
          features: nextFeatures,
          hoursLeft: Math.max(0, HOURS_BUDGET - usedHours),
        });
      },

      resolveEvent: (choiceIndex) => {
        const state = get();
        if (state.phase !== "building" || !state.currentEvent) return;
        const choice = state.currentEvent.choices[choiceIndex];
        if (!choice) return;

        const nextMeters = clampMeters({
          execution: state.meters.execution + (choice.effects.execution ?? 0),
          feasibility: state.meters.feasibility + (choice.effects.feasibility ?? 0),
          b2b: state.meters.b2b + (choice.effects.b2b ?? 0),
          pitch: state.meters.pitch + (choice.effects.pitch ?? 0),
        });

        const nextCrew = applyCrewDelta(state.crew, choice.crewEffects);
        const eventId = state.currentEvent.id;
        const eventTitle = state.currentEvent.title;

        set({
          meters: nextMeters,
          crew: nextCrew,
          resolvedEventIds: [...state.resolvedEventIds, eventId],
          eventChoices: [...state.eventChoices, { eventId, choiceIndex }],
          currentEvent: null,
          lastEventOutcome: {
            title: eventTitle,
            choiceLabel: choice.label,
            effects: choice.effects,
            crewEffects: choice.crewEffects,
          },
          eventLog: [
            ...state.eventLog,
            {
              id: `evt-${eventId}-${Date.now()}`,
              round: state.round,
              phase: "building",
              title: eventTitle,
              choiceLabel: choice.label,
              delta: choice.effects,
              impactScore: calcImpactScore(choice.effects),
            },
          ],
        });
      },

      appendChat: (messages, suggestion) => {
        const state = get();
        if (state.phase !== "building") return;
        const combined = [...state.chat, ...messages];
        const capped = combined.length > 120 ? combined.slice(-120) : combined;
        set({
          chat: capped,
          pendingSuggestion:
            suggestion !== undefined ? suggestion : state.pendingSuggestion,
        });
      },

      markChatRound: (round) => {
        if (get().phase !== "building") return;
        set({ lastChatRound: round });
      },

      applySuggestion: () => {
        const state = get();
        if (state.phase !== "building" || !state.pendingSuggestion) return;
        const sug = state.pendingSuggestion;

        const nextMeters = clampMeters({
          execution: state.meters.execution + (sug.effects.execution ?? 0),
          feasibility: state.meters.feasibility + (sug.effects.feasibility ?? 0),
          b2b: state.meters.b2b + (sug.effects.b2b ?? 0),
          pitch: state.meters.pitch + (sug.effects.pitch ?? 0),
        });

        set({
          meters: nextMeters,
          pendingSuggestion: null,
          suggestionAppliedDeltas: [...state.suggestionAppliedDeltas, sug.effects],
          chat: [
            ...state.chat,
            {
              id: `sug-app-${Date.now()}`,
              sender: "System",
              senderRole: "system",
              text: `Applied ${sug.from}'s recommendation: ${sug.recommendation}`,
              timestamp: Date.now(),
            },
          ],
          eventLog: [
            ...state.eventLog,
            {
              id: `sug-${Date.now()}`,
              round: state.round,
              phase: "building",
              title: `${sug.from}'s Suggestion`,
              choiceLabel: "Applied recommendation",
              delta: sug.effects,
              impactScore: calcImpactScore(sug.effects),
            },
          ],
        });
      },

      ignoreSuggestion: () => {
        const state = get();
        if (state.phase !== "building" || !state.pendingSuggestion) return;
        const sug = state.pendingSuggestion;

        // Ignoring teammate suggestion causes slight morale dip on that role
        const nextCrew = applyCrewDelta(state.crew, [
          { targetRole: sug.fromRole, morale: -4 },
        ]);

        set({
          crew: nextCrew,
          pendingSuggestion: null,
          chat: [
            ...state.chat,
            {
              id: `sug-ign-${Date.now()}`,
              sender: "System",
              senderRole: "system",
              text: `Ignored ${sug.from}'s suggestion (-4 morale for ${sug.fromRole}).`,
              timestamp: Date.now(),
            },
          ],
          eventLog: [
            ...state.eventLog,
            {
              id: `sug-ign-${Date.now()}`,
              round: state.round,
              phase: "building",
              title: `${sug.from}'s Suggestion`,
              choiceLabel: "Ignored suggestion",
              delta: {},
              impactScore: -2,
            },
          ],
        });
      },

      castPoll: (poll) => {
        const state = get();
        if (state.phase !== "building") return;

        let nextMeters = state.meters;
        let banner: string | null = null;
        const nextLog = [...state.eventLog];

        if (poll.consensus === "approve") {
          const bonus = 4;
          nextMeters = clampMeters({
            ...state.meters,
            pitch: state.meters.pitch + bonus,
          });
          banner = `PROPOSAL APPROVED +${bonus} pitch bonus`;
          nextLog.push({
            id: `poll-${Date.now()}`,
            round: state.round,
            phase: "building",
            title: "Crew Poll Consensus",
            choiceLabel: poll.question,
            delta: { pitch: bonus },
            impactScore: bonus,
          });
        } else if (poll.consensus === "reject") {
          banner = "PROPOSAL REJECTED // Team advises caution";
        } else {
          banner = "SPLIT VOTE // No consensus reached";
        }

        set({
          activePoll: poll,
          pollBanner: banner,
          pollApprovedCount:
            poll.consensus === "approve"
              ? state.pollApprovedCount + 1
              : state.pollApprovedCount,
          meters: nextMeters,
          eventLog: nextLog,
        });
      },

      setPitchOrder: (order) => {
        const state = get();
        if (state.phase !== "pitch") return;
        set({ pitchOrder: order });
      },

      submitPitch: () => {
        const state = get();
        if (state.phase !== "pitch") return;
        const filled = state.pitchOrder.filter((id) => Boolean(id));
        if (filled.length < 5) return;

        const evaluation = computeNarrativeScore(filled);
        const nextMeters = clampMeters({
          ...state.meters,
          pitch: state.meters.pitch + evaluation.bonus,
        });

        // Reveal deferred organizer trap penalty as judging begins
        const finalJudgingMeters = clampMeters({
          execution: nextMeters.execution + (state.trapPenalty.execution ?? 0),
          feasibility: nextMeters.feasibility + (state.trapPenalty.feasibility ?? 0),
          b2b: nextMeters.b2b + (state.trapPenalty.b2b ?? 0),
          pitch: nextMeters.pitch + (state.trapPenalty.pitch ?? 0),
        });

        const clockInfo = advanceClockForRound(10);

        set({
          pitchSubmitted: true,
          meters: finalJudgingMeters,
          phase: "judging",
          round: 10,
          day: clockInfo.day,
          clock: clockInfo.clock,
          reviewPhase: null,
          eventLog: [
            ...state.eventLog,
            {
              id: `pitch-${Date.now()}`,
              round: 9,
              phase: "pitch",
              title: "Pitch Deck Narrative",
              choiceLabel: evaluation.ratingLabel,
              delta: { pitch: evaluation.bonus },
              impactScore: evaluation.bonus,
            },
          ],
        });
      },

      setJudgeResults: (results) => {
        const state = get();
        if (state.phase !== "judging") return;
        set({ judgeResults: results });
      },

      answerQA: (qIndex, question, answerLabel, effects, answerIndex) => {
        const state = get();
        if (state.phase !== "judging") return;
        if (state.qaAnswered[qIndex]) return;

        const nextMeters = clampMeters({
          execution: state.meters.execution + (effects.execution ?? 0),
          feasibility: state.meters.feasibility + (effects.feasibility ?? 0),
          b2b: state.meters.b2b + (effects.b2b ?? 0),
          pitch: state.meters.pitch + (effects.pitch ?? 0),
        });

        // Adjust judge scores slightly based on Q&A response
        const avgDelta = calcImpactScore(effects) / 10;
        const updatedJudges = state.judgeResults.map((j) => ({
          ...j,
          score: Math.min(10, Math.max(0, Math.round((j.score + avgDelta * 0.6) * 10) / 10)),
        }));

        set({
          meters: nextMeters,
          judgeResults: updatedJudges,
          qaAnswered: {
            ...state.qaAnswered,
            [qIndex]: { question, answerLabel, effects },
          },
          qaAnswerIndices:
            answerIndex !== undefined
              ? { ...state.qaAnswerIndices, [qIndex]: answerIndex }
              : state.qaAnswerIndices,
          eventLog: [
            ...state.eventLog,
            {
              id: `qa-${qIndex}-${Date.now()}`,
              round: state.round,
              phase: "judging",
              title: `Judge Q&A #${qIndex + 1}`,
              choiceLabel: answerLabel,
              delta: effects,
              impactScore: calcImpactScore(effects),
            },
          ],
        });
      },

      setFinalResult: (result) => {
        const state = get();
        if (state.phase !== "judging" && state.phase !== "results") return;
        set({ finalResult: result });
      },

      advancePhase: () => {
        const state = get();
        const check = validatePhaseTransition(state);
        if (!check.canAdvance) return;

        if (state.phase === "lobby") {
          set({
            phase: "problem",
            round: 2,
            reviewPhase: null,
          });
          return;
        }

        if (state.phase === "problem") {
          get().acceptProblem();
          return;
        }

        if (state.phase === "stack") {
          set({
            phase: "features",
            round: 4,
            day: 1,
            clock: "09:30",
            reviewPhase: null,
          });
          return;
        }

        if (state.phase === "features") {
          // Initialize Sprint 1 (Round 5) and pick first event
          const clockInfo = advanceClockForRound(5);
          const firstEvent = pickNextEvent(state.seed, 5, state.resolvedEventIds);
          set({
            phase: "building",
            round: 5,
            day: clockInfo.day,
            clock: clockInfo.clock,
            currentEvent: firstEvent,
            lastEventOutcome: null,
            reviewPhase: null,
          });
          return;
        }

        if (state.phase === "building") {
          // Complete 1-2 queued features per sprint
          const remaining = state.features.filter(
            (f) => !state.completedFeatureIds.includes(f.id)
          );
          const batchCount = Math.max(1, Math.ceil(state.features.length / 4));
          const newlyCompleted = remaining.slice(0, batchCount);
          const nextCompletedIds = [
            ...state.completedFeatureIds,
            ...newlyCompleted.map((f) => f.id),
          ];

          const completedFeatureObjs = state.features.filter((f) =>
            nextCompletedIds.includes(f.id)
          );

          // Base meters from tech + completed features + any delta gained from events
          let nextMeters = computeMeters(state.stack, completedFeatureObjs, {});
          // Preserve bonus/penalty deltas from eventLog so far
          for (const entry of state.eventLog) {
            nextMeters = clampMeters({
              execution: nextMeters.execution + (entry.delta.execution ?? 0),
              feasibility: nextMeters.feasibility + (entry.delta.feasibility ?? 0),
              b2b: nextMeters.b2b + (entry.delta.b2b ?? 0),
              pitch: nextMeters.pitch + (entry.delta.pitch ?? 0),
            });
          }

          // Natural energy drain per sprint
          const nextCrew = applyCrewDelta(state.crew, [{ energy: -10 }]);

          if (state.round < 8) {
            const nextRound = state.round + 1;
            const clockInfo = advanceClockForRound(nextRound);
            const nextEvent = pickNextEvent(
              state.seed,
              nextRound,
              state.resolvedEventIds
            );
            set({
              round: nextRound,
              day: clockInfo.day,
              clock: clockInfo.clock,
              completedFeatureIds: nextCompletedIds,
              meters: nextMeters,
              crew: nextCrew,
              currentEvent: nextEvent,
              lastEventOutcome: null,
              activePoll: null,
              pollBanner: null,
            });
          } else {
            // Advance from Building (Round 8) to Pitch (Round 9)
            const clockInfo = advanceClockForRound(9);
            set({
              phase: "pitch",
              round: 9,
              day: clockInfo.day,
              clock: clockInfo.clock,
              completedFeatureIds: nextCompletedIds,
              meters: nextMeters,
              crew: nextCrew,
              currentEvent: null,
              reviewPhase: null,
            });
          }
          return;
        }

        if (state.phase === "pitch") {
          get().submitPitch();
          return;
        }

        if (state.phase === "judging") {
          const clockInfo = advanceClockForRound(11);
          set({
            phase: "results",
            round: 11,
            day: clockInfo.day,
            clock: clockInfo.clock,
            reviewPhase: null,
          });
        }
      },

      setReviewPhase: (reviewPhase) => {
        const state = get();
        if (reviewPhase === null) {
          set({ reviewPhase: null });
          return;
        }
        const currentIdx = PHASE_ORDER.indexOf(state.phase);
        const targetIdx = PHASE_ORDER.indexOf(reviewPhase);
        if (targetIdx < currentIdx || state.phase === "results") {
          set({ reviewPhase });
        }
      },

      resetGame: (newSeed) => {
        set(createInitialState(newSeed));
      },
    }),
    {
      name: "codesprint-hackathon-rush-v2",
      storage: safeStorage,
      merge: (persistedState, currentState) =>
        validatePersistedState(persistedState, currentState),
    }
  )
);
