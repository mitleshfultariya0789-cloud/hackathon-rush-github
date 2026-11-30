import { spawn } from "child_process";
import http from "http";
import { chromium } from "@playwright/test";
import lighthouse from "lighthouse";

const PORT = 3100;
const DEBUG_PORT = 9222;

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

async function main() {
  const server = spawn("cmd.exe", ["/c", `npx next start -p ${PORT}`], {
    stdio: "pipe",
    detached: false,
  });

  let browser;
  try {
    await waitForServer(`http://127.0.0.1:${PORT}`);
    browser = await chromium.launch({
      headless: true,
      args: [`--remote-debugging-port=${DEBUG_PORT}`],
    });

    console.log("Running Mobile Lighthouse against", `http://127.0.0.1:${PORT}`);
    const result = await lighthouse(`http://127.0.0.1:${PORT}`, {
      port: DEBUG_PORT,
      output: "json",
      logLevel: "error",
      formFactor: "mobile",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
    });

    const cats = result.lhr.categories;
    console.log(`\n=== LIGHTHOUSE SCORES (${result.lhr.configSettings.formFactor.toUpperCase()}) ===`);
    for (const key of Object.keys(cats)) {
      const score = Math.round((cats[key].score ?? 0) * 100);
      console.log(`${cats[key].title}: ${score}/100`);
    }
    const audits = result.lhr.audits;
    console.log("FCP:", audits["first-contentful-paint"]?.displayValue);
    console.log("LCP:", audits["largest-contentful-paint"]?.displayValue);
    console.log("TBT:", audits["total-blocking-time"]?.displayValue);
    console.log("CLS:", audits["cumulative-layout-shift"]?.displayValue);

    const a11yFails = Object.values(audits).filter(
      (a) =>
        cats.accessibility.auditRefs.some((r) => r.id === a.id && r.weight > 0) &&
        a.score !== null &&
        a.score < 1
    );
    if (a11yFails.length > 0) {
      console.log("Accessibility issues:");
      for (const f of a11yFails) {
        console.log("-", f.id, ":", f.title);
      }
    } else {
      console.log("Accessibility issues: NONE (100/100)");
    }
  } catch (err) {
    console.error("Lighthouse error:", err);
  } finally {
    if (browser) await browser.close();
    spawn("cmd.exe", ["/c", `taskkill /F /T /PID ${server.pid}`]);
    process.exit(0);
  }
}

main();
