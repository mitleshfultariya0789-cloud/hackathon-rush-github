/**
 * Rule-based "AI teammates" engine.
 * Produces chat messages, suggestion cards, and poll votes
 * based on role, personality, and current game state.
 */

import type {
  CrewMember,
  Meters,
  ChatMessage,
  Suggestion,
  PollVote,
  Role,
  Personality,
} from "@/types";
import { SeededRNG } from "./rng";

/* ───── State summary (passed to crew AI) ───── */
export interface CrewAIState {
  phase: string;
  meters: Meters;
  hoursRemaining: number;
  crewEnergy: Record<string, number>;
  crewMorale: Record<string, number>;
  selectedTechIds: string[];
  selectedFeatureIds: string[];
  problemId?: string;
}

/* ───── Chat message generation ───── */

const CHAT_TEMPLATES: Record<Role, Record<string, string[]>> = {
  frontend: {
    stack: [
      "I think we should pick a framework I know well — velocity matters here.",
      "If we go with something trendy, the UI will look impressive but I'll need more time.",
      "Let's not overthink the frontend — pick React or Next.js and move fast.",
    ],
    features: [
      "The dashboard and landing page should be our top priorities for the demo.",
      "I can handle the responsive design pretty quickly if we keep the layout simple.",
      "Let's focus on features that show well in the pitch — visual impact matters.",
    ],
    building: [
      "Making good progress on the UI components. Should have the main screens ready soon.",
      "Hit a styling issue but working through it. Tailwind is saving us time.",
      "The frontend is coming together. Need the API endpoints to hook up the data.",
    ],
    pitch: [
      "The demo flow looks clean. I'll add some smooth transitions for the presentation.",
      "Should we add a loading animation? It makes the app feel more polished.",
      "I'll make sure the demo path is bulletproof. No broken links during the pitch.",
    ],
    general: [
      "How's everyone doing? We're making solid progress.",
      "I need a quick break to refocus. Back in 10.",
      "This is coming together nicely!",
    ],
  },
  backend: {
    stack: [
      "We need a solid database choice. This will make or break our data model.",
      "I'd recommend Postgres for reliability or Supabase for speed of setup.",
      "Whatever we pick, let's make sure the API layer is clean from the start.",
    ],
    features: [
      "Auth and the REST API should come first — everything else depends on them.",
      "I can build the core API in about 3 hours if we keep the schema simple.",
      "Let's not add payment integration unless we have time. It's a rabbit hole.",
    ],
    building: [
      "API endpoints are up. Working on the data validation layer now.",
      "Database schema is solid. Running into some edge cases with the query logic.",
      "Backend is stable. I'll add error handling and rate limiting next.",
    ],
    pitch: [
      "I'll make sure the demo data is seeded and looks realistic.",
      "The API response times are fast. That'll impress the technical judge.",
      "Should I prepare a quick architecture diagram for the tech slide?",
    ],
    general: [
      "Let's keep the commit history clean. Small, focused PRs.",
      "Anyone need help? I've got bandwidth for the next hour.",
      "Remember to handle error cases. The judges will try to break things.",
    ],
  },
  designer: {
    stack: [
      "Whatever framework you choose, make sure it supports good CSS tooling.",
      "I'll start working on the design system while you pick the tech stack.",
      "Tailwind CSS would speed up our styling significantly.",
    ],
    features: [
      "The onboarding walkthrough is crucial for the demo. First impressions matter.",
      "Let me prioritize the data visualization — charts tell a compelling story.",
      "Dark mode is quick to add and always impresses during presentations.",
    ],
    building: [
      "Working on the component library. Consistent design language across all pages.",
      "The color palette and typography are set. Everything should feel cohesive now.",
      "Adding micro-interactions to key actions. Small details make a big difference.",
    ],
    pitch: [
      "The UI is polished. I think the design will really stand out to the judges.",
      "Should we add some animation to the demo flow? It tells a better story.",
      "I've prepared screenshot mockups as backup in case the live demo fails.",
    ],
    general: [
      "Design is about solving problems, not making things pretty. Let's stay focused.",
      "The spacing and alignment look great. Consistent design builds trust.",
      "I added some accessibility features. Screen reader support, focus states.",
    ],
  },
  pm: {
    stack: [
      "Let's think about what tech the judges will find impressive AND what we can ship.",
      "We should pick tech our team actually knows. No time to learn new tools.",
      "Consider the judging criteria: technical execution, business viability, design quality.",
    ],
    features: [
      "Let's ruthlessly prioritize. What's the minimum viable demo?",
      "We have limited hours. I'll create a priority matrix for the features.",
      "The judges want to see a complete story, not a half-finished feature list.",
    ],
    building: [
      "We're on track. 3 of 5 core features are done. Focus on the next two.",
      "I'm tracking our time. We need to leave 2 hours for pitch prep.",
      "Let's do a quick standup. What's blocking each person right now?",
    ],
    pitch: [
      "I'll structure the pitch: Problem → Solution → Demo → Market → Ask.",
      "Practice the pitch at least twice. Time it to stay under 5 minutes.",
      "Let's prepare for tough questions. What are our weaknesses?",
    ],
    general: [
      "Team check-in: how's energy and morale? Should we take a break?",
      "Great work, everyone. We're ahead of schedule.",
      "Let's keep communication tight. Slack or in-person, no context switching.",
    ],
  },
  devops: {
    stack: [
      "Deployment matters. Let's pick something with easy CI/CD — Vercel or Railway.",
      "I'll set up the repo, branch protection, and basic CI pipeline now.",
      "Docker adds complexity but it'll impress the technical judge.",
    ],
    features: [
      "CI/CD pipeline and automated testing should be early priorities.",
      "Rate limiting and security features show maturity to the judges.",
      "The caching layer will help with demo performance.",
    ],
    building: [
      "CI/CD is green. Every push deploys to staging automatically.",
      "Set up monitoring and error tracking. We'll catch issues early.",
      "The deploy pipeline is solid. Here's the staging URL for testing.",
    ],
    pitch: [
      "The live deploy demo is set up. We can show a code change going live in real-time.",
      "I've pre-warmed the servers. No cold start delays during the pitch.",
      "Should we show the monitoring dashboard? It demonstrates operational maturity.",
    ],
    general: [
      "Everyone commit and push frequently. I don't want to lose work.",
      "The staging environment is up. Test your features there before merging.",
      "Let me know if you hit any infrastructure issues. I'm on it.",
    ],
  },
  data: {
    stack: [
      "If we're doing anything ML-related, Python with FastAPI would be ideal on the backend.",
      "We should consider how data flows through the system from day one.",
      "SQLite for quick iteration, migrate to Postgres if we need scale.",
    ],
    features: [
      "Analytics dashboard and data visualization should be high priority.",
      "AI-powered insights will be our differentiator if we can pull it off.",
      "Export to PDF/CSV is an easy win for the business judges.",
    ],
    building: [
      "Data pipeline is set up. Ingestion, transformation, and storage are working.",
      "Working on the analytics queries. The visualization data is almost ready.",
      "I've seeded the database with realistic demo data. Looks convincing.",
    ],
    pitch: [
      "The data visualizations tell a compelling story. Let's lead with them.",
      "I prepared some stats and metrics that make our solution look impressive.",
      "The AI insights demo is ready. It'll be the wow moment in the pitch.",
    ],
    general: [
      "Let's make sure our data model supports all the features we're planning.",
      "I've documented the API contracts. Frontend team can mock against them.",
      "The data quality is good. No null handling surprises in the demo.",
    ],
  },
};

