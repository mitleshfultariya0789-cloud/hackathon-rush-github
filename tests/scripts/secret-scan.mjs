import fs from "fs";
import path from "path";

const IGNORE_DIRS = new Set([
  "node_modules",
  ".next",
  "coverage",
  "test-results",
  "playwright-report",
  ".git",
]);

const IGNORE_FILES = new Set([
  "package-lock.json",
  "secret-scan.mjs",
  "TEST_REPORT.md",
  "SECURITY_AUDIT.md",
]);

const SECRET_PATTERNS = [
  { name: "OpenAI Key", regex: /\bsk-[A-Za-z0-9]{20,}\b/g },
  { name: "Anthropic Key", regex: /\bsk-ant-[A-Za-z0-9\-_]{20,}\b/g },
  { name: "Google API Key", regex: /\bAIza[0-9A-Za-z\-_]{20,}\b/g },
  { name: "GitHub Token", regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { name: "AWS Access Key", regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: "Private Key", regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: "Slack Token", regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g },
  { name: "NEXT_PUBLIC secret leak", regex: /NEXT_PUBLIC_[A-Z0-9_]*(KEY|SECRET|TOKEN|PASSWORD)/gi },
  { name: "Personal Windows path", regex: /C:\\Users\\[A-Za-z0-9._-]+/gi },
  { name: "Personal macOS path", regex: /\/Users\/[A-Za-z0-9._-]+/g },
  { name: "Personal home path", regex: /\/home\/[A-Za-z0-9._-]+/g },
];

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const ALLOWED_EMAIL_FRAGMENTS = [
  "noreply",
  "example.com",
  "contributor-covenant.org",
  "opensource.org",
];

const findings = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
      continue;
    }
    if (IGNORE_FILES.has(entry.name)) continue;
    if (/\.(png|jpg|jpeg|webp|ico|woff2?)$/i.test(entry.name)) continue;

    const content = fs.readFileSync(fullPath, "utf8");
    for (const pat of SECRET_PATTERNS) {
      const matches = content.match(pat.regex);
      if (matches) {
        findings.push({ file: path.relative(process.cwd(), fullPath), pattern: pat.name });
      }
    }
    const emails = content.match(EMAIL_REGEX) ?? [];
    for (const email of emails) {
      const lower = email.toLowerCase();
      if (!ALLOWED_EMAIL_FRAGMENTS.some((frag) => lower.includes(frag))) {
        findings.push({ file: path.relative(process.cwd(), fullPath), pattern: `Personal email (${email})` });
      }
    }
  }
}

walk(process.cwd());

// Also inspect built .next/static for accidental server env leaks
const nextStaticDir = path.join(process.cwd(), ".next", "static");
if (fs.existsSync(nextStaticDir)) {
  const staticViolations = [];
  function walkStatic(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walkStatic(full);
      } else if (entry.name.endsWith(".js")) {
        const text = fs.readFileSync(full, "utf8");
        for (const keyName of ["OPENAI_API_KEY", "ANTHROPIC_API_KEY"]) {
          if (text.includes(keyName)) {
            staticViolations.push({ file: path.relative(process.cwd(), full), keyName });
          }
        }
      }
    }
  }
  walkStatic(nextStaticDir);
  if (staticViolations.length > 0) {
    console.error("CRITICAL: Server secret key name found in client .next/static bundle:", staticViolations);
    process.exit(1);
  }
  console.log("PASS: .next/static client bundles verified clean of server key names.");
}

if (findings.length > 0) {
  console.error("SECRET SCAN FINDINGS:", findings);
  process.exit(1);
}

console.log("PASS: Secret and PII scan found 0 violations.");
