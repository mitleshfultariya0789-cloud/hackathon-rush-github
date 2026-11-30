/* ───────────────────────────────────────────────────────
   CodeSprint — Hackathon Rush: Core type definitions
   ─────────────────────────────────────────────────────── */

/** All game phases in order */
export type Phase =
  | "lobby"
  | "problem"
  | "stack"
  | "features"
  | "building"
  | "pitch"
  | "judging"
  | "results";

/** Avatar emoji key for crew members */
export type Avatar =
  | "🧑‍💻"
  | "👩‍💻"
  | "🧑‍🔬"
  | "👩‍🎨"
  | "🧑‍🚀"
  | "👨‍💼"
  | "👩‍🔧"
  | "🤖";

/** Crew roles */
export type Role =
  | "frontend"
  | "backend"
  | "designer"
  | "pm"
  | "devops"
  | "data";

/** Personality archetypes that drive AI teammate behavior */
export type Personality =
  | "perfectionist"
  | "risk-taker"
  | "pragmatist"
  | "visionary"
  | "cautious"
  | "hustler";

/** A team member */
export interface CrewMember {
  id: string;
  name: string;
  avatar: Avatar;
  role: Role;
  personality: Personality;
  energy: number;    // 0-100
  morale: number;    // 0-100
  skill: number;     // 0-100
}

/** Problem statement to solve during the hackathon */
export interface Problem {
  id: string;
  domain: string;
  title: string;
  description: string;
  difficulty: 1 | 2 | 3;
  suggestedTech: string[];
  stretchObjective: string;
}

/** Tech stack option */
export interface TechOption {
  id: string;
  name: string;
  category: "frontend" | "backend" | "database" | "infra" | "ai";
  tags: string[];
  effects: Meters;
  risk: number;      // 0-100
  note: string;
}

/** Feature the team can build */
export interface Feature {
  id: string;
  name: string;
  hours: number;
  value: number;     // 1-10
  effects: Partial<Meters>;
}

/** Effect on crew member stats */
export interface CrewEffect {
  targetRole?: Role;
  energy?: number;
  morale?: number;
  skill?: number;
}

/** A choice within a game event */
export interface EventChoice {
  label: string;
  effects: Partial<Meters>;
  crewEffects: CrewEffect[];
}

/** Random game event */
export interface GameEvent {
  id: string;
  title: string;
  text: string;
  choices: EventChoice[];
}

/** The four core scoring meters (each 0-100) */
export interface Meters {
  execution: number;
  feasibility: number;
  b2b: number;
  pitch: number;
}

/** Chat message from a crew member or system */
export interface ChatMessage {
  id: string;
  sender: string;
  senderRole: Role | "system";
  text: string;
  timestamp: number;
}

/** AI teammate suggestion card */
export interface Suggestion {
  id: string;
  from: string;
  fromRole: Role;
  observation: string;
  concern: string;
  recommendation: string;
  expectedOutcome: string;
  tradeoffs: string;
  effects: Partial<Meters>;
}

/** A teammate's poll vote */
export interface PollVote {
  crewId: string;
  crewName: string;
  vote: "approve" | "reject" | "abstain";
  reason: string;
}

/** Poll result */
export interface Poll {
  question: string;
  votes: PollVote[];
  consensus: "approve" | "reject" | "split";
}

/** A single slide in the pitch deck */
export interface PitchSlide {
  id: string;
  type: "problem" | "solution" | "demo" | "market" | "tech" | "team" | "traction" | "ask";
  title: string;
  content: string;
  icon: string;
}

/** Judge feedback on one dimension */
export interface JudgeResult {
  judgeName: string;
  judgeType: "technical" | "business" | "design";
  score: number;         // 0-10
  comment: string;
  highlights: string[];
  concerns: string[];
}

/** Final game result */
export interface FinalResult {
  score: number;         // 0-50
  grade: Grade;
  status: string;
  breakdown: Meters;
  judgeResults: JudgeResult[];
  timeTaken: number;
}

/** Letter grades */
export type Grade =
  | "A+"
  | "A"
  | "A-"
  | "B+"
  | "B"
  | "B-"
  | "C+"
  | "C"
  | "C-"
  | "D"
  | "F";