function getPhaseKey(phase: string): string {
  if (["problem", "stack"].includes(phase)) return "stack";
  if (phase === "features") return "features";
  if (phase === "building") return "building";
  if (["pitch", "judging"].includes(phase)) return "pitch";
  return "general";
}

export function generateChatMessages(
  crew: CrewMember[],
  state: CrewAIState,
  trigger: string,
  seed: number
): ChatMessage[] {
  const rng = new SeededRNG(seed);
  const messages: ChatMessage[] = [];
  const phaseKey = getPhaseKey(state.phase);

  // Pick 1-3 crew members to speak
  const speakers = rng.sample(crew, rng.int(1, 3));

  for (const member of speakers) {
    const templates = CHAT_TEMPLATES[member.role]?.[phaseKey] ?? CHAT_TEMPLATES[member.role]?.general ?? [];
    if (templates.length === 0) continue;

    let text = rng.pick(templates) ?? "Let's keep pushing forward!";

    // Personality modifiers
    text = applyPersonalityToChat(text, member.personality, state, rng);

    // Energy-based comments
    if (member.energy < 30) {
      text += " (I'm running low on energy though...)";
    }
    if (member.morale < 30) {
      text += " (Feeling a bit demotivated, honestly.)";
    }
    if (member.morale > 80 && member.energy > 70) {
      text += " 🔥";
    }

    messages.push({
      id: `msg-${member.id}-${Date.now()}-${rng.int(1000, 9999)}`,
      sender: member.name,
      senderRole: member.role,
      text,
      timestamp: Date.now(),
    });
  }

  // Trigger-specific system message
  if (trigger === "phase_change") {
    messages.unshift({
      id: `msg-system-${Date.now()}`,
      sender: "System",
      senderRole: "system",
      text: `Phase changed to: ${state.phase}. The team is regrouping.`,
      timestamp: Date.now(),
    });
  }

  return messages;
}

