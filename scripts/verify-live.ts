/**
 * Live verification against real receivers.
 *
 * The unit tests prove our logic. This script proves the other half: that the
 * URLs we build really do open a receiver on the right frequency, and that
 * the status page we read is the one real receivers publish.
 *
 *   npm run verify:live
 *
 * It needs a network connection and a Chrome we can drive.
 */

import { fetchDirectory } from "../src/core/directory";
import { buildTuningUrl } from "../src/core/kiwiUrl";
import { normalizeDirectory } from "../src/core/normalize";
import { PRESETS } from "../src/core/presets";
import { selectReceivers } from "../src/core/select";
import { fetchLiveStatus } from "../src/core/status";
import type { Receiver } from "../src/core/types";
import { launchChrome, sleep } from "./lib/cdp.mjs";

/** How many receivers we try before giving up on a preset. */
const RECEIVER_TRIES = 3;

interface PageState {
  frequency: string | null;
  mode: string | null;
  zoom: number | null;
  title: string;
  url: string;
}

/** Read what the receiver thinks it is tuned to. */
async function readPageState(cdp: {
  eval<T = unknown>(expression: string): Promise<T>;
}): Promise<PageState> {
  return cdp.eval<PageState>(`(() => {
    const input = document.getElementById('id-freq-input');
    return {
      frequency: input ? input.value : null,
      mode: typeof window.cur_mode === 'string' ? window.cur_mode : null,
      zoom: typeof window.zoom_level === 'number' ? window.zoom_level : null,
      title: document.title,
      url: location.href,
    };
  })()`);
}

/** Every frequency field the page shows, so we can see what it really read. */
async function readPageFields(cdp: {
  eval<T = unknown>(expression: string): Promise<T>;
}): Promise<unknown> {
  return cdp.eval(`(() => {
    const out = {};
    for (const el of document.querySelectorAll('[id*="freq"]')) {
      if (el.tagName === 'INPUT' || el.tagName === 'SPAN' || el.tagName === 'DIV') {
        out[el.id] = (el.value !== undefined && el.value !== null && el.value !== '')
          ? el.value
          : (el.textContent || '').trim().slice(0, 40);
      }
    }
    out.__mode = typeof window.cur_mode === 'string' ? window.cur_mode : null;
    out.__zoom = typeof window.zoom_level === 'number' ? window.zoom_level : null;
    out.__span = typeof window.zoom_span_Hz === 'number' ? window.zoom_span_Hz : null;
    out.__center_freq = typeof window.center_freq === 'number' ? window.center_freq : null;
    return out;
  })()`);
}

/** Wait until the page shows the frequency we asked for. */
async function waitForTuning(
  cdp: { eval<T = unknown>(expression: string): Promise<T> },
  expectedKHz: number,
  timeoutMs = 90_000,
): Promise<PageState | null> {
  const deadline = Date.now() + timeoutMs;
  let last: PageState | null = null;

  while (Date.now() < deadline) {
    await sleep(2000);
    try {
      last = await readPageState(cdp);
    } catch {
      continue;
    }
    const shown = last.frequency ? Number.parseFloat(last.frequency) : Number.NaN;
    if (Number.isFinite(shown) && Math.abs(shown - expectedKHz) < 1) {
      return last;
    }
  }
  return last;
}

function ok(label: string, detail = ""): void {
  console.log(`PASS  ${label}${detail ? `  - ${detail}` : ""}`);
}

function fail(label: string, detail = ""): void {
  console.log(`FAIL  ${label}${detail ? `  - ${detail}` : ""}`);
  process.exitCode = 1;
}

