import { z } from "zod";

/* ───── Meters ───── */
export const MetersSchema = z
  .object({
    execution: z.number().min(0).max(100),
    feasibility: z.number().min(0).max(100),
    b2b: z.number().min(0).max(100),
    pitch: z.number().min(0).max(100),
  })
  .strict();

export const PartialMetersSchema = z
  .object({
    execution: z.number().min(-100).max(100).optional(),
    feasibility: z.number().min(-100).max(100).optional(),
    b2b: z.number().min(-100).max(100).optional(),
    pitch: z.number().min(-100).max(100).optional(),
  })
  .strict();

/* ───── Problem ───── */
export const ProblemSchema = z
  .object({
    id: z.string().min(1).max(32),
    domain: z.string().min(1).max(40),
    title: z.string().min(1).max(100),
    description: z.string().min(1).max(500),
    difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    suggestedTech: z.array(z.string().max(40)).max(10),
    stretchObjective: z.string().min(1).max(300),
  })
  .strict();

/* ───── TechOption ───── */
export const TechOptionSchema = z
  .object({
    id: z.string().min(1).max(32),
    name: z.string().min(1).max(60),
    category: z.enum(["frontend", "backend", "database", "infra", "ai"]),
    tags: z.array(z.string().max(30)).max(10),
    effects: MetersSchema,
    risk: z.number().min(0).max(100),
    note: z.string().min(1).max(300),
  })
  .strict();

/* ───── Feature ───── */
export const FeatureSchema = z
  .object({
    id: z.string().min(1).max(32),
    name: z.string().min(1).max(80),
    hours: z.number().min(0).max(36),
    value: z.number().min(1).max(10),
    effects: PartialMetersSchema,
  })
  .strict();

/* ───── CrewEffect ───── */
export const CrewEffectSchema = z
  .object({
    targetRole: z
      .enum(["frontend", "backend", "designer", "pm", "devops", "data"])
      .optional(),
    energy: z.number().min(-100).max(100).optional(),
    morale: z.number().min(-100).max(100).optional(),
    skill: z.number().min(-100).max(100).optional(),
  })
  .strict();

/* ───── EventChoice ───── */
export const EventChoiceSchema = z
  .object({
    label: z.string().min(1).max(200),
    effects: PartialMetersSchema,
    crewEffects: z.array(CrewEffectSchema).max(10),
  })
  .strict();

/* ───── GameEvent ───── */
export const GameEventSchema = z
  .object({
    id: z.string().min(1).max(32),
    title: z.string().min(1).max(120),
    text: z.string().min(1).max(500),
    choices: z.array(EventChoiceSchema).min(2).max(5),
  })
  .strict();

/* ───── Judge templates ───── */
const JudgeTemplateSchema = z
  .object({
    low: z.array(z.string().max(500)).min(1).max(10),
    mid: z.array(z.string().max(500)).min(1).max(10),
    high: z.array(z.string().max(500)).min(1).max(10),
  })
  .strict();

export const JudgeConfigSchema = z
  .object({
    name: z.string().min(1).max(60),
    type: z.enum(["technical", "business", "design"]),
    templates: JudgeTemplateSchema,
  })
  .strict();

export const JudgesFileSchema = z
  .object({
    judges: z.array(JudgeConfigSchema).length(3),
  })
  .strict();

/* ───── PitchSlide ───── */
export const PitchSlideSchema = z
  .object({
    id: z.string().min(1).max(32),
    type: z.enum([
      "problem",
      "solution",
      "demo",
      "market",
      "tech",
      "team",
      "traction",
      "ask",
    ]),
    title: z.string().min(1).max(80),
    content: z.string().min(1).max(300),
    icon: z.string().min(1).max(16),
  })
  .strict();

/* ───── Collection schemas ───── */
export const ProblemsArraySchema = z.array(ProblemSchema).min(15);
export const TechsArraySchema = z.array(TechOptionSchema).min(35);
export const FeaturesArraySchema = z.array(FeatureSchema).min(25);
export const EventsArraySchema = z.array(GameEventSchema).min(30);
export const SlidesArraySchema = z.array(PitchSlideSchema).min(8);