function applyPersonalityToChat(
  text: string,
  personality: Personality,
  state: CrewAIState,
  rng: SeededRNG
): string {
  switch (personality) {
    case "perfectionist":
      if (state.meters.feasibility < 40) {
        return text + " But we need to focus on code quality — cutting corners will hurt us.";
      }
      return text;
    case "risk-taker":
      if (state.meters.pitch < 40) {
        return text + " We should try something bold to stand out from the competition!";
      }
      return text;
    case "pragmatist":
      if (state.hoursRemaining < 6) {
        return text + " Let's be realistic about what we can ship in the remaining time.";
      }
      return text;
    case "visionary":
      return rng.chance(0.3) ? text + " Imagine if we could scale this to millions of users..." : text;
    case "cautious":
      if (state.selectedTechIds.length > 5) {
        return text + " I'm worried we've taken on too much tech. Simplify?";
      }
      return text;
    case "hustler":
      return text + " Let's move fast and ship it!";
  }
}

/* ───── Suggestion generation ───── */

export function generateSuggestion(
  crew: CrewMember[],
  state: CrewAIState,
  seed: number
): Suggestion | null {
  const rng = new SeededRNG(seed);

  // Find the weakest meter
  const meterEntries = Object.entries(state.meters) as [keyof Meters, number][];
  meterEntries.sort((a, b) => a[1] - b[1]);
  const weakest = meterEntries[0];
  if (!weakest) return null;
  const [weakMeter, rawWeakValue] = weakest;
  const weakValue = Math.round(rawWeakValue);

  // Pick a crew member with relevant role
  const roleForMeter: Record<string, Role[]> = {
    execution: ["frontend", "backend", "devops"],
    feasibility: ["backend", "devops", "data"],
    b2b: ["pm", "data"],
    pitch: ["designer", "pm"],
  };
  const relevantRoles = roleForMeter[weakMeter] ?? ["pm"];
  const suggestor = crew.find((c) => relevantRoles.includes(c.role)) ?? rng.pick(crew);
  if (!suggestor) return null;

  const suggestions: Record<string, {
    observation: string;
    concern: string;
    recommendation: string;
    expectedOutcome: string;
    tradeoffs: string;
    effects: Partial<Meters>;
  }> = {
    execution: {
      observation: `Our execution score is at ${weakValue}. We need to ship more working features.`,
      concern: "At this rate, we won't have enough built for a compelling demo.",
      recommendation: "Focus on completing the core user flow end-to-end before adding extras.",
      expectedOutcome: "A working demo that shows the full happy path.",
      tradeoffs: "We might have to cut some nice-to-have features.",
      effects: { execution: 8 },
    },
    feasibility: {
      observation: `Feasibility is at ${weakValue}. The judges will question if this can actually scale.`,
      concern: "Our technical choices might not hold up under scrutiny.",
      recommendation: "Add error handling, basic tests, and simplify the architecture.",
      expectedOutcome: "A more robust system that handles edge cases gracefully.",
      tradeoffs: "Less time for flashy features, but a stronger technical foundation.",
      effects: { feasibility: 8 },
    },
    b2b: {
      observation: `B2B score is at ${weakValue}. We need a clearer business case.`,
      concern: "The business judges won't see how this makes money.",
      recommendation: "Define target customers, pricing model, and go-to-market strategy.",
      expectedOutcome: "A pitch that answers 'Who pays for this?' convincingly.",
      tradeoffs: "Takes time away from building, but judges weight business viability heavily.",
      effects: { b2b: 8 },
    },
    pitch: {
      observation: `Pitch readiness is at ${weakValue}. Our presentation needs work.`,
      concern: "A great product with a bad pitch loses to a mediocre product with a great pitch.",
      recommendation: "Practice the demo flow, prepare for Q&A, and polish the slide deck.",
      expectedOutcome: "A confident, polished 5-minute presentation.",
      tradeoffs: "Less coding time, but presentation quality is a multiplier on everything else.",
      effects: { pitch: 8 },
    },
  };

  const data = suggestions[weakMeter] ?? suggestions.execution;

  return {
    id: `sug-${Date.now()}-${rng.int(1000, 9999)}`,
    from: suggestor.name,
    fromRole: suggestor.role,
    observation: data.observation,
    concern: data.concern,
    recommendation: data.recommendation,
    expectedOutcome: data.expectedOutcome,
    tradeoffs: data.tradeoffs,
    effects: data.effects,
  };
}

