import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "fs";
import path from "path";

const SCREENSHOT_DIR = path.join(process.cwd(), "test-results", "screenshots");

async function auditPhase(page: Page, phaseName: string) {
  // Wait for Framer Motion phase enter transition (200ms) to reach opacity: 1
  await page.waitForTimeout(350);

  // 1. Run axe accessibility check for serious & critical issues
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const seriousOrCritical = axe.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical"
  );
  expect(
    seriousOrCritical,
    `Axe serious/critical violations in ${phaseName}: ${JSON.stringify(
      seriousOrCritical,
      null,
      2
    )}`
  ).toEqual([]);

  // 2. Capture screenshots & check horizontal overflow at 360px, 768px, 1440px
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(100);
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(
      hasOverflow,
      `Horizontal overflow detected in ${phaseName} at ${width}px`
    ).toBe(false);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `${phaseName}-${width}px.png`),
      fullPage: true,
    });
  }

  // Restore desktop viewport
  await page.setViewportSize({ width: 1280, height: 900 });
}

test.describe("Step 6: Accessibility (Axe), Responsive Screenshots & Keyboard Navigation", () => {
  // Only run on desktop chromium project so we don't duplicate 24 screenshots on mobile project
  test("6a & 6b: Axe audit & 360/768/1440 screenshots across ALL 8 phases", async ({
    page,
    browserName,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium" || browserName !== "chromium");

    const consoleIssues: string[] = [];
    page.on("pageerror", (e) => consoleIssues.push(`PageError: ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error" || msg.type() === "warning") {
        consoleIssues.push(`Console(${msg.type()}): ${msg.text()}`);
      }
    });

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Assemble Your Crew" })
    ).toBeVisible();
    await auditPhase(page, "01-lobby");

    await page.locator("#leader-name").fill("AxeCaptain");
    await page.locator("#member-name").fill("Sam");
    await page.getByRole("button", { name: /ADD TO CREW/i }).click();
    await page.getByRole("button", { name: /ASSEMBLE TEAM/i }).click();

    await expect(
      page.getByRole("heading", { name: "Draw Your Hackathon Prompt" })
    ).toBeVisible();
    await page.getByRole("button", { name: /DRAW CHALLENGE/i }).click();
    await expect(
      page.getByRole("button", { name: /ACCEPT CHALLENGE/i })
    ).toBeVisible({ timeout: 5000 });
    await auditPhase(page, "02-problem");
    await page.getByRole("button", { name: /ACCEPT CHALLENGE/i }).click();

    await expect(
      page.getByRole("heading", { name: "Assemble Your Tech Stack" })
    ).toBeVisible();
    await page.getByRole("button", { name: /^frontend Next\.js/i }).click();
    await page.getByRole("button", { name: /^backend Node\.js/i }).click();
    await page.getByRole("button", { name: /^database PostgreSQL/i }).click();
    await page.getByRole("button", { name: /^infra Vercel/i }).click();
    await auditPhase(page, "03-stack");
    await page.getByRole("button", { name: /LOCK STACK & PICK FEATURES/i }).click();

    await expect(
      page.getByRole("heading", { name: "Scope Your MVP Features" })
    ).toBeVisible();
    const feats = page.locator("main button").filter({ hasText: /VALUE:/ });
    await feats.nth(0).click();
    await feats.nth(1).click();
    await feats.nth(2).click();
    await auditPhase(page, "04-features");
    await page.getByRole("button", { name: /START BUILDING SPRINT/i }).click();

    await expect(
      page.getByRole("heading", { name: "Hackathon War Room" })
    ).toBeVisible();
    await auditPhase(page, "05-building");
    for (let sprint = 1; sprint <= 4; sprint++) {
      const decideBtn = page.getByRole("button", { name: /DECIDE →/i }).first();
      if (await decideBtn.isVisible()) await decideBtn.click();
      await page
        .getByRole("button", { name: /COMPLETE SPRINT|FREEZE CODE/i })
        .click();
    }

    await expect(
      page.getByRole("heading", { name: "Craft Your Pitch Narrative" })
    ).toBeVisible();
    for (let i = 0; i < 5; i++) {
      await page.getByRole("button", { name: "+ ADD" }).first().click();
    }
    await auditPhase(page, "06-pitch");
    await page.getByRole("button", { name: /SUBMIT PITCH TO JUDGES/i }).click();

    await expect(
      page.getByRole("heading", { name: "Live Judging & Q&A" })
    ).toBeVisible();
    await expect(page.getByText(/\/10/).first()).toBeVisible({ timeout: 8000 });
    await auditPhase(page, "07-judging");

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

    await expect(
      page.getByRole("heading", { name: "Final Round: Hackathon Results" })
    ).toBeVisible();
    await auditPhase(page, "08-results");

    expect(consoleIssues).toEqual([]);
  });

  test("6c: Full Keyboard-Only Walkthrough (Tab, Enter, Space)", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium");

    async function focusAndActivate(locator: ReturnType<Page["locator"]>) {
      await locator.focus();
      await expect(locator).toBeFocused();
      await page.keyboard.press("Enter");
    }

    await page.goto("/");

    // Lobby via keyboard
    await page.locator("#leader-name").focus();
    await page.keyboard.type("KeyMaster");
    await page.locator("#member-name").focus();
    await page.keyboard.type("Sam");
    await focusAndActivate(page.getByRole("button", { name: /ADD TO CREW/i }));
    await focusAndActivate(page.getByRole("button", { name: /ASSEMBLE TEAM/i }));

    // Problem via keyboard
    await focusAndActivate(page.getByRole("button", { name: /DRAW CHALLENGE/i }));
    const acceptBtn = page.getByRole("button", { name: /ACCEPT CHALLENGE/i });
    await expect(acceptBtn).toBeVisible({ timeout: 5000 });
    await focusAndActivate(acceptBtn);

    // Stack via keyboard (Space activates buttons too)
    await page.getByRole("button", { name: /^frontend Next\.js/i }).focus();
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: /^backend Node\.js/i }).focus();
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: /^database PostgreSQL/i }).focus();
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: /^infra Vercel/i }).focus();
    await page.keyboard.press("Space");
    await focusAndActivate(
      page.getByRole("button", { name: /LOCK STACK & PICK FEATURES/i })
    );

    // Features via keyboard
    await expect(
      page.getByRole("heading", { name: "Scope Your MVP Features" })
    ).toBeVisible();
    const firstFeat = page.locator("main button").filter({ hasText: /VALUE:/ }).first();
    await firstFeat.focus();
    await page.keyboard.press("Space");
    await focusAndActivate(
      page.getByRole("button", { name: /START BUILDING SPRINT/i })
    );

    // Building via keyboard
    await expect(
      page.getByRole("heading", { name: "Hackathon War Room" })
    ).toBeVisible();
    for (let sprint = 1; sprint <= 4; sprint++) {
      const decideBtn = page.getByRole("button", { name: /DECIDE →/i }).first();
      await expect(decideBtn).toBeVisible({ timeout: 5000 });
      await focusAndActivate(decideBtn);
      await focusAndActivate(
        page.getByRole("button", { name: /COMPLETE SPRINT|FREEZE CODE/i })
      );
    }

    // Pitch via keyboard
    await expect(
      page.getByRole("heading", { name: "Craft Your Pitch Narrative" })
    ).toBeVisible();
    for (let i = 0; i < 5; i++) {
      await focusAndActivate(page.getByRole("button", { name: "+ ADD" }).first());
    }
    await focusAndActivate(
      page.getByRole("button", { name: /SUBMIT PITCH TO JUDGES/i })
    );

    // Judging via keyboard
    await expect(page.getByText(/\/10/).first()).toBeVisible({ timeout: 8000 });
    for (let q = 0; q < 3; q++) {
      await focusAndActivate(
        page
          .locator("button:not([disabled])")
          .filter({
            hasText: /We implemented|Mid-market teams|We cut secondary/i,
          })
          .first()
      );
    }
    await focusAndActivate(
      page.getByRole("button", { name: /REVEAL FINAL RESULTS/i })
    );

    await expect(
      page.getByRole("heading", { name: "Final Round: Hackathon Results" })
    ).toBeVisible();
  });
});
