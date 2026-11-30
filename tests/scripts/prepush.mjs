import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const IGNORE_DIRS = new Set([
  "node_modules",
  ".next",
  "coverage",
  "test-results",
  "playwright-report",
  ".git",
]);

const results = [];

function record(name, passed, detail) {
  results.push({ name, passed, detail });
  const tag = passed ? "PASS" : "FAIL";
  console.log(`[${tag}] ${name}${detail ? ` — ${detail}` : ""}`);
}

function runCmd(cmd) {
  try {
    execSync(cmd, { stdio: "pipe", encoding: "utf8" });
    return { ok: true, output: "" };
  } catch (err) {
    const out = [err.stdout, err.stderr].filter(Boolean).join("\n").trim();
    return { ok: false, output: out.split(/\r?\n/).slice(-4).join(" | ") };
  }
}

function hasBinary(bin) {
  const checkCmd = process.platform === "win32" ? `where ${bin}` : `which ${bin}`;
  return runCmd(checkCmd).ok;
}

function walkFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, acc);
    } else {
      acc.push(fullPath);
    }
  }
  return acc;
}

console.log("=== CodeSprint Pre-Push Verification ===\n");

// 1. Secret & personal info scan in workspace files
const secretScan = runCmd("node tests/scripts/secret-scan.mjs");
record(
  "Workspace secret & PII scan",
  secretScan.ok,
  secretScan.ok ? "0 leaks or PII patterns found" : secretScan.output
);

// 2. Git history secret scan via gitleaks
const hasGit = fs.existsSync(".git") && hasBinary("git");
const hasGitleaks = hasBinary("gitleaks");
if (!hasGit) {
  record("Git history scan (gitleaks)", false, "git repo or binary not present locally");
} else if (!hasGitleaks) {
  record("Git history scan (gitleaks)", false, "gitleaks binary not installed");
} else {
  const gl = runCmd("gitleaks detect --no-banner --redact --config .gitleaks.toml");
  record("Git history scan (gitleaks)", gl.ok, gl.ok ? "0 git history leaks" : gl.output);
}

// 3. No .env staged or unexpected .env.* present
const workspaceEnvFiles = fs
  .readdirSync(".")
  .filter((f) => /^\.env(\..+)?$/.test(f) && f !== ".env.example");
if (hasGit) {
  try {
    const staged = execSync("git diff --cached --name-only", { encoding: "utf8" })
      .split(/\r?\n/)
      .filter((f) => /^\.env(\..+)?$/.test(f) && f !== ".env.example");
    const ok = staged.length === 0 && workspaceEnvFiles.length === 0;
    record(
      "No .env staged or exposed",
      ok,
      ok ? "Only .env.example present, 0 .env staged" : `Found: ${[...staged, ...workspaceEnvFiles].join(", ")}`
    );
  } catch (err) {
    record("No .env staged or exposed", false, String(err));
  }
} else {
  const ok = workspaceEnvFiles.length === 0;
  record(
    "No .env staged or exposed",
    ok,
    ok ? "0 .env files in workspace root (git not initialized)" : `Found workspace files: ${workspaceEnvFiles.join(", ")}`
  );
}

// 4. Large files (> 5 MB)
const allFiles = walkFiles(process.cwd());
const largeFiles = allFiles
  .filter((f) => fs.statSync(f).size > MAX_FILE_BYTES)
  .map((f) => `${path.relative(process.cwd(), f)} (${(fs.statSync(f).size / (1024 * 1024)).toFixed(2)} MB)`);
record(
  "No files over 5 MB",
  largeFiles.length === 0,
  largeFiles.length === 0 ? `${allFiles.length} tracked files checked` : largeFiles.join(", ")
);

// 5. Lint
const lint = runCmd("npm run lint");
record("ESLint (npm run lint)", lint.ok, lint.ok ? "0 errors, 0 warnings" : lint.output);

// 6. Type check
const tsc = runCmd("npx tsc --noEmit --noUnusedLocals --noUnusedParameters");
record("TypeScript strict check", tsc.ok, tsc.ok ? "0 errors" : tsc.output);

// 7. Unit & security tests
const tests = runCmd("npm test");
record("Unit tests (npm test)", tests.ok, tests.ok ? "All Vitest specs passed" : tests.output);

// 8. Production build
const build = runCmd("npm run build");
record("Production build (npm run build)", build.ok, build.ok ? "Built cleanly" : build.output);

// 9. Built browser bundle key check (run after build creates .next/static)
const bundleScan = runCmd("node tests/scripts/secret-scan.mjs");
const hasStatic = fs.existsSync(path.join(process.cwd(), ".next", "static"));
record(
  "Built browser chunks (.next/static) secret check",
  bundleScan.ok && hasStatic,
  bundleScan.ok && hasStatic ? "No server secret key names in client JS chunks" : bundleScan.output || "Missing .next/static"
);

// 10. npm audit (no high/critical vulnerabilities)
const audit = runCmd("npm audit --audit-level=high");
record(
  "Dependency audit (npm audit --audit-level=high)",
  audit.ok,
  audit.ok ? "0 high/critical vulnerabilities" : audit.output
);

const failedCount = results.filter((r) => !r.passed).length;
console.log(`\n=== SUMMARY: ${results.length - failedCount}/${results.length} PASSED, ${failedCount} FAILED ===`);
if (failedCount > 0) {
  process.exit(1);
}