/* ───── Poll voting ───── */

export function generatePollVotes(
  crew: CrewMember[],
  state: CrewAIState,
  question: string,
  options: string[],
  seed: number
): PollVote[] {
  const rng = new SeededRNG(seed);
  const votes: PollVote[] = [];

  for (const member of crew) {
    const vote = computeVote(member, state, question, options, rng);
    votes.push(vote);
  }

  return votes;
}

function computeVote(
  member: CrewMember,
  state: CrewAIState,
  _question: string,
  _options: string[],
  rng: SeededRNG
): PollVote {
  const { personality, energy, morale } = member;

  // Base vote tendency by personality
  let tendency: "approve" | "reject" | "abstain" = "approve";
  let reason = "";

  switch (personality) {
    case "perfectionist":
      // Rejects if quality metrics are low
      if (state.meters.feasibility < 40 || state.meters.execution < 40) {
        tendency = "reject";
        reason = "The quality isn't there yet. We should polish what we have.";
      } else {
        tendency = "approve";
        reason = "Standards are met. Let's proceed.";
      }
      break;

    case "risk-taker":
      // Almost always approves, loves bold moves
      tendency = rng.chance(0.85) ? "approve" : "abstain";
      reason = tendency === "approve"
        ? "Let's go for it! Fortune favors the bold."
        : "I could go either way on this one.";
      break;

    case "pragmatist":
      // Checks hours remaining
      if (state.hoursRemaining < 4) {
        tendency = "reject";
        reason = "We don't have time for this. Focus on what we can finish.";
      } else {
        tendency = "approve";
        reason = "It's practical and achievable. I'm in.";
      }
      break;

    case "visionary":
      // Approves things that boost pitch/b2b
      if (state.meters.pitch < 50 || state.meters.b2b < 50) {
        tendency = "approve";
        reason = "This aligns with our vision. It'll make the pitch stronger.";
      } else {
        tendency = rng.chance(0.5) ? "approve" : "abstain";
        reason = tendency === "approve"
          ? "I see the potential here."
          : "Not sure this moves the needle on our story.";
      }
      break;

    case "cautious":
      // Checks overall risk
      if (state.selectedTechIds.length > 5 || state.meters.feasibility < 35) {
        tendency = "reject";
        reason = "Too risky. We should consolidate what we have first.";
      } else {
        tendency = "approve";
        reason = "Risk seems manageable. Cautious approval.";
      }
      break;

    case "hustler":
      // Approves if energy is high
      tendency = energy > 40 ? "approve" : "abstain";
      reason = energy > 40
        ? "Let's do it! We can ship this."
        : "I need a break first. Can we revisit after some rest?";
      break;
  }

  // Low morale can flip to abstain
  if (morale < 25 && tendency === "approve") {
    tendency = "abstain";
    reason = "I'm not feeling great about anything right now. No strong opinion.";
  }

  // Low energy can flip to abstain
  if (energy < 20) {
    tendency = "abstain";
    reason = "Too tired to think clearly. Go with whatever the team decides.";
  }

  return {
    crewId: member.id,
    crewName: member.name,
    vote: tendency,
    reason,
  };
}

