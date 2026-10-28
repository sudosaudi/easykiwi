/**
 * Audio transport verification.
 *
 *   npm run verify:audio
 *
 * This opens a real receiver in a real browser, with a URL built by the
 * application's own code, and reports what can be observed:
 *
 * - the page's dial frequency, mode and zoom (tuning evidence);
 * - the WebSocket handshake to the receiver's audio stream, and how many
 *   frames arrived (transport evidence);
 * - the receiver page's own audio state and how many samples it has
 *   received (transport evidence).
 *
 * What this does NOT establish: that a human can hear radio audio. A
 * headless browser has no loudspeaker, and the samples it receives are the
 * receiver's noise floor as much as they are a broadcast. Audible reception
 * is confirmed separately, by a listener, using the procedure in
 * docs/MVP_ACCEPTANCE.md.
 *
 * It also does not attempt to bypass the browser's autoplay rules, and it
 * never decodes or stores audio.
 */

import { buildTuningUrl } from "../src/core/kiwiUrl";
import { fetchDirectory } from "../src/core/directory";
import { normalizeDirectory } from "../src/core/normalize";
import { PRESETS } from "../src/core/presets";
import { selectReceivers } from "../src/core/select";
import { launchChrome, sleep } from "./lib/cdp.mjs";
import { openReceiver, readReceiverState } from "./lib/kiwi-page.mjs";

/** How many receivers we are willing to try before giving up. */
const RECEIVER_TRIES = 3;

let failures = 0;

function ok(label: string, detail = ""): void {
  console.log(`PASS  ${label}${detail ? `  - ${detail}` : ""}`);
}

function fail(label: string, detail = ""): void {
  console.log(`FAIL  ${label}${detail ? `  - ${detail}` : ""}`);
  failures += 1;
}

function note(label: string, detail = ""): void {
  console.log(`NOTE  ${label}${detail ? `  - ${detail}` : ""}`);
}

async function main(): Promise<void> {
  console.log("EasyKiwi audio transport verification\n");

  const preset = PRESETS.find((entry) => entry.id === "20m") ?? PRESETS[0];
  const download = await fetchDirectory();
  const { receivers } = normalizeDirectory(download.payload);
  const candidates = selectReceivers(receivers, preset.frequencyKHz, { limit: RECEIVER_TRIES });

  if (candidates.length === 0) {
    fail("a receiver could be found for the 20 m band");
    process.exitCode = 1;
    return;
  }

  const { process: chrome, cdp } = await launchChrome({ port: 9457 });

  /**
   * What the browser saw on the WebSockets.
   *
   * The DevTools Protocol names the socket in `webSocketCreated`; the
   * handshake and frame events only carry its request id, so the two are
   * joined through that id.
   */
  const socketUrls = new Map<string, string>();
  const sockets = new Map<string, { handshakes: number; frames: number; bytes: number }>();

  const socketFor = (requestId: string) => {
    const url = socketUrls.get(requestId) ?? requestId;
    if (!sockets.has(url)) sockets.set(url, { handshakes: 0, frames: 0, bytes: 0 });
    return sockets.get(url)!;
  };

  try {
    await cdp.send("Network.enable");
    cdp.on("Network.webSocketCreated", (params) => {
      const requestId = String(params.requestId ?? "");
      const url = String(params.url ?? "");
      socketUrls.set(requestId, url);
      if (!sockets.has(url)) sockets.set(url, { handshakes: 0, frames: 0, bytes: 0 });
    });
    cdp.on("Network.webSocketHandshakeResponseReceived", (params) => {
      socketFor(String(params.requestId ?? "")).handshakes += 1;
    });
    cdp.on("Network.webSocketFrameReceived", (params) => {
      const entry = socketFor(String(params.requestId ?? ""));
      entry.frames += 1;
      entry.bytes += String(params.response?.payloadData ?? "").length;
    });

    for (const candidate of candidates) {
      const receiver = candidate.receiver;
      const url = buildTuningUrl(receiver, {
        frequencyKHz: preset.frequencyKHz,
        mode: preset.mode,
        zoom: preset.zoom,
      });
      console.log(`\n  opening ${url}`);

      const state = await openReceiver(cdp, url, preset.frequencyKHz, 90_000, sleep);
      if (!state || !state.frequency) {
        fail(`the receiver opened and tuned (${receiver.url})`, "the page never showed a frequency");
        continue;
      }

      const shown = Number.parseFloat(state.frequency);
      if (Math.abs(shown - preset.frequencyKHz) < 1) {
        ok(
          `the receiver opened and tuned (${receiver.url})`,
          `page shows ${shown} kHz (${(shown / 1000).toFixed(3)} MHz), mode ${state.mode ?? "?"}, zoom ${state.zoom ?? "?"}`,
        );
      } else {
        fail(
          `the receiver opened and tuned (${receiver.url})`,
          `page shows ${shown} kHz, expected ${preset.frequencyKHz} kHz`,
        );
      }

      // Give the audio stream a moment, then read the counters again so we
      // can show that they are moving.
      const first = await readReceiverState(cdp);
      await sleep(6000);
      const second = await readReceiverState(cdp);

      const audioSocket = [...sockets.entries()].find(([key]) => key.includes("/SND"));
      if (audioSocket) {
        const [, stats] = audioSocket;
        if (stats.handshakes > 0) {
          ok("the audio WebSocket handshake succeeded", `${stats.handshakes} x 101 Switching Protocols`);
        } else {
          fail("the audio WebSocket handshake succeeded", "no handshake was recorded");
        }
        if (stats.frames > 0) {
          ok("audio frames arrived", `${stats.frames} frames`);
        } else {
          fail("audio frames arrived", "no frames were received");
        }
      } else {
        fail("the audio WebSocket was opened", "no /SND socket was seen");
      }

      if (second.audioRunning === true) {
        ok("the receiver page reports its audio as running");
      } else {
        fail("the receiver page reports its audio as running", `audioRunning=${String(second.audioRunning)}`);
      }

      if (
        first.samplesReceived !== null &&
        second.samplesReceived !== null &&
        second.samplesReceived > first.samplesReceived
      ) {
        ok(
          "the receiver page kept receiving samples",
          `${first.samplesReceived} then ${second.samplesReceived} samples`,
        );
      } else {
        note(
          "the receiver page kept receiving samples",
          `first=${String(first.samplesReceived)} second=${String(second.samplesReceived)}`,
        );
      }

      if (second.silenceCount === 0) {
        note(
          "the receiver page did not report digital silence",
          "the samples it received were not all zero - but that is the receiver's noise floor as much as a broadcast",
        );
      }

      note(
        "the receiver's own start button",
        second.startOverlay
          ? `present ("${second.startOverlayText}") - a normal browser may show this until you click it`
          : "not shown in headless Chrome, which handles autoplay differently from a normal browser",
      );

      break;
    }
  } finally {
    chrome.kill("SIGKILL");
  }

  console.log(
    "\nThese are transport and tuning measurements only. They do not establish that radio",
  );
  console.log(
    "audio is audible - that needs a listener, using docs/MVP_ACCEPTANCE.md.",
  );

  if (failures > 0) {
    process.exitCode = 1;
    console.log(`\n${failures} check(s) failed.`);
  } else {
    console.log("\nThe audio transport and the tuning both check out.");
  }
}

await main();
