/**
 * Turning a sentence into a listening request.
 *
 * This is a small deterministic parser: no API key, no network call, no
 * guessing. It only ever reports what the text actually supports.
 *
 * Rules that matter:
 *
 * - A frequency is only read when the text contains one in a recognised
 *   format ("14.2 MHz", "14200 kHz", "14200").
 * - "20 m" means the 20 metre amateur band, not 20 MHz.
 * - Words that match nothing are not turned into a choice. The result says
 *   "we did not understand that" and offers the choices instead.
 */

import { PRESETS, amateurBandFor, getPreset } from "./presets";
import { REGIONS, type Region } from "./regions";
import type { Mode } from "./types";

/** Words that ask for a receiver nobody else is using. */
const QUIET_WORDS = /\b(quiet|empty|nobody|no one|alone|uncrowded|undisturbed|calm)\b/;

/** Words that name a mode. */
const MODE_WORDS: Array<{ pattern: RegExp; mode: Mode }> = [
  { pattern: /\blsb\b|\blower sideband\b/, mode: "lsb" },
  { pattern: /\busb\b|\bupper sideband\b/, mode: "usb" },
  { pattern: /\bcw\b|\bmorse\b|\bmorse code\b/, mode: "cw" },
  { pattern: /\bsam\b|\bsuppressed carrier\b/, mode: "sam" },
  { pattern: /\bam\b|\bamplitude modulation\b/, mode: "am" },
  { pattern: /\bnbfm\b|\bnarrow band fm\b/, mode: "nbfm" },
];

/** What the parser understood. */
export interface ParsedRequest {
  /** The preset the request resolved to, when there is one. */
  presetId: string | null;
  /** A frequency the user gave in a recognised format, in kHz. */
  frequencyKHz: number | null;
  /** A mode the user named explicitly. */
  mode: Mode | null;
  /** A mode we would suggest for that frequency, when we know one. */
  suggestedMode: Mode | null;
  /** Prefer receivers that nobody is listening to. */
  preferQuiet: boolean;
  /** A region the user asked for. */
  region: Region | null;
  /** A sentence explaining what we understood. */
  explanation: string;
  /** Honest notes: what we had to assume, or what is missing. */
  notes: string[];
  /** What the visitor could do instead. */
  suggestions: string[];
}

/** An empty result: we understood nothing. */
function unknownRequest(input: string): ParsedRequest {
  return {
    presetId: null,
    frequencyKHz: null,
    mode: null,
    suggestedMode: null,
    preferQuiet: false,
    region: null,
    explanation: `We could not turn "${input.trim()}" into a listening choice.`,
    notes: ["We never guess a frequency. Pick one of the choices below instead."],
    suggestions: PRESETS.slice(0, 4).map((preset) => preset.title),
  };
}

