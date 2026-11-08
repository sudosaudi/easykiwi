#!/usr/bin/env node
/**
 * Take screenshots of the application.
 *
 *   npm run screenshots
 *
 * They land in docs/screenshots/ and are handy when reviewing the design or
 * writing about the project. The receiver list comes from the real public
 * directory, so the pictures show real receivers.
 */

import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { launchChrome, sleep } from "./lib/cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = resolve(ROOT, "docs/screenshots");
const BASE = "http://127.0.0.1:4174";

function run(command, args, cwd) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, { cwd, stdio: "inherit" });
    child.on("exit", (code) =>
      code === 0 ? resolvePromise() : rejectPromise(new Error(`${command} exited with ${code}`)),
    );
  });
}

async function waitForServer(url) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  throw new Error(`The preview server never answered at ${url}`);
}

async function shot(cdp, name) {
  const result = await cdp.send("Page.captureScreenshot", { format: "png" });
  const { writeFileSync } = await import("node:fs");
  writeFileSync(resolve(OUT, name), Buffer.from(result.data, "base64"));
  console.log(`  wrote docs/screenshots/${name}`);
}

async function main() {
  if (!existsSync(resolve(ROOT, "dist/index.html"))) {
    await run("npx", ["vite", "build"], ROOT);
  }
  mkdirSync(OUT, { recursive: true });

  const preview = spawn(
    "npx",
    ["vite", "preview", "--port", "4174", "--strictPort", "--host", "127.0.0.1"],
    { cwd: ROOT, stdio: "ignore" },
  );
  await waitForServer(BASE);

  const { process: chrome, cdp } = await launchChrome({ port: 9447, width: 1280, height: 1100 });

  try {
    await cdp.send("Page.navigate", { url: BASE });
    await sleep(6000);
    await shot(cdp, "desktop-choices.png");

    await cdp.eval(`
      (() => {
        const card = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('20 m amateur band'));
        const button = card ? [...card.querySelectorAll('button')].find((b) => b.textContent.includes('Find a receiver')) : null;
        if (button) button.click();
        return true;
      })()
    `);
    await sleep(4000);
    await shot(cdp, "desktop-receivers.png");

    // ------------------------------------------------- Numbers & Mystery
    await cdp.send("Page.navigate", { url: `${BASE}/#numbers` });
    await sleep(6000);
    await shot(cdp, "desktop-numbers.png");

    await cdp.send("Page.navigate", { url: `${BASE}/#station/v32` });
    await sleep(6000);
    await shot(cdp, "desktop-station-v32.png");

    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await cdp.send("Page.navigate", { url: BASE });
    await sleep(6000);
    await shot(cdp, "mobile-choices.png");

    await cdp.eval(`
      (() => {
        const card = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('20 m amateur band'));
        const button = card ? [...card.querySelectorAll('button')].find((b) => b.textContent.includes('Find a receiver')) : null;
        if (button) button.click();
        return true;
      })()
    `);
    await sleep(4000);
    await shot(cdp, "mobile-receivers.png");

    await cdp.send("Page.navigate", { url: `${BASE}/#numbers` });
    await sleep(6000);
    await shot(cdp, "mobile-numbers.png");

    // --------------------------------------------------------- dark mode
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: "dark" }],
    });
    await cdp.send("Emulation.clearDeviceMetricsOverride");
    await cdp.send("Page.navigate", { url: BASE });
    await sleep(6000);
    await shot(cdp, "desktop-dark-choices.png");

    await cdp.send("Page.navigate", { url: `${BASE}/#numbers` });
    await sleep(6000);
    await shot(cdp, "desktop-dark-numbers.png");
    await cdp.send("Emulation.setEmulatedMedia", { features: [] });
  } finally {
    chrome.kill("SIGKILL");
    preview.kill("SIGKILL");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
