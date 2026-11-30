/**
 * PURE scoring functions — no side effects, no state mutation.
 * All meters are clamped to 0-100. Never returns NaN.
 */

import type { Meters, TechOption, Feature, JudgeResult, FinalResult, Grade, CrewMember } from "@/types";

/** Clamp a number to [min, max], returning 0 for NaN */
function clamp(val: number, min: number, max: number): number {
  const v = Number.isFinite(val) ? val : 0;
  return Math.min(max, Math.max(min, v));
}

/** Clamp all meter values to 0-100 */
export function clampMeters(m: Partial<Meters>): Meters {
  return {
    execution: clamp(m.execution ?? 0, 0, 100),
    feasibility: clamp(m.feasibility ?? 0, 0, 100),
    b2b: clamp(m.b2b ?? 0, 0, 100),
    pitch: clamp(m.pitch ?? 0, 0, 100),
  };
}

/** Create default meters (all 18 — neutral starting point) */
export function defaultMeters(): Meters {
  return { execution: 18, feasibility: 18, b2b: 18, pitch: 18 };
}

/** Compute meters from selected tech and completed features */
export function computeMeters(
  baseTech: TechOption[],
  completedFeatures: Feature[],
  eventEffects: Partial<Meters>,
  base: Meters = defaultMeters()
): Meters {
  let execution = base.execution;
  let feasibility = base.feasibility;
  let b2b = base.b2b;
  let pitch = base.pitch;

  // Add tech effects
  for (const t of baseTech) {
    execution += t.effects.execution * 0.52;
    feasibility += t.effects.feasibility * 0.52;
    b2b += t.effects.b2b * 0.52;
    pitch += t.effects.pitch * 0.52;

    // Risk penalty: risky tech hurts feasibility & execution stability
    if (t.risk > 20) {
      feasibility -= (t.risk - 20) * 0.28;
      execution -= (t.risk - 20) * 0.14;
    }
  }

  // Add completed feature effects
  for (const f of completedFeatures) {
    execution += f.effects.execution ?? 0;
    feasibility += f.effects.feasibility ?? 0;
    b2b += f.effects.b2b ?? 0;
    pitch += f.effects.pitch ?? 0;
  }

  // Synergy bonus: having tech from multiple categories
  const categories = new Set(baseTech.map((t) => t.category));
  if (categories.size >= 3) {
    execution += 2;
    feasibility += 2;
  }
  if (categories.size >= 4) {
    b2b += 2;
    pitch += 2;
  }

  // Extra layer overhead (optional 5th AI layer adds complexity cost)
  if (baseTech.length >= 5) {
    execution -= 6;
    feasibility -= 5;
  }

  // Over-engineering penalty: too much tech hurts execution
  if (baseTech.length > 6) {
    execution -= (baseTech.length - 6) * 4;
    feasibility -= (baseTech.length - 6) * 3;
  }

  // Apply event effects
  execution += eventEffects.execution ?? 0;
  feasibility += eventEffects.feasibility ?? 0;
  b2b += eventEffects.b2b ?? 0;
  pitch += eventEffects.pitch ?? 0;

  return clampMeters({ execution, feasibility, b2b, pitch });
}

/** Compute individual judge scores (0-10 each) from meters */
export function computeJudgeScores(meters: Meters): {
  technical: number;
  business: number;
  design: number;
} {
  // Technical judge cares about execution & feasibility
  const technical = clamp(
    ((meters.execution * 0.5 + meters.feasibility * 0.4 + meters.pitch * 0.1) / 100) * 10,
    0,
    10
  );

  // Business judge cares about b2b & pitch
  const business = clamp(
    ((meters.b2b * 0.5 + meters.pitch * 0.3 + meters.execution * 0.2) / 100) * 10,
    0,
    10
  );

  // Design judge cares about pitch & execution
  const design = clamp(
    ((meters.pitch * 0.5 + meters.execution * 0.3 + meters.b2b * 0.2) / 100) * 10,
    0,
    10
  );

  return {
    technical: Math.round(technical * 10) / 10,
    business: Math.round(business * 10) / 10,
    design: Math.round(design * 10) / 10,
  };
}

/** Score tier for selecting judge comment templates */
export function scoreTier(score: number): "low" | "mid" | "high" {
  if (score < 4) return "low";
  if (score < 7) return "mid";
  return "high";
}

/** Compute grade from score (0-50) */
export function gradeFromScore(score: number): Grade {
  if (score >= 48) return "A+";
  if (score >= 45) return "A";
  if (score >= 42) return "A-";
  if (score >= 39) return "B+";
  if (score >= 35) return "B";
  if (score >= 32) return "B-";
  if (score >= 28) return "C+";
  if (score >= 24) return "C";
  if (score >= 20) return "C-";
  if (score >= 15) return "D";
  return "F";
}

/** Status string from grade */
export function statusFromGrade(grade: Grade): string {
  switch (grade) {
    case "A+":
      return "🏆 Grand Prize Winner! Legendary hackathon performance!";
    case "A":
      return "🥇 First Place! Outstanding work from start to finish.";
    case "A-":
      return "🥈 Runner Up! Impressive execution and presentation.";
    case "B+":
      return "🥉 Third Place! Strong showing with great potential.";
    case "B":
      return "⭐ Honorable Mention! Solid project with good fundamentals.";
    case "B-":
      return "👏 Good effort! Above average with notable strengths.";
    case "C+":
      return "👍 Decent showing. Some promising ideas but needs polish.";
    case "C":
      return "😐 Average performance. Met basic requirements.";
    case "C-":
      return "😬 Below average. Significant gaps in execution.";
    case "D":
      return "😓 Needs improvement. Major areas fell short.";
    case "F":
      return "💀 Did not finish. Better luck next hackathon!";
  }
}