/** Lower case, without punctuation that would hide a number. */
function normalise(input: string): string {
  return ` ${input
    .toLowerCase()
    .replace(/[,;!?()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
}

/**
 * A frequency written in a recognised form.
 *
 * "14200", "14200 khz", "14.2 mhz" and "14,200 kHz" are all frequencies.
 * "20m" is not - that is a band name, handled separately.
 */
export function readFrequency(text: string): number | null {
  const match = /(\d+(?:[.,]\d+)?)\s*(khz|kilohertz|mhz|megahertz|hz)?/.exec(text);
  if (!match) return null;

  // A number followed by "m" or "metres" is a band name, not a frequency.
  const after = text.slice(match.index + match[0].length, match.index + match[0].length + 8);
  if (!match[2] && /^\s*(m\b|met(?:er|re)s?\b)/i.test(after)) return null;

  const value = Number.parseFloat((match[1] ?? "").replace(",", "."));
  if (!Number.isFinite(value)) return null;

  const unit = (match[2] ?? "").toLowerCase();
  if (unit === "mhz" || unit === "megahertz") return value * 1000;
  if (unit === "khz" || unit === "kilohertz") return value;
  if (unit === "hz") return value / 1000;

  // No unit at all. The directory and the KiwiSDR URL both work in kHz, but a
  // bare four-digit number is far more likely to be a kHz frequency.
  if (value >= 100) return value;
  // A small bare number is ambiguous - treat it as MHz, which is how people
  // say "14.2".
  return value * 1000;
}

/** Band names we can turn into a preset. */
const BAND_PRESETS: Array<{ pattern: RegExp; presetId: string }> = [
  { pattern: /\b20\s*(?:m\b|met(?:er|re)s?\b)/, presetId: "20m" },
  { pattern: /\b40\s*(?:m\b|met(?:er|re)s?\b)/, presetId: "40m" },
  { pattern: /\b80\s*(?:m\b|met(?:er|re)s?\b)/, presetId: "40m" },
  { pattern: /\b30\s*(?:m\b|met(?:er|re)s?\b)/, presetId: "20m" },
  { pattern: /\b15\s*(?:m\b|met(?:er|re)s?\b)/, presetId: "20m" },
  { pattern: /\b17\s*(?:m\b|met(?:er|re)s?\b)/, presetId: "20m" },
  { pattern: /\b10\s*(?:m\b|met(?:er|re)s?\b)/, presetId: "20m" },
];

/** Phrases that name one of our presets. */
const PHRASE_PRESETS: Array<{ pattern: RegExp; presetId: string; note?: string }> = [
  { pattern: /\bft8\b/, presetId: "ft8-20" },
  { pattern: /\bft-?8\b/, presetId: "ft8-20" },
  { pattern: /\bwspr\b/, presetId: "ft8-20", note: "We do not offer a WSPR preset yet; FT8 on 20 m is the closest thing." },
  { pattern: /\btime signal\b|\btime signals\b|\bwwv\b/, presetId: "wwv-10" },
  { pattern: /\bmorse\b|\bmorse code\b|\bcw\b/, presetId: "cw-20m" },
  {
    pattern: /\bshortwave broadcast\b|\bshortwave broadcasts\b|\bam broadcast\b|\bbroadcasts?\b/,
    presetId: "am-shortwave",
  },
  { pattern: /\bamateur\b|\bham radio\b/, presetId: "20m" },
  { pattern: /\bshortwave\b/, presetId: "am-shortwave" },
];

/**
 * Parse a request.
 *
 * The result always says what was understood. Nothing is invented: when the
 * text does not support a choice, the preset stays null and the suggestions
 * are filled in.
 */
export function parseRequest(input: string): ParsedRequest {
  const trimmed = input.trim();
  if (trimmed === "") return unknownRequest(input);

  const text = normalise(trimmed);
  const notes: string[] = [];

  // 1. A region, if the text asks for one.
  const region = REGIONS.find((candidate) => candidate.patterns.some((p) => p.test(text))) ?? null;

  // 2. A quiet preference.
  const preferQuiet = QUIET_WORDS.test(text);

  // 3. A mode, if the text names one.
  let mode: Mode | null = null;
  for (const entry of MODE_WORDS) {
    if (entry.pattern.test(text)) {
      mode = entry.mode;
      break;
    }
  }

  // 4. A band name ("20 metres", "40m").
  const band = BAND_PRESETS.find((entry) => entry.pattern.test(text));
  if (band) {
    const preset = getPreset(band.presetId);
    if (preset) {
      if (band.presetId === "40m" && /\b80\s*(?:m\b|met(?:er|re)s?\b)/.test(text)) {
        notes.push("We do not offer the 80 m band yet, so we picked the 40 m band.");
      }
      return {
        presetId: preset.id,
        frequencyKHz: preset.frequencyKHz,
        mode: mode ?? preset.mode,
        suggestedMode: preset.mode,
        preferQuiet,
        region,
        explanation: `That is the ${preset.title.toLowerCase()}.`,
        notes,
        suggestions: [],
      };
    }
  }

  // 5. A phrase that names one of our choices.
  const phrase = PHRASE_PRESETS.find((entry) => entry.pattern.test(text));
  if (phrase) {
    const preset = getPreset(phrase.presetId);
    if (preset) {
      if (phrase.note) notes.push(phrase.note);
      return {
        presetId: preset.id,
        frequencyKHz: preset.frequencyKHz,
        mode: mode ?? preset.mode,
        suggestedMode: preset.mode,
        preferQuiet,
        region,
        explanation: `We read that as ${preset.title.toLowerCase()}.`,
        notes,
        suggestions: [],
      };
    }
  }

  // 6. A frequency the user wrote.
  const frequency = readFrequency(text);
  if (frequency !== null && frequency >= 10 && frequency <= 130_000) {
    const exact = PRESETS.find((preset) => Math.abs(preset.frequencyKHz - frequency) < 1);
    if (exact) {
      return {
        presetId: exact.id,
        frequencyKHz: exact.frequencyKHz,
        mode: mode ?? exact.mode,
        suggestedMode: exact.mode,
        preferQuiet,
        region,
        explanation: `${(frequency / 1000).toFixed(3)} MHz is the frequency we use for ${exact.title.toLowerCase()}.`,
        notes,
        suggestions: [],
      };
    }

    // A real frequency, but not one of our presets. We keep the frequency the
    // visitor asked for and offer a mode, rather than quietly swapping in a
    // preset of our own.
    const band = amateurBandFor(frequency);
    return {
      presetId: null,
      frequencyKHz: frequency,
      mode,
      suggestedMode: band?.mode ?? null,
      preferQuiet,
      region,
      explanation: `We will tune to ${(frequency / 1000).toFixed(3)} MHz.`,
      notes: mode
        ? band
          ? [`That frequency is in the amateur ${band.label} band, which normally uses ${band.mode.toUpperCase()}.`]
          : []
        : ["We do not know which mode you want, so we will ask you."],
      suggestions: mode ? [] : ["AM", "USB", "LSB", "CW"],
    };
  }

  // 7. "A quiet receiver" - the request is about the receiver, not the band.
  //    We fall back to our friendliest all-round band, but we say so.
  const wantsReceiver = /\breceivers?\b|\bkiwi(?:sdr)?\b/.test(text);
  if (preferQuiet && wantsReceiver) {
    const preset = getPreset("20m");
    if (preset) {
      notes.push(
        "You did not name a band, so we chose 20 m - the friendliest all-round band - and we will favour receivers nobody else is using.",
      );
      return {
        presetId: preset.id,
        frequencyKHz: preset.frequencyKHz,
        mode: preset.mode,
        suggestedMode: preset.mode,
        preferQuiet,
        region,
        explanation: "We will find a quiet receiver on the 20 m band.",
        notes,
        suggestions: [],
      };
    }
  }

  // 8. Nothing we can act on.
  const unknown = unknownRequest(trimmed);
  return {
    ...unknown,
    preferQuiet,
    region,
    notes: [
      ...unknown.notes,
      ...(region ? [`We did note that you asked for ${region.label}.`] : []),
    ],
    suggestions: region ? unknown.suggestions : unknown.suggestions,
  };
}
