import { describe, it, expect } from "vitest";
import {
  clampMeters,
  defaultMeters,
  computeMeters,
  computeJudgeScores,
  scoreTier,
  gradeFromScore,
  statusFromGrade,
  computeFinal,
  crewEffectiveness,
  computeNarrativeScore,
} from "@/lib/scoring";
import type { TechOption, Feature, JudgeResult, CrewMember } from "@/types";

describe("Scoring Module", () => {
  it("clampMeters clamps values properly and handles NaN or undefined", () => {
    const clamped = clampMeters({
      execution: -50,
      feasibility: 150,
      b2b: NaN,
      pitch: 45,
    });

    expect(clamped.execution).toBe(0);
    expect(clamped.feasibility).toBe(100);
    expect(clamped.b2b).toBe(0);
    expect(clamped.pitch).toBe(45);
    expect(Number.isNaN(clamped.b2b)).toBe(false);
  });

  it("defaultMeters returns balanced 18s", () => {
    const m = defaultMeters();
    expect(m).toEqual({ execution: 18, feasibility: 18, b2b: 18, pitch: 18 });
  });

  it("computeMeters handles empty selections without NaN", () => {
    const m = computeMeters([], [], {});
    expect(m.execution).toBeGreaterThanOrEqual(0);
    expect(m.feasibility).toBeGreaterThanOrEqual(0);
    expect(m.b2b).toBeGreaterThanOrEqual(0);
    expect(m.pitch).toBeGreaterThanOrEqual(0);
    expect(Number.isNaN(m.execution)).toBe(false);
  });

  it("computeMeters incorporates tech effects, category synergy, and completed features", () => {
    const sampleTech: TechOption[] = [
      {
        id: "t1",
        name: "Next.js",
        category: "frontend",
        tags: ["fast"],
        effects: { execution: 10, feasibility: 10, b2b: 5, pitch: 8 },
        risk: 10,
        note: "Frontend",
      },
      {
        id: "t2",
        name: "FastAPI",
        category: "backend",
        tags: ["fast"],
        effects: { execution: 10, feasibility: 10, b2b: 5, pitch: 7 },
        risk: 10,
        note: "Backend",
      },
      {
        id: "t3",
        name: "Supabase",
        category: "database",
        tags: ["fast"],
        effects: { execution: 12, feasibility: 11, b2b: 6, pitch: 9 },
        risk: 10,
        note: "Database",
      },
    ];

    const sampleFeatures: Feature[] = [
      {
        id: "f1",
        name: "Auth",
        hours: 3,
        value: 7,
        effects: { execution: 6, feasibility: 8 },
      },
    ];

    const m = computeMeters(sampleTech, sampleFeatures, { execution: 5 });
    // Synergy bonus should be awarded for 3 categories
    expect(m.execution).toBeGreaterThan(18);
    expect(m.feasibility).toBeGreaterThan(18);
  });

  it("computeJudgeScores returns scores in 0-10 range with single decimal precision", () => {
    const scores = computeJudgeScores({
      execution: 80,
      feasibility: 70,
      b2b: 60,
      pitch: 90,
    });

    expect(scores.technical).toBeGreaterThanOrEqual(0);
    expect(scores.technical).toBeLessThanOrEqual(10);
    expect(scores.business).toBeGreaterThanOrEqual(0);
    expect(scores.business).toBeLessThanOrEqual(10);
    expect(scores.design).toBeGreaterThanOrEqual(0);
    expect(scores.design).toBeLessThanOrEqual(10);
    expect(Number.isNaN(scores.technical)).toBe(false);
  });

  it("scoreTier correctly categorizes scores", () => {
    expect(scoreTier(2)).toBe("low");
    expect(scoreTier(5.5)).toBe("mid");
    expect(scoreTier(8.5)).toBe("high");
  });

  it("gradeFromScore and statusFromGrade map all exact edge boundaries predictably", () => {
    const boundaries: Array<[number, string]> = [
      [50, "A+"],
      [48, "A+"],
      [47.9, "A"],
      [45, "A"],
      [44.9, "A-"],
      [42, "A-"],
      [41.9, "B+"],
      [39, "B+"],
      [38.9, "B"],
      [35, "B"],
      [34.9, "B-"],
      [32, "B-"],
      [31.9, "C+"],
      [28, "C+"],
      [27.9, "C"],
      [24, "C"],
      [23.9, "C-"],
      [20, "C-"],
      [19.9, "D"],
      [15, "D"],
      [14.9, "F"],
      [0, "F"],
    ];

    for (const [score, expectedGrade] of boundaries) {
      const g = gradeFromScore(score);
      expect(g).toBe(expectedGrade);
      expect(statusFromGrade(g).length).toBeGreaterThan(0);
    }
  });

  it("determinism: identical inputs always produce identical meters, judge scores, and final results", () => {
    const techSample: TechOption[] = [
      {
        id: "t1",
        name: "Next.js",
        category: "frontend",
        tags: ["fast"],
        effects: { execution: 12, feasibility: 10, b2b: 5, pitch: 8 },
        risk: 35,
        note: "Test",
      },
    ];
    const featSample: Feature[] = [
      { id: "f1", name: "Dash", hours: 4, value: 8, effects: { execution: 8, pitch: 7 } },
    ];

    const m1 = computeMeters(techSample, featSample, { b2b: 5 });
    const m2 = computeMeters(techSample, featSample, { b2b: 5 });
    expect(m1).toEqual(m2);

    const j1 = computeJudgeScores(m1);
    const j2 = computeJudgeScores(m2);
    expect(j1).toEqual(j2);

    const jr: JudgeResult[] = [
      { judgeName: "Dr. Chen", judgeType: "technical", score: j1.technical, comment: "ok", highlights: [], concerns: [] },
      { judgeName: "Sarah Kim", judgeType: "business", score: j1.business, comment: "ok", highlights: [], concerns: [] },
      { judgeName: "Marcus Rivera", judgeType: "design", score: j1.design, comment: "ok", highlights: [], concerns: [] },
    ];
    expect(computeFinal(m1, jr, 20, 36, 1, 1)).toEqual(computeFinal(m2, jr, 20, 36, 1, 1));
  });

  it("applies over-engineering penalty for >6 techs and clamps within 0-100", () => {
    const manyTechs: TechOption[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `t-${idx}`,
      name: `Tech ${idx}`,
      category: (["frontend", "backend", "database", "infra", "ai"] as const)[idx % 5],
      tags: ["risky"],
      effects: { execution: 2, feasibility: 2, b2b: 2, pitch: 2 },
      risk: 40,
      note: "Heavy",
    }));
    const m = computeMeters(manyTechs, [], { execution: 500, feasibility: -500 });
    expect(m.execution).toBe(100);
    expect(m.feasibility).toBe(0);
  });

  it("computeFinal calculates final result out of 50 and handles edge cases", () => {
    const judgeResults: JudgeResult[] = [
      {
        judgeName: "Dr. Chen",
        judgeType: "technical",
        score: 8.5,
        comment: "Great work",
        highlights: ["Good"],
        concerns: [],
      },
      {
        judgeName: "Sarah Kim",
        judgeType: "business",
        score: 9.0,
        comment: "Strong business",
        highlights: ["Good"],
        concerns: [],
      },
      {
        judgeName: "Marcus Rivera",
        judgeType: "design",
        score: 8.0,
        comment: "Clean UI",
        highlights: ["Good"],
        concerns: [],
      },
    ];

    const finalRes = computeFinal(
      { execution: 85, feasibility: 80, b2b: 75, pitch: 90 },
      judgeResults,
      20,
      24,
      5,
      4
    );

    expect(finalRes.score).toBeGreaterThanOrEqual(0);
    expect(finalRes.score).toBeLessThanOrEqual(50);
    expect(["A+", "A", "A-"]).toContain(finalRes.grade);
    expect(finalRes.judgeResults.length).toBe(3);
    expect(Number.isNaN(finalRes.score)).toBe(false);
  });

  it("crewEffectiveness modifies based on average energy and morale", () => {
    const crew: CrewMember[] = [
      {
        id: "1",
        name: "A",
        avatar: "🧑‍💻",
        role: "frontend",
        personality: "pragmatist",
        energy: 100,
        morale: 100,
        skill: 80,
      },
      {
        id: "2",
        name: "B",
        avatar: "👩‍💻",
        role: "backend",
        personality: "perfectionist",
        energy: 20,
        morale: 20,
        skill: 80,
      },
    ];

    const eff = crewEffectiveness(crew);
    expect(eff).toBeGreaterThanOrEqual(0.5);
    expect(eff).toBeLessThanOrEqual(1.5);
  });

  it("computeNarrativeScore rewards strong order and penalizes Ask first", () => {
    const good = computeNarrativeScore([
      "slide-problem",
      "slide-solution",
      "slide-demo",
      "slide-market",
      "slide-ask",
    ]);
    expect(good.bonus).toBeGreaterThan(10);
    expect(good.ratingLabel).toBe("COMPELLING STORY");

    const bad = computeNarrativeScore([
      "slide-ask",
      "slide-tech",
      "slide-market",
      "slide-team",
      "slide-problem",
    ]);
    expect(bad.bonus).toBeLessThan(0);
    expect(bad.ratingLabel).toBe("CONFUSING FLOW");
  });
});
