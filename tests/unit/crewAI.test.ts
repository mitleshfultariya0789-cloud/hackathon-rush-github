import { describe, it, expect } from "vitest";
import {
  generateChatMessages,
  generateSuggestion,
  generatePollVotes,
  computeConsensus,
  generateOrganizerRecommendation,
  type CrewAIState,
} from "@/lib/crewAI";
import { DEFAULT_CREW } from "@/lib/crew";
import { SeededRNG, seedFromString } from "@/lib/rng";
import type { CrewMember, Personality, Role } from "@/types";

const ALL_ROLES: Role[] = ["frontend", "backend", "designer", "pm", "devops", "data"];
const ALL_PERSONALITIES: Personality[] = [
  "perfectionist",
  "risk-taker",
  "pragmatist",
  "visionary",
  "cautious",
  "hustler",
];

describe("RNG & Crew AI Engine", () => {
  it("SeededRNG produces identical sequences for the same seed", () => {
    const rng1 = new SeededRNG(12345);
    const rng2 = new SeededRNG(12345);

    const seq1 = [rng1.random(), rng1.int(1, 100), rng1.random()];
    const seq2 = [rng2.random(), rng2.int(1, 100), rng2.random()];

    expect(seq1).toEqual(seq2);
  });

  it("seedFromString generates a positive number consistently", () => {
    const s1 = seedFromString("hackathon-2026");
    const s2 = seedFromString("hackathon-2026");
    expect(s1).toBe(s2);
    expect(s1).toBeGreaterThanOrEqual(0);
  });

  const sampleState: CrewAIState = {
    phase: "building",
    meters: { execution: 30, feasibility: 35, b2b: 25, pitch: 40 },
    hoursRemaining: 3,
    crewEnergy: { "crew-01": 80, "crew-02": 70 },
    crewMorale: { "crew-01": 85, "crew-02": 90 },
    selectedTechIds: ["t1", "t2", "t3", "t4", "t5", "t6"],
    selectedFeatureIds: ["feat-01", "feat-02"],
  };

  it("every role and personality produces valid chat messages across phases", () => {
    const customCrew: CrewMember[] = ALL_ROLES.map((role, idx) => ({
      id: `c-${idx}`,
      name: `Member-${role}`,
      avatar: "🧑‍💻",
      role,
      personality: ALL_PERSONALITIES[idx],
      energy: idx % 2 === 0 ? 20 : 85,
      morale: idx % 2 === 0 ? 25 : 90,
      skill: 75,
    }));

    for (const phase of ["stack", "features", "building", "pitch", "lobby"]) {
      const msgs = generateChatMessages(
        customCrew,
        { ...sampleState, phase },
        "phase_change",
        42 + phase.length
      );
      expect(msgs.length).toBeGreaterThan(1);
      for (const m of msgs) {
        expect(m.text.trim().length).toBeGreaterThan(0);
        expect(m.sender.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("generateSuggestion covers every weakest meter (execution, feasibility, b2b, pitch)", () => {
    const cases: Array<[keyof CrewAIState["meters"], CrewAIState["meters"]]> = [
      ["execution", { execution: 10, feasibility: 60, b2b: 60, pitch: 60 }],
      ["feasibility", { execution: 60, feasibility: 10, b2b: 60, pitch: 60 }],
      ["b2b", { execution: 60, feasibility: 60, b2b: 10, pitch: 60 }],
      ["pitch", { execution: 60, feasibility: 60, b2b: 60, pitch: 10 }],
    ];

    for (const [weakest, meters] of cases) {
      const sug = generateSuggestion(DEFAULT_CREW, { ...sampleState, meters }, 77);
      expect(sug).not.toBeNull();
      expect(sug?.effects[weakest]).toBeGreaterThan(0);
      expect(sug?.observation.length).toBeGreaterThan(0);
      expect(sug?.recommendation.length).toBeGreaterThan(0);
    }

    expect(generateSuggestion([], sampleState, 1)).toBeNull();
  });

  it("generatePollVotes works for every personality under high and low energy/morale", () => {
    const allPersonalitiesCrew: CrewMember[] = ALL_PERSONALITIES.map((p, idx) => ({
      id: `p-${idx}`,
      name: `Pers-${p}`,
      avatar: "👩‍💻",
      role: ALL_ROLES[idx],
      personality: p,
      energy: 80,
      morale: 80,
      skill: 75,
    }));

    const votesHigh = generatePollVotes(
      allPersonalitiesCrew,
      sampleState,
      "Pivot?",
      ["Yes", "No"],
      10
    );
    expect(votesHigh.length).toBe(6);

    const tiredCrew = allPersonalitiesCrew.map((m) => ({
      ...m,
      energy: 15,
      morale: 20,
    }));
    const votesTired = generatePollVotes(
      tiredCrew,
      { ...sampleState, hoursRemaining: 10, meters: { execution: 70, feasibility: 70, b2b: 70, pitch: 70 }, selectedTechIds: ["t1"] },
      "Ship?",
      ["Yes", "No"],
      11
    );
    expect(votesTired.every((v) => v.vote === "abstain")).toBe(true);
  });

  it("computeConsensus correctly resolves approve, reject, split, and empty", () => {
    expect(computeConsensus([])).toBe("split");
    expect(
      computeConsensus([
        { crewId: "1", crewName: "A", vote: "approve", reason: "y" },
        { crewId: "2", crewName: "B", vote: "approve", reason: "y" },
        { crewId: "3", crewName: "C", vote: "reject", reason: "n" },
      ])
    ).toBe("approve");
    expect(
      computeConsensus([
        { crewId: "1", crewName: "A", vote: "reject", reason: "n" },
        { crewId: "2", crewName: "B", vote: "reject", reason: "n" },
        { crewId: "3", crewName: "C", vote: "approve", reason: "y" },
      ])
    ).toBe("reject");
    expect(
      computeConsensus([
        { crewId: "1", crewName: "A", vote: "approve", reason: "y" },
        { crewId: "2", crewName: "B", vote: "reject", reason: "n" },
      ])
    ).toBe("split");
  });

  it("generateOrganizerRecommendation produces both genuine tips and traps", () => {
    let sawTrap = false;
    let sawGenuine = false;
    for (let s = 1; s <= 40; s++) {
      const rec = generateOrganizerRecommendation(
        "stack",
        sampleState.meters,
        sampleState.selectedTechIds,
        sampleState.selectedFeatureIds,
        s
      );
      expect(rec.advice.length).toBeGreaterThan(0);
      if (rec.isTrap) sawTrap = true;
      else sawGenuine = true;
    }
    expect(sawTrap).toBe(true);
    expect(sawGenuine).toBe(true);
  });
});
