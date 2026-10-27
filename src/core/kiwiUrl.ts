/**
 * Building the URL that opens a KiwiSDR receiver already tuned.
 *
 * The grammar below was taken from the KiwiSDR front-end itself, not guessed.
 * The deployed front-end (`kiwisdr.min.js`, served by every receiver) parses
 * the `f` parameter with:
 *
 *   parse_freq_pb_mode_zoom(s) ->
 *     /([0-9.,kM]*)([\/:][-0-9.,k]*)?([^z]*)?z?([0-9]*)/
 *
 *   group 1  dial frequency in kHz ("k"/"M" suffixes may be used)
 *   group 2  optional passband ("/width" or ":centre offset")
 *   group 3  optional mode - anything that does not contain a "z"
 *   group 4  optional zoom level, written after a "z"
 *
 * The visible span of the receiver is `bandwidth / 2^zoom`.
 *
 * Other parameters we know exist: `pbw`, `pb`, `pbc`, `z`, `sp`/`spec`,
 * `vol`, `mute`, `wf`, `ext`, `keys`. We use `f`, `sp` and `ext` only.
 */

/** The lowest zoom level the front-end accepts. */
export const MIN_ZOOM = 0;

/** The highest zoom level we ever ask for. */
export const MAX_ZOOM = 14;

/**
 * The zoom level at which a receiver refuses the request.
 *
 * `zoom_step(ABS, z)` ignores any zoom above the receiver's own `zoom_cap`,
 * so asking for more than the receiver supports silently does nothing. Our
 * presets stay at 11 or below, which every HF receiver accepts.
 */
export const SAFE_MAX_ZOOM = 11;

/** A mode the front-end understands. */
export type TuningMode = "am" | "sam" | "lsb" | "usb" | "cw" | "nbfm" | "iq";

export interface TuningOptions {
  /** Dial frequency in kHz. */
  frequencyKHz: number;
  /** Reception mode. */
  mode: TuningMode;
  /** Absolute zoom level. */
  zoom: number;
  /** KiwiSDR extension to open, e.g. "ft8". */
  extension?: string | undefined;
  /**
   * Open the RF spectrum view as well as the waterfall.
   *
   * The spectrum panel is the familiar "signal strength against frequency"
   * picture, which makes it obvious where a signal sits.
   */
  spectrum?: boolean;
}

/** Clamp a zoom level into the range the front-end accepts. */
export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return MIN_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom)));
}

/**
 * Build the `f` parameter value: `<frequency><mode>z<zoom>`.
 *
 * The mode must not contain a "z" - the front-end uses "z" as the zoom
 * marker - so we refuse to produce one.
 */
export function buildTuningParam(options: TuningOptions): string {
  const frequency = Math.round(options.frequencyKHz * 100) / 100;
  if (!Number.isFinite(frequency) || frequency <= 0) {
    throw new Error("A tuning frequency is required.");
  }

  const mode = options.mode.toLowerCase();
  if (mode.includes("z")) {
    throw new Error(`"${options.mode}" is not a usable mode: it contains the zoom marker "z".`);
  }

  return `${frequency}${mode}z${clampZoom(options.zoom)}`;
}

/** The receiver part of a tuning URL: everything before the query string. */
export interface TuningTarget {
  /** Base URL of the receiver, e.g. "http://host:8073". */
  url: string;
}

/**
 * Build the full URL that opens a receiver already tuned to the request.
 *
 * We deliberately do not send `keys=yyy`. It replays the "y" shortcut, which
 * hides the top and band toolbars - and the top toolbar is where the receiver
 * shows the frequency it is tuned to. A beginner should see that.
 */
export function buildTuningUrl(target: TuningTarget, options: TuningOptions): string {
  const base = target.url.replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(base)) {
    throw new Error(`"${target.url}" is not a usable receiver address.`);
  }

  const params = [`f=${buildTuningParam(options)}`];
  if (options.spectrum !== false) params.push("sp");
  if (options.extension) params.push(`ext=${encodeURIComponent(options.extension)}`);

  return `${base}/?${params.join("&")}`;
}

/** What the upstream front-end makes of an `f` parameter. */
export interface ParsedTuningParam {
  /** Dial frequency in kHz, or null when the value has no usable number. */
  frequencyKHz: number | null;
  /** The passband part, e.g. "/250" or ":100". */
  passband: string | null;
  /** The mode, e.g. "usb". */
  mode: string | null;
  /** The zoom level. */
  zoom: number | null;
}

/**
 * A faithful re-implementation of the upstream parser.
 *
 * This exists so the tests can prove that the URLs we generate are read back
 * exactly as intended by the code that will actually open them. It mirrors
 * `parse_freq_pb_mode_zoom` and `String.prototype.parseFloatWithUnits` from
 * the front-end, including the detail that only an "M" suffix is honoured in
 * the `f` parameter.
 */
export function parseTuningParam(value: string): ParsedTuningParam {
  const source = value.replace(/ /g, "");
  const match = /([0-9.,kM]*)([/:][-0-9.,k]*)?([^z]*)?z?([0-9]*)/.exec(source);
  if (!match) {
    return { frequencyKHz: null, passband: null, mode: null, zoom: null };
  }

  const rawFrequency = match[1] ?? "";
  let frequencyKHz: number | null = null;
  if (rawFrequency !== "") {
    // Upstream: parseFloatWithUnits('M', 1e-3) - only the "M" suffix is
    // allowed here, and it multiplies by 1e6 and then by 1e-3.
    const parsed = Number.parseFloat(rawFrequency.replace(",", "."));
    if (!Number.isNaN(parsed)) {
      frequencyKHz = /([-0-9.]*M)/.test(rawFrequency) ? parsed * 1e6 * 1e-3 : parsed;
    }
  }

  const passband = match[2] ?? null;
  const mode = match[3] ?? "";
  const zoomText = match[4] ?? "";

  return {
    frequencyKHz,
    passband,
    mode: mode === "" ? null : mode,
    zoom: zoomText === "" ? null : Number.parseInt(zoomText, 10),
  };
}