/** Determine consensus from votes */
export function computeConsensus(
  votes: PollVote[]
): "approve" | "reject" | "split" {
  const approve = votes.filter((v) => v.vote === "approve").length;
  const reject = votes.filter((v) => v.vote === "reject").length;
  const total = votes.length;
  if (total === 0) return "split";
  if (approve > total / 2) return "approve";
  if (reject > total / 2) return "reject";
  return "split";
}

/* ───── Organizer recommendation ───── */

export interface OrganizerRecommendation {
  advice: string;
  isTrap: boolean;
  effects: Partial<Meters>;
}

export function generateOrganizerRecommendation(
  phase: string,
  meters: Meters,
  selectedTechIds: string[],
  selectedFeatureIds: string[],
  seed: number
): OrganizerRecommendation {
  const rng = new SeededRNG(seed);

  // 25% chance of a trap recommendation
  const isTrap = rng.chance(0.25);

  if (isTrap) {
    const traps: OrganizerRecommendation[] = [
      {
        advice: "You should definitely rebuild your backend in Rust for the last 4 hours. The performance gains will wow the judges!",
        isTrap: true,
        effects: { execution: -10, feasibility: -8 },
      },
      {
        advice: "Add blockchain integration! Every winning hackathon project uses Web3 these days.",
        isTrap: true,
        effects: { execution: -6, feasibility: -5, pitch: 2 },
      },
      {
        advice: "Scrap your current design and start the UI from scratch. I saw a team win with a completely different look.",
        isTrap: true,
        effects: { execution: -12, pitch: -4 },
      },
      {
        advice: "You should implement microservices architecture. Monoliths never win hackathons.",
        isTrap: true,
        effects: { execution: -8, feasibility: -6 },
      },
    ];
    return rng.pick(traps) ?? traps[0];
  }

  // Genuine advice based on weakest area
  const meterEntries = Object.entries(meters) as [keyof Meters, number][];
  meterEntries.sort((a, b) => a[1] - b[1]);
  const weakest = meterEntries[0]?.[0] ?? "execution";

  const advice: Record<string, OrganizerRecommendation> = {
    execution: {
      advice: `During ${phase}, your execution could use a boost. Focus on completing your core feature loop — judges want to see a working product, not a feature checklist. You have ${selectedFeatureIds.length} features planned; consider trimming to the top 3.`,
      isTrap: false,
      effects: { execution: 5 },
    },
    feasibility: {
      advice: `Technical feasibility is a concern. With ${selectedTechIds.length} technologies in your stack, consider simplifying. Add error handling and at least one test to show engineering rigor.`,
      isTrap: false,
      effects: { feasibility: 5 },
    },
    b2b: {
      advice: "Your business case needs strengthening. Define your target customer, estimate market size, and explain your revenue model in one sentence. The business judge always asks 'Who pays?'",
      isTrap: false,
      effects: { b2b: 5 },
    },
    pitch: {
      advice: "Polish your pitch! Lead with the problem, show the demo in the middle, and end with a clear ask. Practice at least twice and time yourselves — most teams run over.",
      isTrap: false,
      effects: { pitch: 5 },
    },
  };

  return advice[weakest] ?? advice.execution;
}
