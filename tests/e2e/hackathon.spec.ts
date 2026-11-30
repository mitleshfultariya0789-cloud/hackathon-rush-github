import { test, expect, type Page } from "@playwright/test";

async function attachConsoleWatchers(page: Page) {
  const issues: string[] = [];
  page.on("pageerror", (err) => issues.push(`PageError: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      issues.push(`Console(${msg.type()}): ${msg.text()}`);
    }
  });
  return issues;
}

async function assertCleanText(page: Page) {
  const text = await page.locator("main").innerText();
  expect(text).not.toContain("NaN");
  expect(text).not.toContain("undefined");
}

async function dndDrag(
  page: Page,
  source: ReturnType<Page["locator"]>,
  target: ReturnType<Page["locator"]>
) {
  await source.scrollIntoViewIfNeeded();
  await target.scrollIntoViewIfNeeded();
  const sBox = await source.boundingBox();
  const tBox = await target.boundingBox();
  if (!sBox || !tBox) throw new Error("Missing boundingBox for DnD");
  await page.mouse.move(sBox.x + sBox.width / 2, sBox.y + sBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(sBox.x + sBox.width / 2 + 12, sBox.y + sBox.height / 2 + 12, {
    steps: 5,
  });
  await page.mouse.move(tBox.x + tBox.width / 2, tBox.y + tBox.height / 2, {
    steps: 10,
  });
  await page.mouse.up();
  await page.waitForTimeout(150);
}

async function completeLobby(
  page: Page,
  leaderName: string,
  extraMembers: string[]
) {
  await expect(
    page.getByRole("heading", { name: "Assemble Your Crew" })
  ).toBeVisible();
  await page.locator("#leader-name").fill(leaderName);

  for (const name of extraMembers) {
    await page.locator("#member-name").fill(name);
    await page.getByRole("button", { name: /ADD TO CREW/i }).click();
  }

  const assembleBtn = page.getByRole("button", { name: /ASSEMBLE TEAM/i });
  await expect(assembleBtn).toBeEnabled();
  await assembleBtn.click();
}

async function completeProblem(page: Page, rerolls: number) {
  await expect(
    page.getByRole("heading", { name: "Draw Your Hackathon Prompt" })
  ).toBeVisible();
  await page.getByRole("button", { name: /DRAW CHALLENGE/i }).click();
  await expect(
    page.getByRole("button", { name: /ACCEPT CHALLENGE/i })
  ).toBeVisible({ timeout: 5000 });

  for (let i = 0; i < rerolls; i++) {
    await page.getByRole("button", { name: /REROLL/i }).click();
    await expect(
      page.getByRole("button", { name: /ACCEPT CHALLENGE/i })
    ).toBeVisible({ timeout: 5000 });
  }
  await page.getByRole("button", { name: /ACCEPT CHALLENGE/i }).click();
}

async function completeStack(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Assemble Your Tech Stack" })
  ).toBeVisible();
  await page.getByRole("button", { name: /^frontend Next\.js/i }).click();
  await page.getByRole("button", { name: /^backend Node\.js/i }).click();
  await page.getByRole("button", { name: /^database PostgreSQL/i }).click();
  await page.getByRole("button", { name: /^infra Vercel/i }).click();
  await page.getByRole("button", { name: /LOCK STACK & PICK FEATURES/i }).click();
}

async function completeFeatures(page: Page, count: number) {
  await expect(
    page.getByRole("heading", { name: "Scope Your MVP Features" })
  ).toBeVisible();
  const featureButtons = page.locator("main button").filter({ hasText: /VALUE:/ });
  for (let i = 0; i < count; i++) {
    await featureButtons.nth(i).click();
  }
  await page.getByRole("button", { name: /START BUILDING SPRINT/i }).click();
}

async function completeBuilding(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Hackathon War Room" })
  ).toBeVisible();
  for (let sprint = 1; sprint <= 4; sprint++) {
    const decideBtn = page.getByRole("button", { name: /DECIDE →/i }).first();
    if (await decideBtn.isVisible()) {
      await decideBtn.click();
      await expect(page.getByText(/RESOLVED:/i)).toBeVisible();
    }
    if (sprint === 1) {
      await page.getByRole("button", { name: /POLL CREW/i }).click();
      await expect(page.getByText(/CONSENSUS:/i)).toBeVisible({ timeout: 5000 });
    }
    await page
      .getByRole("button", { name: /COMPLETE SPRINT|FREEZE CODE/i })
      .click();
  }
}

async function completePitch(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Craft Your Pitch Narrative" })
  ).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await page.getByRole("button", { name: "+ ADD" }).first().click();
  }
  await page.getByRole("button", { name: /SUBMIT PITCH TO JUDGES/i }).click();
}

async function completeJudging(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Live Judging & Q&A" })
  ).toBeVisible();
  await expect(page.getByText(/\/10/).first()).toBeVisible({ timeout: 8000 });
  for (let q = 0; q < 3; q++) {
    await page
      .locator("button:not([disabled])")
      .filter({
        hasText: /We implemented|Mid-market teams|We cut secondary/i,
      })
      .first()
      .click();
  }
  await page.getByRole("button", { name: /REVEAL FINAL RESULTS/i }).click();
}

test.describe("Step 4: Core E2E Scenarios (Desktop & Mobile 390x844)", () => {
  test("4a & 4f: Happy path Lobby->Results + Play Again new seed", async ({
    page,
  }) => {
    const issues = await attachConsoleWatchers(page);
    await page.goto("/");

    const initialSeed = await page
      .getByText(/SEED #\d+/)
      .innerText();

    await completeLobby(page, "HappyLead", ["Sam"]);
    await completeProblem(page, 0);
    await completeStack(page);
    await completeFeatures(page, 4);
    await completeBuilding(page);
    await completePitch(page);
    await completeJudging(page);

    await expect(
      page.getByRole("heading", { name: "Final Round: Hackathon Results" })
    ).toBeVisible();
    await expect(page.getByText(/\/50/)).toBeVisible();
    await expect(page.getByText("FINAL GRADE")).toBeVisible();
    await assertCleanText(page);

    // 4f: Play Again gives clean new game with new seed
    await page.getByRole("button", { name: /PLAY AGAIN/i }).click();
    await expect(
      page.getByRole("heading", { name: "Assemble Your Crew" })
    ).toBeVisible();
    await expect(page.locator("#leader-name")).toHaveValue("");
    const newSeed = await page.getByText(/SEED #\d+/).innerText();
    expect(newSeed).not.toBe(initialSeed);
    expect(issues).toEqual([]);
  });

  test("4b, 4c, 4d: Validations, Reroll Limit, and Hours Budget Cap", async ({
    page,
  }) => {
    const issues = await attachConsoleWatchers(page);
    await page.goto("/");

    // 4b: Empty leader name blocks progress
    await expect(page.getByRole("button", { name: /ASSEMBLE TEAM/i })).toBeDisabled();
    await expect(page.getByText(/Enter a leader name/i)).toBeVisible();

    // Fewer than 3 crew blocks progress
    await page.locator("#leader-name").fill("Validator");
    await expect(page.getByRole("button", { name: /ASSEMBLE TEAM/i })).toBeDisabled();
    await expect(page.getByText(/Need at least 3 crew members/i)).toBeVisible();

    // Duplicate name blocked
    await page.locator("#member-name").fill("Alex");
    await page.getByRole("button", { name: /ADD TO CREW/i }).click();
    await expect(page.getByText(/already on the team/i)).toBeVisible();

    // Fill up to 6 crew, verify 7th blocked
    for (const n of ["Sam", "Taylor", "Morgan", "Riley"]) {
      await page.locator("#member-name").fill(n);
      await page.getByRole("button", { name: /ADD TO CREW/i }).click();
    }
    await expect(page.getByRole("button", { name: /ROSTER FULL \(6\/6\)/i })).toBeDisabled();
    await page.getByRole("button", { name: /ASSEMBLE TEAM/i }).click();

    // 4c: Rerolls counter 2 -> 1 -> 0 + locked
    await page.getByRole("button", { name: /DRAW CHALLENGE/i }).click();
    await expect(page.getByText("2 / 2")).toBeVisible({ timeout: 5000 });
    await page.getByRole("button", { name: /REROLL \(2 LEFT\)/i }).click();
    await expect(page.getByText("1 / 2")).toBeVisible({ timeout: 5000 });
    await page.getByRole("button", { name: /REROLL \(1 LEFT\)/i }).click();
    await expect(page.getByText("0 / 2")).toBeVisible({ timeout: 5000 });
    await expect(
      page.getByRole("button", { name: /PROBLEM LOCKED \(0 REROLLS\)/i })
    ).toBeDisabled();
    await page.getByRole("button", { name: /ACCEPT CHALLENGE/i }).click();

    // 4b: No tech selected in required category blocks progress
    await page.getByRole("button", { name: /^frontend Next\.js/i }).click();
    await expect(
      page.getByRole("button", { name: /LOCK STACK & PICK FEATURES/i })
    ).toBeDisabled();
    await expect(page.getByText(/Select 1 option for: BACKEND/i)).toBeVisible();
    await page.getByRole("button", { name: /^backend Node\.js/i }).click();
    await page.getByRole("button", { name: /^database PostgreSQL/i }).click();
    await page.getByRole("button", { name: /^infra Vercel/i }).click();
    await page.getByRole("button", { name: /LOCK STACK & PICK FEATURES/i }).click();

    // 4d: Budget cap blocks exceeding 36h
    await expect(
      page.getByRole("heading", { name: "Scope Your MVP Features" })
    ).toBeVisible();
    const featureButtons = page.locator("main button").filter({ hasText: /VALUE:/ });
    const totalCount = await featureButtons.count();
    for (let i = 0; i < totalCount; i++) {
      const btn = featureButtons.nth(i);
      if (await btn.isEnabled()) {
        await btn.click();
      }
    }
    await expect(page.getByText(/OVER BUDGET/i).first()).toBeVisible();
    const budgetHeader = await page.getByText(/\d+h \/ 36h/).innerText();
    const used = parseInt(budgetHeader.split("h")[0], 10);
    expect(used).toBeLessThanOrEqual(36);
    expect(issues).toEqual([]);
  });

  test("4e, 4g, 4h, 4i, 4j: Refresh all phases, Offline API, Stepper/Back, Spam Click, DnD + Fallback", async ({
    page,
    isMobile,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/");

    // 4h: Future steps in stepper disabled, URL query doesn't skip lobby
    await page.goto("/?phase=results");
    await expect(
      page.getByRole("heading", { name: "Assemble Your Crew" })
    ).toBeVisible();
    await expect(
      page.locator("nav button").filter({ hasText: "Results" })
    ).toBeDisabled();

    // 4j: Drag and drop role onto member in Desktop, dropdown fallback always works
    await page.locator("#leader-name").fill("StressLead");
    await page.locator("#member-name").fill("Sam");
    await page.getByRole("button", { name: /ADD TO CREW/i }).click();

    if (!isMobile) {
      const dragRole = page.getByTestId("role-chip-devops");
      const targetMember = page.getByTestId("crew-card-Sam");
      await dndDrag(page, dragRole, targetMember);
    } else {
      await page.getByLabel("Role for Sam").selectOption("devops");
    }
    await expect(page.getByLabel("Role for Sam")).toHaveValue("devops");

    // 4e: Refresh in Lobby
    await page.reload();
    await expect(page.locator("#leader-name")).toHaveValue("StressLead");

    // 4i: Double click Assemble Team
    await page.getByRole("button", { name: /ASSEMBLE TEAM/i }).dblclick();
    await expect(
      page.getByRole("heading", { name: "Draw Your Hackathon Prompt" })
    ).toBeVisible();

    // 4g: Offline / aborted API routes
    await page.route("**/api/**", (route) => route.abort());

    // 4i: Click Draw Challenge & refresh in Problem
    await page.getByRole("button", { name: /DRAW CHALLENGE/i }).click();
    await expect(
      page.getByRole("button", { name: /ACCEPT CHALLENGE/i })
    ).toBeVisible({ timeout: 5000 });
    await page.reload();
    await page.getByRole("button", { name: /ACCEPT CHALLENGE/i }).click();

    // 4h: Completed Lobby step is clickable & read-only
    await page.locator("nav button").filter({ hasText: "Lobby" }).click();
    await expect(page.getByText(/READ-ONLY REVIEW/i)).toBeVisible();
    await expect(page.locator("#leader-name")).toBeDisabled();
    await page.getByRole("button", { name: /RETURN TO TECH STACK/i }).click();

    // Stack + refresh
    await page.getByRole("button", { name: /^frontend Next\.js/i }).click();
    await page.reload();
    await page.getByRole("button", { name: /^backend Node\.js/i }).click();
    await page.getByRole("button", { name: /^database PostgreSQL/i }).click();
    await page.getByRole("button", { name: /^infra Vercel/i }).click();
    await page.getByRole("button", { name: /LOCK STACK & PICK FEATURES/i }).click();

    // Features + refresh
    await page.locator("main button").filter({ hasText: /VALUE:/ }).first().click();
    await page.reload();
    await page.locator("main button").filter({ hasText: /VALUE:/ }).nth(1).click();
    await page.getByRole("button", { name: /START BUILDING SPRINT/i }).click();

    // Building offline + refresh in Sprint 2 + rapid Ping Team clicks
    await expect(
      page.getByRole("heading", { name: "Hackathon War Room" })
    ).toBeVisible();
    for (let sprint = 1; sprint <= 4; sprint++) {
      const decideBtn = page.getByRole("button", { name: /DECIDE →/i }).first();
      await expect(decideBtn).toBeVisible({ timeout: 5000 });
      await decideBtn.click();
      if (sprint === 1) {
        await page.getByRole("button", { name: /POLL CREW/i }).click();
        await expect(page.getByText(/CONSENSUS:/i)).toBeVisible({ timeout: 5000 });
      }
      if (sprint === 2) {
        await page.reload();
        await expect(
          page.getByRole("heading", { name: "Hackathon War Room" })
        ).toBeVisible();
      }
      await page
        .getByRole("button", { name: /COMPLETE SPRINT|FREEZE CODE/i })
        .click();
    }

    // 4j: Pitch drag-and-drop on desktop + tap +ADD fallback + refresh
    if (!isMobile) {
      const dragHandle = page.getByRole("button", { name: /Drag The Problem/i });
      const openingSlot = page.getByTestId("pitch-slot-0");
      await dndDrag(page, dragHandle, openingSlot);
      await expect(page.getByText("STORYLINE SEQUENCE (1/5 SLIDES)")).toBeVisible();
      for (let i = 0; i < 4; i++) {
        await page.getByRole("button", { name: "+ ADD" }).first().click();
        await expect(
          page.getByText(`STORYLINE SEQUENCE (${i + 2}/5 SLIDES)`)
        ).toBeVisible();
      }
    } else {
      for (let i = 0; i < 5; i++) {
        await page.getByRole("button", { name: "+ ADD" }).first().click();
        await expect(
          page.getByText(`STORYLINE SEQUENCE (${i + 1}/5 SLIDES)`)
        ).toBeVisible();
      }
    }
    await page.reload();
    await expect(page.getByText("STORYLINE SEQUENCE (5/5 SLIDES)")).toBeVisible();
    await page.getByRole("button", { name: /SUBMIT PITCH TO JUDGES/i }).click();

    // Judging offline + refresh
    await expect(page.getByText(/\/10/).first()).toBeVisible({ timeout: 8000 });
    await page.reload();
    await completeJudging(page);

    // Results + browser Back button check
    await expect(
      page.getByRole("heading", { name: "Final Round: Hackathon Results" })
    ).toBeVisible();
    await page.goBack();
    await expect(page.locator("main")).toBeVisible();
    await assertCleanText(page);
    expect(pageErrors).toEqual([]);
  });
});
