/**
 * A very small Chrome DevTools Protocol client.
 *
 * No dependencies: Node's built-in WebSocket is enough to drive a headless
 * Chrome, which keeps the project free of a browser-automation framework.
 *
 * Used by the browser test (tests/browser/run.mjs) and by the live
 * verification script (scripts/verify-live.ts).
 */

import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Where a Chrome we can drive might live. */
export function findChrome() {
  const candidates = [];

  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);

  // Browsers installed by Playwright - the usual case on this machine.
  const cache = join(homedir(), ".cache", "ms-playwright");
  if (existsSync(cache)) {
    for (const entry of readdirSync(cache)) {
      if (!entry.startsWith("chromium")) continue;
      candidates.push(join(cache, entry, "chrome-linux64", "chrome"));
      candidates.push(join(cache, entry, "chrome-linux", "chrome"));
      candidates.push(join(cache, entry, "chrome-linux", "headless_shell"));
      candidates.push(join(cache, entry, "chrome-linux64", "headless_shell"));
    }
  }

  candidates.push(
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/opt/google/chrome/chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  );

  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return null;
}

/** A CDP connection to one page target. */
export class CDP {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 0;
    this.pending = new Map();
    this.events = [];
    this.handlers = new Map();

    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(JSON.stringify(message.error)));
        else resolve(message.result);
        return;
      }
      if (message.method) {
        this.events.push(message);
        const handlers = this.handlers.get(message.method);
        if (handlers) for (const handler of handlers) handler(message.params);
      }
    });
  }

  /** Subscribe to a CDP event, for example "Fetch.requestPaused". */
  on(method, handler) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(handler);
  }

  send(method, params = {}, timeoutMs = 60_000) {
    const id = ++this.nextId;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`Timed out waiting for ${method}`));
        }
      }, timeoutMs);
    });
  }

  /** Evaluate an expression in the page and return its value. */
  async eval(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) {
      const details = result.exceptionDetails;
      throw new Error(
        `Evaluation failed: ${details.exception?.description ?? details.text ?? "unknown error"}`,
      );
    }
    return result.result.value;
  }

  close() {
    try {
      this.socket.close();
    } catch {
      /* already gone */
    }
  }
}

/**
 * Start a headless Chrome and attach to its first page.
 *
 * Returns the process and the connection, so the caller can shut it down.
 */
export async function launchChrome({
  port = 9444,
  width = 1280,
  height = 1000,
  userDataDir = "/tmp/opencode/easykiwi-chrome-profile",
} = {}) {
  const chrome = findChrome();
  if (!chrome) {
    throw new Error(
      "No Chrome was found. Install one, or point CHROME_PATH at the browser you want to use.",
    );
  }

  const process_ = spawn(
    chrome,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--hide-scrollbars",
      "--no-first-run",
      "--no-default-browser-check",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      `--window-size=${width},${height}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  let version = null;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) {
        version = await response.json();
        break;
      }
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  if (!version) {
    process_.kill("SIGKILL");
    throw new Error("Chrome did not start, or did not open its debugging port.");
  }

  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((target) => target.type === "page");
  if (!page) {
    process_.kill("SIGKILL");
    throw new Error("Chrome started, but it has no page to drive.");
  }

  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  const cdp = new CDP(socket);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");

  return { process: process_, cdp, chrome, version };
}