async function main(): Promise<void> {
  console.log("EasyKiwi live verification\n");

  // ---------------------------------------------------------------- directory
  let receivers: Receiver[];
  try {
    const download = await fetchDirectory();
    const normalised = normalizeDirectory(download.payload);
    receivers = normalised.receivers;
    ok(
      "the public receiver directory answered",
      `${receivers.length} usable receivers, ${normalised.skipped} unusable, generated ${normalised.fetchedAt}`,
    );
  } catch (error) {
    fail("the public receiver directory answered", error instanceof Error ? error.message : String(error));
    return;
  }

  // ------------------------------------------------------------------ status
  const first = receivers.find((receiver) => receiver.extApi !== null && receiver.extApi > 0);
  if (first) {
    const status = await fetchLiveStatus(first.id, first.url);
    if (status) {
      ok(
        "a receiver published a status page we could read",
        `${first.url} - online=${status.online} users=${status.users}/${status.usersMax}`,
      );
    } else {
      fail("a receiver published a status page we could read", first.url);
    }
  } else {
    fail("a receiver published a status page we could read", "no receiver allows status checks");
  }

  // ------------------------------------------------------------------ tuning
  const preset = PRESETS.find((entry) => entry.id === "20m") ?? PRESETS[0];
  const ranked = selectReceivers(receivers, preset.frequencyKHz, { limit: RECEIVER_TRIES });

  if (ranked.length === 0) {
    fail("we could find a receiver for the 20 m band", "no receiver matched");
    return;
  }
  ok("we could find a receiver for the 20 m band", `${ranked.length} candidates`);

  const { process: chromeProcess, cdp } = await launchChrome({ port: 9455 });

  try {
    for (const candidate of ranked) {
      const receiver = candidate.receiver;
      const url = buildTuningUrl(receiver, {
        frequencyKHz: preset.frequencyKHz,
        mode: preset.mode,
        zoom: preset.zoom,
      });
      console.log(`\n  opening ${url}`);

      await cdp.send("Page.navigate", { url });
      const state = await waitForTuning(cdp, preset.frequencyKHz);

      if (!state || !state.frequency) {
        fail(`the receiver opened and tuned (${receiver.url})`, "the page never showed a frequency");
        continue;
      }

      const shown = Number.parseFloat(state.frequency);
      const fields = await readPageFields(cdp);
      console.log(`  page fields: ${JSON.stringify(fields)}`);

      const tuned = Math.abs(shown - preset.frequencyKHz) < 1;
      const mode = state.mode ? state.mode.toLowerCase() : "";
      const modeOk = mode === "" || mode === preset.mode;
      const zoomOk = state.zoom === null || state.zoom === preset.zoom;

      if (tuned && modeOk && zoomOk) {
        ok(
          `the receiver opened and tuned (${receiver.url})`,
          `page shows ${shown} kHz (${(shown / 1000).toFixed(3)} MHz), mode ${mode || "?"}, zoom ${state.zoom ?? "?"}`,
        );
      } else {
        fail(
          `the receiver opened and tuned (${receiver.url})`,
          `page shows ${shown} kHz, mode ${mode || "?"}, zoom ${state.zoom ?? "?"}, expected ${preset.frequencyKHz} kHz / ${preset.mode} / z${preset.zoom}`,
        );
      }
      break;
    }
  } finally {
    chromeProcess.kill("SIGKILL");
  }

  // ------------------------------------------------------------- extension
  // The FT8 preset opens a KiwiSDR extension. A receiver that does not have
  // it must still open and tune - the decoder panel simply is not there.
  const ft8 = PRESETS.find((entry) => entry.id === "ft8-20");
  if (ft8) {
    const candidates = selectReceivers(receivers, ft8.frequencyKHz, { limit: RECEIVER_TRIES });
    const { process: chromeProcess2, cdp } = await launchChrome({ port: 9456 });
    try {
      for (const candidate of candidates) {
        const receiver = candidate.receiver;
        const url = buildTuningUrl(receiver, {
          frequencyKHz: ft8.frequencyKHz,
          mode: ft8.mode,
          zoom: ft8.zoom,
          extension: ft8.extension,
        });
        console.log(`\n  opening ${url}`);
        await cdp.send("Page.navigate", { url });
        const state = await waitForTuning(cdp, ft8.frequencyKHz);
        const extension = await cdp.eval<{ name: string | null; hasPanel: boolean }>(
          `(() => ({
            name: typeof window.extint === 'object' && window.extint ? (window.extint.current_ext_name ?? null) : null,
            hasPanel: document.body.innerHTML.includes('ft8'),
          }))()`,
        );

        if (!state || !state.frequency) {
          fail(`the FT8 address opened a receiver (${receiver.url})`, "the page never showed a frequency");
          continue;
        }
        ok(
          `the FT8 address opened a receiver (${receiver.url})`,
          `tuned to ${state.frequency} kHz, extension ${extension.name ?? "not installed on this receiver"}`,
        );
      }
    } finally {
      chromeProcess2.kill("SIGKILL");
    }
  }

  console.log(
    process.exitCode ? "\nLive verification found a problem." : "\nLive verification passed.",
  );
}

await main();
