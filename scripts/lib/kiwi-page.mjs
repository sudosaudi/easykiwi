/**
 * Helpers for looking at a KiwiSDR receiver in a real browser.
 *
 * These are used by the verification scripts. They only observe what the
 * receiver's own page already does - they do not receive, decode or relay
 * audio, and they do not change how the page behaves.
 */

/** What the receiver's page reports about itself. */
export async function readReceiverState(cdp) {
  return cdp.eval(`(() => {
    const input = document.getElementById('id-freq-input');
    const overlay = document.getElementById('id-play-button-container');
    return {
      frequency: input ? input.value : null,
      mode: typeof window.cur_mode === 'string' ? window.cur_mode : null,
      zoom: typeof window.zoom_level === 'number' ? window.zoom_level : null,
      audioRunning: typeof window.audio_running === 'boolean' ? window.audio_running : null,
      silenceCount: typeof window.audio_silence_count === 'number' ? window.audio_silence_count : null,
      samplesReceived: typeof window.audio_stat_total_input_size === 'number'
        ? window.audio_stat_total_input_size
        : null,
      startOverlay: !!overlay,
      startOverlayText: overlay ? overlay.innerText.replace(/\\s+/g, ' ').trim().slice(0, 60) : null,
      title: document.title,
      url: location.href,
    };
  })()`);
}

/** Open a receiver and wait until it shows the frequency we asked for. */
export async function openReceiver(cdp, url, expectedKHz, timeoutMs = 90000, sleep) {
  await cdp.send("Page.navigate", { url });

  const deadline = Date.now() + timeoutMs;
  let state = null;

  while (Date.now() < deadline) {
    await sleep(2000);
    try {
      state = await readReceiverState(cdp);
    } catch {
      continue;
    }
    const shown = state.frequency ? Number.parseFloat(state.frequency) : Number.NaN;
    if (Number.isFinite(shown) && Math.abs(shown - expectedKHz) < 1) {
      return state;
    }
  }

  return state;
}
