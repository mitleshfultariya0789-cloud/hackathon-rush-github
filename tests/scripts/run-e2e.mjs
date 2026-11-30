import { spawn } from "child_process";
import http from "http";

const PORT = 3100;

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

  let exitCode = 1;
  try {
    await waitForServer(`http://127.0.0.1:${PORT}`);
    console.log(`Test server ready on port ${PORT}`);

    exitCode = await new Promise((resolve) => {
      const pw = spawn("cmd.exe", ["/c", "npx playwright test"], {
        stdio: "inherit",
      });
      pw.on("close", (code) => resolve(code ?? 1));
    });
  } catch (err) {
    console.error("E2E runner error:", err);
  } finally {
    spawn("cmd.exe", ["/c", `taskkill /F /T /PID ${server.pid}`]);
    process.exit(exitCode);
  }
}

main();
