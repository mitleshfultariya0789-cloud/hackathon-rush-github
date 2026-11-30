import { describe, it, expect, beforeEach } from "vitest";
import {
  useGameStore,
  validatePhaseTransition,
  validatePersistedState,
  HOURS_BUDGET,
} from "@/store/gameStore";
import { problems, techs, features } from "@/data";

describe("gameStore phase guards & transitions", () => {
  beforeEach(() => {
    useGameStore.getState().resetGame(101);
  });

  it("initializes in lobby phase at round 1", () => {
    const state = useGameStore.getState();
    expect(state.phase).toBe("lobby");
    expect(state.round).toBe(1);
    expect(state.rerollsLeft).toBe(2);
    expect(state.hoursLeft).toBe(HOURS_BUDGET);
  });

  it("blocks advancing from lobby without valid leader and >=3 crew members", () => {
    let check = validatePhaseTransition(useGameStore.getState());
    expect(check.canAdvance).toBe(false);

    useGameStore.getState().setLeader("Captain", "🧑‍🚀");
    // Still only 2 default crew members
    check = validatePhaseTransition(useGameStore.getState());
    expect(check.canAdvance).toBe(false);

    // Duplicate name rejected
    const dup = useGameStore.getState().addMember({
      name: "Alex",
      avatar: "🤖",
      role: "designer",
      personality: "visionary",
    });
    expect(dup.ok).toBe(false);

    // Add 3rd valid member
    const added = useGameStore.getState().addMember({
      name: "Sam",
      avatar: "👩‍🎨",
      role: "designer",
      personality: "visionary",
    });
    expect(added.ok).toBe(true);

    check = validatePhaseTransition(useGameStore.getState());
    expect(check.canAdvance).toBe(true);
  });

  it("guards actions against wrong phases", () => {
    // Trying to select tech in lobby should do nothing
    useGameStore.getState().selectTech(techs[0]);
    expect(useGameStore.getState().stack.length).toBe(0);

    // Trying to toggle feature in lobby should do nothing
    useGameStore.getState().toggleFeature(features[0]);
    expect(useGameStore.getState().features.length).toBe(0);

    // Trying to draw problem in lobby should do nothing
    useGameStore.getState().drawProblem(problems[0]);
    expect(useGameStore.getState().problem).toBeNull();
  });

  it("enforces rerolls limit in problem phase", () => {
    useGameStore.getState().setLeader("Captain", "🧑‍💻");
    useGameStore.getState().addMember({
      name: "Sam",
      avatar: "👩‍🎨",
      role: "designer",
      personality: "visionary",
    });
    useGameStore.getState().advancePhase();
    expect(useGameStore.getState().phase).toBe("problem");

    // Draw initial problem (not a reroll)
    useGameStore.getState().drawProblem(problems[0], false);
    expect(useGameStore.getState().rerollsLeft).toBe(2);

    // Reroll 1
    useGameStore.getState().drawProblem(problems[1], true);
    expect(useGameStore.getState().rerollsLeft).toBe(1);

    // Reroll 2
    useGameStore.getState().drawProblem(problems[2], true);
    expect(useGameStore.getState().rerollsLeft).toBe(0);

    // Reroll 3 should be blocked
    useGameStore.getState().drawProblem(problems[3], true);
    expect(useGameStore.getState().problem?.id).toBe(problems[2].id);
  });

  it("enforces hours budget in features phase", () => {
    useGameStore.getState().setLeader("Captain", "🧑‍💻");
    useGameStore.getState().addMember({
      name: "Sam",
      avatar: "👩‍🎨",
      role: "designer",
      personality: "visionary",
    });
    useGameStore.getState().advancePhase(); // -> problem
    useGameStore.getState().drawProblem(problems[0]);
    useGameStore.getState().acceptProblem(); // -> stack

    // Select 1 per required category
    const fe = techs.find((t) => t.category === "frontend")!;
    const be = techs.find((t) => t.category === "backend")!;
    const db = techs.find((t) => t.category === "database")!;
    const infra = techs.find((t) => t.category === "infra")!;
    useGameStore.getState().selectTech(fe);
    useGameStore.getState().selectTech(be);
    useGameStore.getState().selectTech(db);
    useGameStore.getState().selectTech(infra);
    useGameStore.getState().advancePhase(); // -> features

    expect(useGameStore.getState().phase).toBe("features");
    // Toggle features until budget exhausted
    for (const f of features) {
      useGameStore.getState().toggleFeature(f);
    }
    expect(useGameStore.getState().hoursLeft).toBeGreaterThanOrEqual(0);
    const totalUsed = useGameStore
      .getState()
      .features.reduce((s, f) => s + f.hours, 0);
    expect(totalUsed).toBeLessThanOrEqual(HOURS_BUDGET);
  });

  it("completes a full 11-round hackathon run without repeating events", () => {
    const store = useGameStore.getState;
    store().setLeader("Ada", "👩‍💻");
    store().addMember({
      name: "Sam",
      avatar: "👩‍🎨",
      role: "designer",
      personality: "visionary",
    });
    store().advancePhase(); // R2: problem
    store().drawProblem(problems[0]);
    store().acceptProblem(); // R3: stack

    const fe = techs.find((t) => t.category === "frontend")!;
    const be = techs.find((t) => t.category === "backend")!;
    const db = techs.find((t) => t.category === "database")!;
    const infra = techs.find((t) => t.category === "infra")!;
    store().selectTech(fe);
    store().selectTech(be);
    store().selectTech(db);
    store().selectTech(infra);
    store().advancePhase(); // R4: features

    store().toggleFeature(features[0]);
    store().toggleFeature(features[1]);
    store().toggleFeature(features[2]);
    store().advancePhase(); // R5: building sprint 1

    const seenEventIds = new Set<string>();
    for (let r = 5; r <= 8; r++) {
      expect(store().phase).toBe("building");
      expect(store().round).toBe(r);
      const evt = store().currentEvent;
      if (evt) {
        expect(seenEventIds.has(evt.id)).toBe(false);
        seenEventIds.add(evt.id);
        store().resolveEvent(0);
      }
      store().advancePhase();
    }

    // R9: pitch
    expect(store().phase).toBe("pitch");
    expect(store().round).toBe(9);
    store().setPitchOrder([
      "slide-problem",
      "slide-solution",
      "slide-demo",
      "slide-market",
      "slide-ask",
    ]);
    store().submitPitch();

    // R10: judging
    expect(store().phase).toBe("judging");
    expect(store().round).toBe(10);
    store().setJudgeResults([
      {
        judgeName: "Dr. Chen",
        judgeType: "technical",
        score: 8,
        comment: "Solid",
        highlights: [],
        concerns: [],
      },
      {
        judgeName: "Sarah Kim",
        judgeType: "business",
        score: 8,
        comment: "Viable",
        highlights: [],
        concerns: [],
      },
      {
        judgeName: "Marcus Rivera",
        judgeType: "design",
        score: 8,
        comment: "Clean",
        highlights: [],
        concerns: [],
      },
    ]);
    store().answerQA(0, "Q1", "A1", { feasibility: 4 });
    store().answerQA(1, "Q2", "A2", { b2b: 4 });
    store().answerQA(2, "Q3", "A3", { pitch: 4 });
    store().advancePhase();

    // R11: results
    expect(store().phase).toBe("results");
    expect(store().round).toBe(11);
    expect(store().completedFeatureIds.length).toBe(3);
  });

  it("caps chat at 120 messages when appending 100+ messages and handles max crew (6)", () => {
    const store = useGameStore.getState;
    store().setLeader("MaxCap", "🤖");
    // Currently 2 crew members; add 4 more to reach 6
    const names = ["M3", "M4", "M5", "M6"];
    for (const n of names) {
      expect(
        store().addMember({
          name: n,
          avatar: "🧑‍💻",
          role: "devops",
          personality: "cautious",
        }).ok
      ).toBe(true);
    }
    // 7th must be rejected
    expect(
      store().addMember({
        name: "M7",
        avatar: "🧑‍💻",
        role: "data",
        personality: "hustler",
      }).ok
    ).toBe(false);

    store().advancePhase(); // problem
    store().drawProblem(problems[0]);
    store().acceptProblem(); // stack

    // Pick risky techs
    const riskyFe = techs.find((t) => t.category === "frontend" && t.risk >= 20) ?? techs[0];
    const riskyBe = techs.find((t) => t.category === "backend" && t.risk >= 20) ?? techs[7];
    const db = techs.find((t) => t.category === "database")!;
    const infra = techs.find((t) => t.category === "infra")!;
    store().selectTech(riskyFe);
    store().selectTech(riskyBe);
    store().selectTech(db);
    store().selectTech(infra);
    expect(Number.isNaN(store().meters.feasibility)).toBe(false);

    store().advancePhase(); // features
    store().toggleFeature(features[0]);
    store().advancePhase(); // building

    // Append 110 chat messages
    const burst = Array.from({ length: 110 }, (_, idx) => ({
      id: `burst-${idx}`,
      sender: "Alex",
      senderRole: "frontend" as const,
      text: `Stress message ${idx}`,
      timestamp: Date.now() + idx,
    }));
    store().appendChat(burst, null);
    expect(store().chat.length).toBeLessThanOrEqual(120);
  });

  it("tests all actions in right & wrong phases, organizer tips, suggestions, polls, reviewPhase, and resetGame", () => {
    const store = useGameStore.getState;

    // Wrong-phase rejections in lobby
    store().acceptProblem();
    store().removeTech("tech-01");
    store().setOrganizerTip({ advice: "x", isTrap: false, effects: { b2b: 5 } });
    store().respondOrganizerTip(true);
    store().resolveEvent(0);
    store().appendChat([], null);
    store().markChatRound(5);
    store().applySuggestion();
    store().ignoreSuggestion();
    store().castPoll({ question: "Q", votes: [], consensus: "approve" });
    store().setPitchOrder(["slide-problem"]);
    store().submitPitch();
    store().setJudgeResults([]);
    store().answerQA(0, "Q", "A", { pitch: 5 });
    expect(store().phase).toBe("lobby");

    // Lobby actions: assignRole, removeMember
    store().setLeader("Tester", "🧑‍💻");
    store().addMember({ name: "Sam", avatar: "👩‍🎨", role: "designer", personality: "visionary" });
    const samId = store().crew.find((c) => c.name === "Sam")!.id;
    store().assignRole(samId, "pm");
    expect(store().crew.find((c) => c.id === samId)?.role).toBe("pm");
    store().removeMember(samId);
    expect(store().crew.length).toBe(2);
    store().addMember({ name: "Sam2", avatar: "👩‍🎨", role: "designer", personality: "visionary" });
    store().advancePhase(); // -> problem

    // Wrong-phase lobby edit
    store().setLeader("Hacked", "🤖");
    expect(store().leader.name).toBe("Tester");

    store().drawProblem(problems[0]);
    store().acceptProblem(); // -> stack

    // Stack: removeTech & organizer tip (both genuine & trap & ignore)
    const fe = techs.find((t) => t.category === "frontend")!;
    const be = techs.find((t) => t.category === "backend")!;
    const db = techs.find((t) => t.category === "database")!;
    const infra = techs.find((t) => t.category === "infra")!;
    store().selectTech(fe);
    store().removeTech(fe.id);
    expect(store().techEvaluated).toBe(false);
    store().selectTech(fe);
    store().selectTech(be);
    store().selectTech(db);
    store().selectTech(infra);

    // Organizer trap deferment
    store().setOrganizerTip({
      advice: "Rebuild in Rust",
      isTrap: true,
      effects: { execution: -8 },
    });
    store().respondOrganizerTip(true);
    expect(store().trapPenalty.execution).toBe(-8);

    // Review completed phase & block future phase review
    store().setReviewPhase("problem");
    expect(store().reviewPhase).toBe("problem");
    store().setReviewPhase("judging"); // future phase ignored
    expect(store().reviewPhase).toBe("problem");
    store().setReviewPhase(null);

    store().advancePhase(); // -> features
    store().toggleFeature(features[0]);
    store().toggleFeature(features[0]); // toggle off
    expect(store().features.length).toBe(0);
    store().toggleFeature(features[1]);
    store().advancePhase(); // -> building

    // Resolve event, test suggestions (apply + ignore) & polls (approve + reject + split)
    if (store().currentEvent) store().resolveEvent(0);
    store().appendChat([], {
      id: "s1",
      from: "Alex",
      fromRole: "frontend",
      observation: "Obs",
      concern: "Con",
      recommendation: "Rec",
      expectedOutcome: "Out",
      tradeoffs: "Tr",
      effects: { execution: 5 },
    });
    store().applySuggestion();
    expect(store().pendingSuggestion).toBeNull();

    store().appendChat([], {
      id: "s2",
      from: "Sam2",
      fromRole: "designer",
      observation: "Obs",
      concern: "Con",
      recommendation: "Rec",
      expectedOutcome: "Out",
      tradeoffs: "Tr",
      effects: { pitch: 5 },
    });
    store().ignoreSuggestion();
    expect(store().pendingSuggestion).toBeNull();

    store().castPoll({ question: "P1", votes: [], consensus: "approve" });
    expect(store().pollBanner).toContain("APPROVED");
    store().castPoll({ question: "P2", votes: [], consensus: "reject" });
    expect(store().pollBanner).toContain("REJECTED");
    store().castPoll({ question: "P3", votes: [], consensus: "split" });
    expect(store().pollBanner).toContain("SPLIT");

    // resetGame clears everything cleanly
    store().resetGame(987654);
    expect(store().phase).toBe("lobby");
    expect(store().round).toBe(1);
    expect(store().seed).toBe(987654);
    expect(store().stack.length).toBe(0);
    expect(store().features.length).toBe(0);
    expect(store().eventLog.length).toBe(0);
    expect(store().problem).toBeNull();
  });

  it("resets corrupted persisted localStorage state safely and sanitizes user names", () => {
    const store = useGameStore.getState();
    const corrupted = {
      phase: "invalid-hacked-phase",
      round: 999,
      meters: { execution: 9999, feasibility: -50, b2b: "NaN", pitch: 10 },
    };
    const recovered = validatePersistedState(corrupted, store);
    expect(recovered.phase).toBe("lobby");
    expect(recovered.round).toBe(1);

    useGameStore.getState().setLeader("<script>Ada\u0000\u202E", "🧑‍💻");
    expect(useGameStore.getState().leader.name).toBe("scriptAda");
  });
});