/** Compute the final result */
export function computeFinal(
  meters: Meters,
  judgeResults: JudgeResult[],
  hoursUsed: number,
  totalHours: number,
  completedFeatureCount: number,
  selectedTechCount: number
): FinalResult {
  // Judge scores contribute up to 30 points (3 judges × 10 max each × weight)
  const judgeTotal = judgeResults.reduce((sum, j) => sum + j.score, 0);
  const judgePoints = clamp((judgeTotal / 30) * 30, 0, 30);

  // Meters contribute up to 15 points
  const meterAvg =
    (meters.execution + meters.feasibility + meters.b2b + meters.pitch) / 4;
  const meterPoints = clamp((meterAvg / 100) * 15, 0, 15);

  // Efficiency bonus: up to 5 points
  const hoursEfficiency = totalHours > 0 ? hoursUsed / totalHours : 0;
  const featureBonus = Math.min(completedFeatureCount * 0.3, 2);
  const techBonus = selectedTechCount >= 3 && selectedTechCount <= 6 ? 1 : 0;
  const efficiencyPoints = clamp(
    hoursEfficiency * 2 + featureBonus + techBonus,
    0,
    5
  );

  const rawScore = judgePoints + meterPoints + efficiencyPoints;
  const score = clamp(Math.round(rawScore * 10) / 10, 0, 50);
  const grade = gradeFromScore(score);
  const status = statusFromGrade(grade);

  return {
    score,
    grade,
    status,
    breakdown: clampMeters(meters),
    judgeResults,
    timeTaken: hoursUsed,
  };
}

/** Compute crew effectiveness modifier (0.5-1.5) based on avg energy and morale */
export function crewEffectiveness(crew: CrewMember[]): number {
  if (crew.length === 0) return 1;
  const avgEnergy = crew.reduce((s, c) => s + c.energy, 0) / crew.length;
  const avgMorale = crew.reduce((s, c) => s + c.morale, 0) / crew.length;
  const avg = (avgEnergy + avgMorale) / 2;
  return clamp(0.5 + (avg / 100), 0.5, 1.5);
}

export interface NarrativeEvaluation {
  bonus: number;
  ratingLabel: string;
  notes: string[];
}

/** Evaluate pitch deck slide order for narrative flow */
export function computeNarrativeScore(slideOrder: string[]): NarrativeEvaluation {
  const validSlides = slideOrder.filter((id) => id.length > 0);
  if (validSlides.length === 0) {
    return {
      bonus: 0,
      ratingLabel: "EMPTY DECK",
      notes: ["Place at least 5 slides into the storyline slots."],
    };
  }

  let bonus = 0;
  const notes: string[] = [];

  const first = validSlides[0];
  const last = validSlides[validSlides.length - 1];

  if (first === "slide-problem") {
    bonus += 5;
    notes.push("+5 Strong hook: Opening with The Problem sets clear stakes.");
  } else if (first === "slide-ask") {
    bonus -= 6;
    notes.push("-6 Jarring start: Opening with The Ask before explaining the product hurts clarity.");
  } else if (first === "slide-traction") {
    bonus -= 3;
    notes.push("-3 Out of order: Traction lands better after explaining the solution.");
  } else if (first === "slide-solution") {
    bonus += 2;
    notes.push("+2 Direct opening: Leading with Our Solution works, though Problem first is stronger.");
  }

  const probIdx = validSlides.indexOf("slide-problem");
  const solIdx = validSlides.indexOf("slide-solution");
  const demoIdx = validSlides.indexOf("slide-demo");

  if (probIdx !== -1 && solIdx !== -1) {
    if (probIdx < solIdx) {
      bonus += 3;
      notes.push("+3 Logical flow: Problem leads naturally into Solution.");
    } else {
      bonus -= 3;
      notes.push("-3 Reverse flow: Solution appears before Problem.");
    }
  }

  if (solIdx !== -1 && demoIdx !== -1 && solIdx < demoIdx) {
    bonus += 3;
    notes.push("+3 Smooth transition: Live Demo reinforces Our Solution.");
  }

  if (demoIdx !== -1) {
    bonus += 2;
    notes.push("+2 Live Demo included: Judges love seeing working software.");
  }

  if (validSlides.length >= 5) {
    if (last === "slide-ask") {
      bonus += 5;
      notes.push("+5 Memorable finish: Closing on The Ask leaves a clear call to action.");
    } else if (last === "slide-problem") {
      bonus -= 4;
      notes.push("-4 Weak ending: Ending on The Problem leaves the pitch unresolved.");
    } else if (last === "slide-team" || last === "slide-traction") {
      bonus += 2;
      notes.push("+2 Solid closer: Ending on credibility builds confidence.");
    }
  }

  let ratingLabel = "SOLID STRUCTURE";
  if (bonus >= 12) ratingLabel = "COMPELLING STORY";
  else if (bonus >= 6) ratingLabel = "GOOD NARRATIVE";
  else if (bonus < 0) ratingLabel = "CONFUSING FLOW";
  else if (validSlides.length < 5) ratingLabel = "INCOMPLETE";

  return { bonus, ratingLabel, notes };
}