/* ───── Crew Member ───── */
export const CrewMemberSchema = z
  .object({
    id: z.string().min(1).max(64),
    name: z.string().min(1).max(20),
    avatar: z.enum(["🧑‍💻", "👩‍💻", "🧑‍🔬", "👩‍🎨", "🧑‍🚀", "👨‍💼", "👩‍🔧", "🤖"]),
    role: z.enum(["frontend", "backend", "designer", "pm", "devops", "data"]),
    personality: z.enum([
      "perfectionist",
      "risk-taker",
      "pragmatist",
      "visionary",
      "cautious",
      "hustler",
    ]),
    energy: z.number().min(0).max(100),
    morale: z.number().min(0).max(100),
    skill: z.number().min(0).max(100),
  })
  .strict();

/* ───── API request schemas (all strict with max bounds) ───── */
const StateSummarySchema = z
  .object({
    phase: z.string().min(1).max(30),
    meters: MetersSchema,
    hoursRemaining: z.number().min(0).max(48),
    crewEnergy: z.record(z.string().max(64), z.number().min(0).max(100)),
    crewMorale: z.record(z.string().max(64), z.number().min(0).max(100)),
    selectedTechIds: z.array(z.string().max(32)).max(10),
    selectedFeatureIds: z.array(z.string().max(32)).max(30),
    problemId: z.string().max(32).optional(),
  })
  .strict();

export const CrewChatRequestSchema = z
  .object({
    stateSummary: StateSummarySchema,
    trigger: z.string().min(1).max(50),
    crew: z.array(CrewMemberSchema).max(6).optional(),
  })
  .strict();

export const CrewPollRequestSchema = z
  .object({
    stateSummary: StateSummarySchema,
    question: z.string().min(1).max(200),
    options: z.array(z.string().min(1).max(80)).min(2).max(5),
    crew: z.array(CrewMemberSchema).max(6).optional(),
  })
  .strict();

export const OrganizerRecommendRequestSchema = z
  .object({
    phase: z.string().min(1).max(30),
    meters: MetersSchema,
    selectedTechIds: z.array(z.string().max(32)).max(10),
    selectedFeatureIds: z.array(z.string().max(32)).max(30),
  })
  .strict();

export const JudgeRequestSchema = z
  .object({
    teamName: z.string().min(1).max(40),
    problem: ProblemSchema,
    selectedTech: z.array(TechOptionSchema).max(10),
    selectedFeatures: z.array(FeatureSchema).max(30),
    meters: MetersSchema,
    slideOrder: z.array(z.string().max(32)).max(8),
    completedFeatureIds: z.array(z.string().max(32)).max(30),
    hoursUsed: z.number().min(0).max(48),
    crewAvgEnergy: z.number().min(0).max(100),
    crewAvgMorale: z.number().min(0).max(100),
  })
  .strict();

/**
 * Authoritative server-side score request schema:
 * Server recomputes meters, judge scores, and final grade purely from recorded choices.
 */
export const ScoreRequestSchema = z
  .object({
    problemId: z.string().min(1).max(32),
    selectedTechIds: z.array(z.string().max(32)).max(10),
    completedFeatureIds: z.array(z.string().max(32)).max(30),
    eventChoices: z
      .array(
        z
          .object({
            eventId: z.string().min(1).max(32),
            choiceIndex: z.number().int().min(0).max(5),
          })
          .strict()
      )
      .max(15),
    qaChoices: z
      .array(
        z
          .object({
            qIndex: z.number().int().min(0).max(2),
            answerIndex: z.number().int().min(0).max(2),
          })
          .strict()
      )
      .max(3),
    slideOrder: z.array(z.string().max(32)).max(8),
    pollApprovedCount: z.number().int().min(0).max(10).optional().default(0),
    suggestionAppliedDeltas: z.array(PartialMetersSchema).max(10).optional().default([]),
    organizerTrapApplied: z.boolean().optional().default(false),
    organizerTrapDelta: PartialMetersSchema.optional(),
    organizerGenuineDelta: PartialMetersSchema.optional(),
    hoursUsed: z.number().min(0).max(48),
    totalHours: z.number().min(1).max(48),
  })
  .strict();

export const ProblemDrawQuerySchema = z
  .object({
    seed: z.string().max(200).optional(),
    exclude: z.string().max(2000).optional(),
  })
  .strict();
