// Runs a page in headless Chrome or Edge (own throwaway profile) and returns the DOM, or writes a screenshot.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const CHROME = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => p && existsSync(p));

export function chrome(url, { shot, width = 800, height = 600, agent = "Mozilla/5.0 (X11; Linux x86_64)" } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "headless-"));
  const args = ["--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars", "--allow-file-access-from-files",
    `--user-data-dir=${profile}`, `--window-size=${width},${height}`, `--user-agent=${agent}`, "--virtual-time-budget=8000",
    shot ? `--screenshot=${shot}` : "--dump-dom", url];
  const r = spawnSync(CHROME, args, { encoding: "utf8", timeout: 40000, killSignal: "SIGKILL" });
  discard(profile);
  return r.stdout || "";
}

// The browser's helper processes can still be writing to the profile for a moment after it has gone.
// A temporary folder left behind must not fail a test.
function discard(profile) {
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch {}
}

// Opens a page and waits, in real time, for window.result. Pictures, saves and resizing
// do not keep step with --virtual-time-budget, so the longer scenarios use this.
export async function result(url) {
  const profile = mkdtempSync(join(tmpdir(), "headless-"));
  const browser = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--allow-file-access-from-files",
    `--user-data-dir=${profile}`, "--window-size=800,600", "--remote-debugging-port=0", "about:blank"], { stdio: "ignore" });
  const gone = new Promise((done) => browser.on("exit", done));
  const pause = () => new Promise((done) => setTimeout(done, 100));
  const until = Date.now() + 40000;
  let socket;
  try {
    let page;
    while (!page) {
      if (Date.now() > until) throw new Error("the browser did not start");
      await pause();
      try {
        const port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
        page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
      } catch {}
    }
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
    const waiting = new Map();
    let next = 0;
    socket.onmessage = (m) => { const reply = JSON.parse(m.data); waiting.get(reply.id)?.(reply.result); };
    const send = (method, params) => new Promise((done) => { waiting.set(++next, done); socket.send(JSON.stringify({ id: next, method, params })); });
    await send("Page.navigate", { url });
    while (Date.now() < until) {
      const found = await send("Runtime.evaluate", { expression: "window.result", returnByValue: true });
      if (found?.result?.value) return found.result.value;
      await pause();
    }
    throw new Error("the page gave no result");
  } finally {
    socket?.close();
    browser.kill(); // only the browser started here
    await gone;
    discard(profile);
  }
}
