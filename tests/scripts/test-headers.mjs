import { spawn, execSync } from "child_process";
import http from "http";
import assert from "assert";

const PORT = 3104;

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

  let exitCode = 0;
  try {
    await waitForServer(`http://127.0.0.1:${PORT}`);
    const res = await fetch(`http://127.0.0.1:${PORT}/`);
    assert.strictEqual(res.status, 200, `Expected 200 on /, got ${res.status}`);

    const headersObj = {};
    res.headers.forEach((value, key) => {
      headersObj[key] = value;
    });

    console.log("=== SECURITY HEADERS ON / ===");
    const keysToPrint = [
      "content-security-policy",
      "strict-transport-security",
      "x-content-type-options",
      "x-frame-options",
      "referrer-policy",
      "permissions-policy",
      "cross-origin-opener-policy",
      "x-powered-by",
    ];
    for (const k of keysToPrint) {
      console.log(`${k}: ${headersObj[k] ?? "<NOT PRESENT>"}`);
    }

    assert.ok(headersObj["content-security-policy"], "Missing CSP");
    assert.ok(!headersObj["content-security-policy"].includes("unsafe-eval"), "CSP must not allow unsafe-eval");
    assert.ok(headersObj["content-security-policy"].includes("nonce-"), "CSP must include nonce");
    assert.strictEqual(headersObj["x-powered-by"], undefined, "x-powered-by must be disabled");
    assert.strictEqual(headersObj["x-content-type-options"], "nosniff");
    assert.strictEqual(headersObj["x-frame-options"], "DENY");
    assert.strictEqual(headersObj["referrer-policy"], "strict-origin-when-cross-origin");
    assert.strictEqual(headersObj["permissions-policy"], "camera=(), microphone=(), geolocation=()");
    assert.strictEqual(headersObj["cross-origin-opener-policy"], "same-origin");
    assert.ok(headersObj["strict-transport-security"].includes("max-age=63072000"));

    // Verify CSP nonce is actually present in SSR HTML script tags
    const html = await res.text();
    const nonceMatch = headersObj["content-security-policy"].match(/nonce-([A-Za-z0-9+/=]+)/);
    assert.ok(nonceMatch, "Could not extract nonce");
    assert.ok(html.includes(`nonce="${nonceMatch[1]}"`), "HTML must contain matching script nonce");

    console.log("PASS: All security headers and per-request CSP script nonces verified.");
  } catch (err) {
    console.error("Header check failed:", err);
    exitCode = 1;
  } finally {
    try {
      execSync(`taskkill /F /T /PID ${server.pid}`, { stdio: "ignore" });
    } catch {
      // ignore if already exited
    }
    process.exit(exitCode);
  }
}

main();
