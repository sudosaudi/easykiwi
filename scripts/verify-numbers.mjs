#!/usr/bin/env node
/**
 * The Numbers & Mystery journey, walked for real.
 *
 *   npm run verify:numbers
 *
 * This is the journey a visitor takes, in a real browser, against the real
 * list of public receivers:
 *
 *   1. load the home page
 *   2. find Numbers & Mystery
 *   3. open the category
 *   4. see all five stations
 *   5. open the details of V32
 *   6. press Tune In
 *   7. see that the receiver really is tuned to 7910 kHz USB
 *   8. go back to the category
 *   9. do the same for The Buzzer at 4625 kHz USB
 *  10. do the same for a scheduled transmission
 *
 * Step 7 is the important one. The application hands over an address; this
 * script opens that address in a browser and reads the frequency back off
 * the receiver's own page, so a wrong address cannot pass.
 *
 * Screenshots are written to docs/screenshots/.
 */

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { launchChrome, sleep } from "./lib/cdp.mjs";
import { openReceiver } from "./lib/kiwi-page.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = resolve(ROOT, "docs/screenshots");
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:4174";
const PREVIEW_PORT = 4174;

const results = [];

function check(name, pass, detail = "") {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  - ${detail}` : ""}`);
}

function run(command, args, cwd) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, { cwd, stdio: "inherit" });
    child.on("exit", (code) =>
      code === 0
        ? resolvePromise()
        : rejectPromise(new Error(`${command} exited with ${code}`)),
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

async function waitFor(cdp, expression, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await cdp.eval(`Boolean(${expression})`)) return true;
    } catch {
      /* the page may be navigating */
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for: ${expression}`);
}

async function shot(cdp, name) {
  const result = await cdp.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(resolve(OUT, name), Buffer.from(result.data, "base64"));
  console.log(`      screenshot: docs/screenshots/${name}`);
}

async function main() {
  console.log("Building the current source...");
  await run("npx", ["vite", "build"], ROOT);

  mkdirSync(OUT, { recursive: true });

  const preview = spawn(
    "npx",
    ["vite", "preview", "--port", String(PREVIEW_PORT), "--strictPort", "--host", "127.0.0.1"],
    { cwd: ROOT, stdio: "ignore" },
  );
  await waitForServer(BASE);

  const { process: chrome, cdp } = await launchChrome({ port: 9460, width: 1280, height: 1100 });

  try {
    // ------------------------------------------------- 1. the home page
    console.log("\n1. Load the home page");
    await cdp.send("Page.navigate", { url: BASE });
    await waitFor(cdp, `document.querySelector('#collection-heading') !== null`, 30_000);
    await shot(cdp, "numbers-journey-1-home.png");

    // ------------------------------------- 2. find Numbers & Mystery
    console.log("\n2. Locate Numbers & Mystery");
    const entry = JSON.parse(
      await cdp.eval(`(() => JSON.stringify({
        panel: document.querySelector('#collection-heading')?.textContent?.trim() ?? null,
        button: [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Open Numbers & Mystery')),
        listed: document.querySelectorAll('.collection-list li').length,
      }))()`),
    );
    check(
      "the home page offers Numbers & Mystery",
      entry.panel === "Numbers & Mystery" && entry.button === true,
      `${entry.panel}, ${entry.listed} stations listed`,
    );
    await shot(cdp, "numbers-journey-1-home.png");

    // ------------------------------------------ 3. open the category
    console.log("\n3. Open the category");
    await cdp.eval(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Open Numbers & Mystery'));
      if (!button) return 'NO BUTTON';
      button.click();
      return 'clicked';
    })()`);
    await waitFor(cdp, `document.querySelector('#numbers-heading') !== null`, 15_000);
    check("the category opened", (await cdp.eval(`location.hash`)) === "#numbers");
    await shot(cdp, "numbers-journey-2-collection.png");

    // --------------------------------- 4. all five stations are visible
    console.log("\n4. Confirm all five stations are visible");
    const cards = JSON.parse(
      await cdp.eval(`(() => JSON.stringify(
        [...document.querySelectorAll('.card-station')].map((card) => {
          const box = card.getBoundingClientRect();
          return {
            id: card.getAttribute('data-station'),
            title: card.querySelector('.card-title')?.textContent?.trim() ?? '',
            height: Math.round(box.height),
            frequency: card.querySelector('.station-frequency')?.textContent?.replace(/\\s+/g, ' ').trim() ?? '',
            next: card.querySelector('.station-next')?.textContent?.replace(/\\s+/g, ' ').trim() ?? '',
          };
        }),
      ))()`),
    );
    check("all five stations are on the page", cards.length === 5, cards.map((c) => c.id).join(", "));
    for (const id of ["buzzer", "v32", "e11", "v13", "m12"]) {
      const card = cards.find((c) => c.id === id);
      check(
        `the ${id} station is visible`,
        Boolean(card) && card.height > 40,
        card ? `${card.title} (${card.height}px tall)` : "missing",
      );
    }
    const buzzerCard = cards.find((c) => c.id === "buzzer");
    const v32Card = cards.find((c) => c.id === "v32");
    check(
      "The Buzzer shows 4625 kHz USB",
      (buzzerCard?.frequency ?? "").includes("4.625 MHz"),
      buzzerCard?.frequency ?? "",
    );
    check(
      "V32 shows 7910 kHz USB",
      (v32Card?.frequency ?? "").includes("7.910 MHz"),
      v32Card?.frequency ?? "",
    );

    // ------------------------------------------- 5. the details of V32
    console.log("\n5. Open the details for V32");
    await cdp.eval(`(() => {
      const card = document.querySelector('[data-station="v32"]');
      const button = [...card.querySelectorAll('.card-actions button')].find((b) => b.textContent.includes('Details'));
      if (!button) return 'NO BUTTON';
      button.click();
      return 'clicked';
    })()`);
    await waitFor(cdp, `document.querySelector('#station-heading') !== null`, 15_000);
    const detail = JSON.parse(
      await cdp.eval(`(() => JSON.stringify({
        heading: document.querySelector('#station-heading')?.textContent?.trim() ?? null,
        blocks: [...document.querySelectorAll('.detail-block h2')].map((h) => h.textContent.trim()),
        established: document.querySelectorAll('#station-established-heading + ul li').length,
        theories: document.querySelectorAll('#station-theories-heading + ul li').length,
        sources: [...document.querySelectorAll('.fact-list a')].map((a) => a.href),
      }))()`),
    );
    check(
      "the details of V32 opened",
      (detail.heading ?? "").includes("V32"),
      detail.heading ?? "",
    );
    check(
      "fact and theory are kept apart",
      detail.established > 0 && detail.theories > 0 && detail.blocks.includes("Theory, not fact"),
      `${detail.established} established, ${detail.theories} theories`,
    );
    check(
      "the sources are given",
      detail.sources.some((href) => href.includes("priyom.org")),
      detail.sources.join(", "),
    );
    await shot(cdp, "numbers-journey-3-v32-details.png");

    // ------------------------------------------------ 6. press Tune In
    console.log("\n6. Press Tune In");
    await cdp.eval(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('Tune In'));
      if (!button) return 'NO BUTTON';
      button.click();
      return 'clicked';
    })()`);
    await waitFor(cdp, `document.querySelector('#selection-heading') !== null`, 15_000);
    await waitFor(cdp, `document.querySelectorAll('.receiver').length > 0`, 20_000);
    const v32Selection = JSON.parse(
      await cdp.eval(`(() => JSON.stringify({
        heading: document.querySelector('#selection-heading')?.textContent?.trim() ?? null,
        chips: [...document.querySelectorAll('section[aria-labelledby="selection-heading"] .chip-row .chip')].map((c) => c.textContent.trim()),
        receiver: document.querySelector('.receiver')?.querySelector('[data-receiver-url]')?.getAttribute('data-receiver-url') ?? null,
        receiverName: document.querySelector('.receiver-name')?.textContent?.trim() ?? null,
      }))()`),
    );
    check(
      "Tune In opened the receiver list for V32",
      (v32Selection.heading ?? "").includes("V32") &&
        v32Selection.chips.includes("7.910 MHz") &&
        v32Selection.chips.includes("USB"),
      `${v32Selection.heading} ${v32Selection.chips.slice(0, 2).join(" | ")}`,
    );
    check(
      "a receiver was selected for 7910 kHz USB",
      /[?&]f=7910usbz/.test(v32Selection.receiver ?? ""),
      `${v32Selection.receiverName}: ${v32Selection.receiver}`,
    );

    // ----------------------- 7. the receiver is really tuned to 7910 kHz USB
    console.log("\n7. Verify the selected receiver is tuned to 7910 kHz USB");
    const v32State = await openReceiver(cdp, v32Selection.receiver, 7910, 90_000, sleep);
    const v32Shown = v32State?.frequency ? Number.parseFloat(v32State.frequency) : Number.NaN;
    check(
      "the receiver's own page shows 7910 kHz in USB",
      Math.abs(v32Shown - 7910) < 1 && (v32State?.mode ?? "").toLowerCase() === "usb",
      `page shows ${v32State?.frequency} kHz, mode ${v32State?.mode}, zoom ${v32State?.zoom}`,
    );
    await shot(cdp, "numbers-journey-4-v32-receiver.png");

    // --------------------------------------- 8. back to the category
    console.log("\n8. Return to the category");
    await cdp.send("Page.navigate", { url: `${BASE}/#numbers` });
    await waitFor(cdp, `document.querySelector('#numbers-heading') !== null`, 20_000);
    check("the category is open again", (await cdp.eval(`document.querySelectorAll('.card-station').length`)) === 5);

    // ------------------------------- 9. The Buzzer, at 4625 kHz USB
    console.log("\n9. Test The Buzzer at 4625 kHz USB");
    const buzzer = await tuneTo(cdp, "buzzer");
    check(
      "The Buzzer selected a receiver for 4625 kHz USB",
      /[?&]f=4625usbz/.test(buzzer.url),
      buzzer.url,
    );
    const buzzerState = await openReceiver(cdp, buzzer.url, 4625, 90_000, sleep);
    const buzzerShown = buzzerState?.frequency ? Number.parseFloat(buzzerState.frequency) : Number.NaN;
    check(
      "the receiver's own page shows 4625 kHz in USB",
      Math.abs(buzzerShown - 4625) < 1 && (buzzerState?.mode ?? "").toLowerCase() === "usb",
      `page shows ${buzzerState?.frequency} kHz, mode ${buzzerState?.mode}`,
    );
    await shot(cdp, "numbers-journey-5-buzzer-receiver.png");

    // ------------------------- 10. a scheduled transmission (E11 or M12)
    console.log("\n10. Test a scheduled transmission");
    for (const stationId of ["e11", "v13", "m12"]) {
      const scheduled = await tuneTo(cdp, stationId);
      const expected = /[?&]f=([0-9.]+)([a-z]+)z/.exec(scheduled.url);
      if (!expected) {
        check(`${stationId} could be tuned to`, false, scheduled.url);
        continue;
      }
      const frequencyKHz = Number.parseFloat(expected[1]);
      const mode = expected[2];
      const state = await openReceiver(cdp, scheduled.url, frequencyKHz, 90_000, sleep);
      const shown = state?.frequency ? Number.parseFloat(state.frequency) : Number.NaN;
      const ok =
        Math.abs(shown - frequencyKHz) < 1 && (state?.mode ?? "").toLowerCase() === mode;
      check(
        `${stationId} - the receiver's own page shows ${frequencyKHz} kHz in ${mode.toUpperCase()}`,
        ok,
        `page shows ${state?.frequency} kHz, mode ${state?.mode} (address ${scheduled.url})`,
      );
      await shot(cdp, `numbers-journey-6-${stationId}-receiver.png`);
      if (ok) break;
    }
  } finally {
    chrome.kill("SIGKILL");
    preview.kill("SIGKILL");
  }

  const failed = results.filter((result) => !result.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length === 0 ? 0 : 1);
}

/**
 * Tune in to a station from the collection, and report the address the
 * application built for the receiver it picked.
 */
async function tuneTo(cdp, stationId) {
  await cdp.send("Page.navigate", { url: `${BASE}/#numbers` });
  await waitFor(cdp, `document.querySelector('#numbers-heading') !== null`, 20_000);

  await cdp.eval(`(() => {
    const card = document.querySelector('[data-station="${stationId}"]');
    if (!card) return 'NO CARD';
    const button = [...card.querySelectorAll('.card-actions button')].find((b) => b.textContent.trim().startsWith('Tune In'));
    if (!button) return 'NO BUTTON';
    button.click();
    return 'clicked';
  })()`);
  await waitFor(cdp, `document.querySelector('#selection-heading') !== null`, 15_000);
  await waitFor(cdp, `document.querySelectorAll('.receiver').length > 0`, 20_000);

  const url = await cdp.eval(
    `document.querySelector('.receiver')?.querySelector('[data-receiver-url]')?.getAttribute('data-receiver-url') ?? ''`,
  );
  return { url: String(url) };
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
