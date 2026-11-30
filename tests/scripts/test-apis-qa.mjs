import { spawn, execSync } from "child_process";
import http from "http";
import assert from "assert";

function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(url, () => resolve(true));
      req.on("error", () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error("Server start timeout"));
        } else {
          setTimeout(check, 300);
        }
      });
      req.end();
    };
    check();
  });
}

async function runSuite(port, envOverrides, runRateLimit) {
  console.log(`\n--- Starting server on port ${port} (USE_LLM=${envOverrides.USE_LLM}) ---`);
  const server = spawn("cmd.exe", ["/c", `npx next start -p ${port}`], {
    stdio: "pipe",
    env: { ...process.env, ...envOverrides },
    detached: false,
  });

  try {
    await waitForServer(`http://127.0.0.1:${port}`);
    const base = `http://127.0.0.1:${port}`;

    const validChat = {
      stateSummary: {
        phase: "building",
        meters: { execution: 50, feasibility: 50, b2b: 50, pitch: 50 },
        hoursRemaining: 12,
        crewEnergy: { "crew-01": 80 },
        crewMorale: { "crew-01": 80 },
        selectedTechIds: ["tech-01"],
        selectedFeatureIds: ["feat-01"],
      },
      trigger: "qa",
    };

    const validPoll = {
      stateSummary: validChat.stateSummary,
      question: "Ship now?",
      options: ["Yes", "No"],
    };

    const validOrg = {
      phase: "stack",
      meters: { execution: 40, feasibility: 40, b2b: 40, pitch: 40 },
      selectedTechIds: ["tech-01"],
      selectedFeatureIds: [],
    };

    const validJudge = {
      teamName: "QA Team",
      problem: {
        id: "prob-01",
        domain: "Fintech",
        title: "FairSplit for Freelancers",
        description: "Desc",
        difficulty: 2,
        suggestedTech: ["react"],
        stretchObjective: "More",
      },
      selectedTech: [
        {
          id: "tech-01",
          name: "Next.js",
          category: "frontend",
          tags: ["fast"],
          effects: { execution: 12, feasibility: 10, b2b: 5, pitch: 8 },
          risk: 10,
          note: "Next",
        },
      ],
      selectedFeatures: [
        { id: "feat-01", name: "Auth", hours: 3, value: 7, effects: { execution: 6 } },
      ],
      meters: { execution: 70, feasibility: 70, b2b: 70, pitch: 70 },
      slideOrder: ["slide-problem", "slide-solution", "slide-demo", "slide-market", "slide-ask"],
      completedFeatureIds: ["feat-01"],
      hoursUsed: 20,
      crewAvgEnergy: 75,
      crewAvgMorale: 80,
    };

    const validScore = {
      problemId: "prob-01",
      selectedTechIds: ["tech-01", "tech-08", "tech-16", "tech-23"],
      completedFeatureIds: ["feat-01", "feat-02", "feat-03"],
      eventChoices: [{ eventId: "evt-01", choiceIndex: 0 }],
      qaChoices: [
        { qIndex: 0, answerIndex: 0 },
        { qIndex: 1, answerIndex: 0 },
        { qIndex: 2, answerIndex: 0 },
      ],
      slideOrder: ["slide-problem", "slide-solution", "slide-demo", "slide-market", "slide-ask"],
      pollApprovedCount: 1,
      suggestionAppliedDeltas: [{ b2b: 8 }],
      organizerTrapApplied: false,
      hoursUsed: 10,
      totalHours: 36,
    };

    const postRoutes = [
      { path: "/api/crew/chat", valid: validChat },
      { path: "/api/crew/poll", valid: validPoll },
      { path: "/api/organizer/recommend", valid: validOrg },
      { path: "/api/judge", valid: validJudge },
      { path: "/api/score", valid: validScore },
    ];

    const hugePayload = JSON.stringify({ pad: "x".repeat(15_000) });

    for (const r of postRoutes) {
      const okRes = await fetch(`${base}${r.path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.1.0.1" },
        body: JSON.stringify(r.valid),
      });
      assert.strictEqual(okRes.status, 200, `${r.path} valid expected 200, got ${okRes.status}`);
      const okJson = await okRes.json();
      assert.ok(okJson && typeof okJson === "object");

      const missRes = await fetch(`${base}${r.path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.1.0.2" },
        body: JSON.stringify({}),
      });
      assert.strictEqual(missRes.status, 400);

      const typeRes = await fetch(`${base}${r.path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.1.0.3" },
        body: JSON.stringify({ phase: 12345, meters: "bad", stateSummary: 42 }),
      });
      assert.strictEqual(typeRes.status, 400);

      const hugeRes = await fetch(`${base}${r.path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.1.0.4" },
        body: hugePayload,
      });
      assert.strictEqual(hugeRes.status, 400);

      const emptyRes = await fetch(`${base}${r.path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.1.0.5" },
        body: "",
      });
      assert.strictEqual(emptyRes.status, 400);

      const badJsonRes = await fetch(`${base}${r.path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.1.0.6" },
        body: "{not-valid-json",
      });
      assert.strictEqual(badJsonRes.status, 400);

      console.log(`PASS: ${r.path} (200 valid, 400 missing/types/huge/empty/bad-json)`);
    }

    const drawOk = await fetch(`${base}/api/problem/draw?seed=qa&exclude=prob-01`, {
      headers: { "x-forwarded-for": "10.2.0.1" },
    });
    assert.strictEqual(drawOk.status, 200);

    const hugeQuery = "a".repeat(250);
    const drawBad = await fetch(`${base}/api/problem/draw?seed=${hugeQuery}`, {
      headers: { "x-forwarded-for": "10.2.0.2" },
    });
    assert.strictEqual(drawBad.status, 400);
    console.log("PASS: /api/problem/draw (200 valid, 400 oversized query)");

    if (runRateLimit) {
      let okCount = 0;
      let limitCount = 0;
      for (let i = 0; i < 120; i++) {
        const res = await fetch(`${base}/api/problem/draw?seed=${i}`, {
          headers: { "x-forwarded-for": "10.9.9.9" },
        });
        if (res.status === 200) okCount++;
        else if (res.status === 429) {
          assert.ok(res.headers.get("retry-after"), "429 must include Retry-After header");
          limitCount++;
        } else {
          throw new Error(`Unexpected status: ${res.status}`);
        }
      }
      assert.strictEqual(okCount, 100);
      assert.strictEqual(limitCount, 20);
      console.log(`PASS: Rate limit burst (120 reqs -> ${okCount} x 200, ${limitCount} x 429 + Retry-After)`);
    }
  } finally {
    try {
      execSync(`taskkill /F /T /PID ${server.pid}`, { stdio: "ignore" });
    } catch {
      // ignore
    }
  }
}

async function main() {
  await runSuite(3102, { USE_LLM: "false", OPENAI_API_KEY: "" }, true);
  await runSuite(3103, { USE_LLM: "true", OPENAI_API_KEY: "bad-test-key" }, false);
  console.log("\n=== ALL API QA TESTS PASSED ===");
  process.exit(0);
}

main().catch((err) => {
  console.error("API QA suite failed:", err);
  process.exit(1);
});
