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

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { fetchDirectory } from "../src/core/directory";
import { buildTuningUrl } from "../src/core/kiwiUrl";
import { normalizeDirectory } from "../src/core/normalize";
import { NUMBERS_STATIONS } from "../src/core/numbers";
import { PRESETS } from "../src/core/presets";
import { nextTransmission, parseSchedule, SCHEDULE_FILE } from "../src/core/schedule";
import { selectReceivers } from "../src/core/select";
import { fetchLiveStatus } from "../src/core/status";
import type { Receiver } from "../src/core/types";
import { launchChrome, sleep } from "./lib/cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

/** How many receivers we try before giving up on a preset. */
const RECEIVER_TRIES = 3;

/**
 * How long one receiver gets to answer a navigation before we move on.
 *
 * A slow receiver must fail its own attempt, not abort the whole live run.
 */
const NAVIGATION_TIMEOUT_MS = 20_000;

interface CdpConnection {
  send(
    method: string,
    params?: Record<string, unknown>,
    timeoutMs?: number,
  ): Promise<unknown>;
  eval<T = unknown>(expression: string): Promise<T>;
}

interface PageState {
  frequency: string | null;
  mode: string | null;
  zoom: number | null;
  title: string;
  url: string;
}

/** Read what the receiver thinks it is tuned to. */
async function readPageState(cdp: CdpConnection): Promise<PageState> {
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
async function readPageFields(cdp: CdpConnection): Promise<unknown> {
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
  cdp: CdpConnection,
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

/**
 * Open a receiver, but never let one slow receiver abort the whole live run.
 *
 * Returns an error message when the navigation did not complete in time, and
 * null when it did. The caller reports the failed attempt and moves on to the
 * next candidate.
 */
async function navigateToReceiver(
  cdp: CdpConnection,
  url: string,
): Promise<string | null> {
  try {
    await cdp.send("Page.navigate", { url }, NAVIGATION_TIMEOUT_MS);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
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

      const navigationError = await navigateToReceiver(cdp, url);
      if (navigationError) {
        fail(
          `the receiver opened and tuned (${receiver.url})`,
          `navigation failed: ${navigationError}`,
        );
        continue;
      }

      let state: PageState | null = null;
      try {
        state = await waitForTuning(cdp, preset.frequencyKHz);
      } catch {
        state = null;
      }

      if (!state || !state.frequency) {
        fail(`the receiver opened and tuned (${receiver.url})`, "the page never showed a frequency");
        continue;
      }

      const shown = Number.parseFloat(state.frequency);
      let fields: unknown = null;
      try {
        fields = await readPageFields(cdp);
      } catch {
        fields = null;
      }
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
        break;
      }

      fail(
        `the receiver opened and tuned (${receiver.url})`,
        `page shows ${shown} kHz, mode ${mode || "?"}, zoom ${state.zoom ?? "?"}, expected ${preset.frequencyKHz} kHz / ${preset.mode} / z${preset.zoom}`,
      );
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

        const navigationError = await navigateToReceiver(cdp, url);
        if (navigationError) {
          fail(
            `the FT8 address opened a receiver (${receiver.url})`,
            `navigation failed: ${navigationError}`,
          );
          continue;
        }

        let state: PageState | null = null;
        try {
          state = await waitForTuning(cdp, ft8.frequencyKHz);
        } catch {
          state = null;
        }

        let extension: { name: string | null; hasPanel: boolean } = {
          name: null,
          hasPanel: false,
        };
        try {
          extension = await cdp.eval<{ name: string | null; hasPanel: boolean }>(
            `(() => ({
              name: typeof window.extint === 'object' && window.extint ? (window.extint.current_ext_name ?? null) : null,
              hasPanel: document.body.innerHTML.includes('ft8'),
            }))()`,
          );
        } catch {
          extension = { name: null, hasPanel: false };
        }

        if (!state || !state.frequency) {
          fail(`the FT8 address opened a receiver (${receiver.url})`, "the page never showed a frequency");
          continue;
        }
        ok(
          `the FT8 address opened a receiver (${receiver.url})`,
          `tuned to ${state.frequency} kHz, extension ${extension.name ?? "not installed on this receiver"}`,
        );
        break;
      }
    } finally {
      chromeProcess2.kill("SIGKILL");
    }
  }

  // ------------------------------------------------------- Numbers & Mystery
  // The collection is only worth having if a receiver really does open on
  // the frequency and mode the source published.
  const scheduleFile = (() => {
    try {
      const raw = readFileSync(resolve(ROOT, "public", SCHEDULE_FILE), "utf8");
      return parseSchedule(JSON.parse(raw));
    } catch {
      return null;
    }
  })();

  if (!scheduleFile) {
    fail("the saved transmission schedule could be read", `public/${SCHEDULE_FILE}`);
  } else {
    ok(
      "the saved transmission schedule could be read",
      `${scheduleFile.transmissions.length} transmissions, checked ${scheduleFile.lastVerifiedAt}`,
    );
  }

  /** What we want a real receiver to prove, taken from the collection. */
  const numbersChecks: Array<{ label: string; frequencyKHz: number; mode: string; zoom: number }> =
    [];

  for (const station of NUMBERS_STATIONS) {
    if (station.fixedFrequencyKHz !== null && station.fixedMode !== null) {
      numbersChecks.push({
        label: `${station.enigmaId} ${station.title}`,
        frequencyKHz: station.fixedFrequencyKHz,
        mode: station.fixedMode,
        zoom: station.zoom,
      });
      continue;
    }

    const next = scheduleFile
      ? nextTransmission(scheduleFile, station.calendarKey ?? "", Date.now())
      : null;
    if (!next) {
      fail(
        `${station.enigmaId} has a scheduled transmission we can tune to`,
        "the saved schedule holds no upcoming transmission for it",
      );
      continue;
    }
    numbersChecks.push({
      label: `${station.enigmaId} ${station.title} (scheduled ${next.startUtc})`,
      frequencyKHz: next.frequencyKHz,
      mode: next.modes[0] ?? "usb",
      zoom: station.zoom,
    });
  }

  if (numbersChecks.length > 0) {
    const { process: chromeProcess3, cdp } = await launchChrome({ port: 9457 });
    try {
      for (const check of numbersChecks) {
        const candidates = selectReceivers(receivers, check.frequencyKHz, {
          limit: RECEIVER_TRIES,
        });
        if (candidates.length === 0) {
          fail(
            `we could find a receiver for ${check.label}`,
            `nothing can serve ${check.frequencyKHz} kHz`,
          );
          continue;
        }

        let proved = false;
        for (const candidate of candidates) {
          const receiver = candidate.receiver;
          const url = buildTuningUrl(receiver, {
            frequencyKHz: check.frequencyKHz,
            mode: check.mode as "usb",
            zoom: check.zoom,
          });
          console.log(`\n  opening ${url}`);

          const navigationError = await navigateToReceiver(cdp, url);
          if (navigationError) {
            fail(
              `the receiver opened and tuned for ${check.label} (${receiver.url})`,
              `navigation failed: ${navigationError}`,
            );
            continue;
          }

          let state: PageState | null = null;
          try {
            state = await waitForTuning(cdp, check.frequencyKHz, 45_000);
          } catch {
            state = null;
          }

          if (!state || !state.frequency) {
            fail(
              `the receiver opened and tuned for ${check.label} (${receiver.url})`,
              "the page never showed a frequency",
            );
            continue;
          }

          const shown = Number.parseFloat(state.frequency);
          const mode = state.mode ? state.mode.toLowerCase() : "";
          const tuned = Math.abs(shown - check.frequencyKHz) < 1;
          const modeOk = mode === "" || mode === check.mode;

          if (tuned && modeOk) {
            ok(
              `the receiver opened and tuned for ${check.label} (${receiver.url})`,
              `page shows ${shown} kHz (${(shown / 1000).toFixed(3)} MHz), mode ${mode || "?"}`,
            );
            proved = true;
            break;
          }

          fail(
            `the receiver opened and tuned for ${check.label} (${receiver.url})`,
            `page shows ${shown} kHz, mode ${mode || "?"}, expected ${check.frequencyKHz} kHz / ${check.mode}`,
          );
        }
        if (!proved) {
          /* the failure was already reported above */
        }
      }
    } finally {
      chromeProcess3.kill("SIGKILL");
    }
  }

  console.log(
    process.exitCode ? "\nLive verification found a problem." : "\nLive verification passed.",
  );
}

await main();
