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
 * - A number glued to letters is part of a name, not a frequency. "UVB-76" is
 *   a station, and "V32" is a station - neither is 76 MHz or 32 MHz.
 * - "20 m" means the 20 metre amateur band, and it leads to that band's own
 *   frequency. Morse code on a band leads to the Morse part of that band.
 * - Words that match nothing are not turned into a choice. The result says
 *   "we did not understand that" and offers the choices instead.
 */

import {
  AMATEUR_BANDS,
  amateurBandByMetres,
  amateurBandFor,
  bandCentreKHz,
  CW_OFFSET_KHZ,
  getPreset,
  PRESETS,
} from "./presets";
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

/**
 * The shortwave band, in kHz.
 *
 * A bare number with no unit is ambiguous - it could be kHz or MHz - so we
 * only accept one that lands inside the band shortwave receivers cover. A
 * number with a unit is taken at face value.
 */
const SHORTWAVE_MIN_KHZ = 3000;
const SHORTWAVE_MAX_KHZ = 30_000;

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
  /** True when the request names the Numbers & Mystery collection. */
  collection: boolean;
  /** The station in the collection the user named, when they named one. */
  stationId: string | null;
  /**
   * A name for the request, when it is not one of our presets.
   *
   * A visitor who asks for the 15 m band gets "15 m amateur band" as the
   * heading, not "21.225 MHz".
   */
  title: string | null;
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
    collection: false,
    stationId: null,
    title: null,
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
 *
 * Two things are deliberately *not* frequencies:
 *
 * - a number glued to letters or a hyphen, because it is part of a name
 *   ("UVB-76", "V32");
 * - a bare number with no unit that does not land in the shortwave band,
 *   because there is no honest way to read it.
 */
export function readFrequency(text: string): number | null {
  const pattern = /(\d+(?:[.,]\d+)?)\s*(khz|kilohertz|mhz|megahertz|hz)?/g;

  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    const raw = match[0];
    const before = text.slice(0, index);

    // A number stuck to letters or a hyphen belongs to a name: "uvb-76",
    // "v32", "e11". Those are stations, not frequencies.
    if (/[0-9a-z-]$/.test(before)) continue;

    const after = text.slice(index + raw.length, index + raw.length + 8);

    // A number followed by "m" or "metres" is a band name, not a frequency.
    if (!match[2] && /^\s*(m\b|met(?:er|re)s?\b)/i.test(after)) continue;

    const value = Number.parseFloat((match[1] ?? "").replace(",", "."));
    if (!Number.isFinite(value)) continue;

    const unit = (match[2] ?? "").toLowerCase();

    if (unit === "mhz" || unit === "megahertz") return value * 1000;
    if (unit === "khz" || unit === "kilohertz") return value;
    if (unit === "hz") return value / 1000;

    // No unit at all. The directory and the KiwiSDR URL both work in kHz,
    // but a bare four-digit number is far more likely to be a kHz frequency.
    const kHz = value >= 100 ? value : value * 1000;

    // With no unit there is no way to be sure, so we only accept it when it
    // lands where a shortwave receiver would actually be listening.
    if (kHz < SHORTWAVE_MIN_KHZ || kHz > SHORTWAVE_MAX_KHZ) continue;

    return kHz;
  }

  return null;
}

/**
 * The amateur band names people use.
 *
 * Each one has to lead to its own band. "15 metres" is 21 MHz, not 14 MHz.
 */
const BAND_NAMES: Array<{ pattern: RegExp; metres: number }> = [
  { pattern: /\b80\s*(?:m\b|met(?:er|re)s?\b)/, metres: 80 },
  { pattern: /\b40\s*(?:m\b|met(?:er|re)s?\b)/, metres: 40 },
  { pattern: /\b30\s*(?:m\b|met(?:er|re)s?\b)/, metres: 30 },
  { pattern: /\b20\s*(?:m\b|met(?:er|re)s?\b)/, metres: 20 },
  { pattern: /\b17\s*(?:m\b|met(?:er|re)s?\b)/, metres: 17 },
  { pattern: /\b15\s*(?:m\b|met(?:er|re)s?\b)/, metres: 15 },
  { pattern: /\b10\s*(?:m\b|met(?:er|re)s?\b)/, metres: 10 },
];

/**
 * The listening choice that sits on a given amateur band, where we have one.
 *
 * The 20 m and 40 m choices use a well-known frequency on their band; the
 * other bands have no choice of their own yet, so the middle of the band is
 * used instead.
 */
const BAND_PRESET: Record<number, string> = { 20: "20m", 40: "40m" };

/**
 * The Numbers & Mystery collection, and the stations in it.
 *
 * The collection is a place a visitor can be sent to, so a request that
 * names it opens it rather than being refused.
 */
const COLLECTION_PHRASES: Array<{ pattern: RegExp; stationId: string | null }> = [
  { pattern: /\bnumbers\s*(?:and|&)\s*mystery\b/, stationId: null },
  { pattern: /\bnumbers\s*stations?\b/, stationId: null },
  { pattern: /\bthe\s*numbers\b/, stationId: null },
  { pattern: /\bmystery\b/, stationId: null },
  { pattern: /\bthe\s*buzzer\b|\bbuzzer\b/, stationId: "buzzer" },
  { pattern: /\buvb[\s-]?76\b|\bs28\b/, stationId: "buzzer" },
  { pattern: /\bv32\b/, stationId: "v32" },
  { pattern: /\be11\b|\boblique\b/, stationId: "e11" },
  { pattern: /\bv13\b|\bnew\s*star\b/, stationId: "v13" },
  { pattern: /\bm12\b/, stationId: "m12" },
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

  // 4. The Numbers & Mystery collection, or one of its stations.
  const collection = COLLECTION_PHRASES.find((entry) => entry.pattern.test(text));
  if (collection) {
    return {
      presetId: null,
      frequencyKHz: null,
      mode,
      suggestedMode: null,
      preferQuiet,
      region,
      collection: true,
      stationId: collection.stationId,
      title: null,
      explanation: collection.stationId
        ? "That is one of the Numbers & Mystery stations."
        : "That is the Numbers & Mystery collection.",
      notes: [],
      suggestions: [],
    };
  }

  // 5. A band name ("20 metres", "40m").
  const bandName = BAND_NAMES.find((entry) => entry.pattern.test(text));
  if (bandName) {
    const band = amateurBandByMetres(bandName.metres);
    if (band) {
      // Morse on a band means the Morse part of that band, which is at the
      // bottom of it.
      if (mode === "cw") {
        const frequencyKHz = band.minKHz + CW_OFFSET_KHZ;
        const preset = PRESETS.find(
          (entry) => entry.frequencyKHz === frequencyKHz && entry.mode === "cw",
        );
        if (preset) {
          return {
            presetId: preset.id,
            frequencyKHz: preset.frequencyKHz,
            mode: preset.mode,
            suggestedMode: preset.mode,
            preferQuiet,
            region,
            collection: false,
            stationId: null,
            title: null,
            explanation: `That is the ${band.label} band in Morse code.`,
            notes,
            suggestions: [],
          };
        }
        return {
          presetId: null,
          frequencyKHz,
          mode: "cw",
          suggestedMode: "cw",
          preferQuiet,
          region,
          collection: false,
          stationId: null,
          title: `${band.label} amateur band (Morse code)`,
          explanation: `We will tune to ${(frequencyKHz / 1000).toFixed(3)} MHz, where Morse code sits on the ${band.label} band.`,
          notes: ["Morse code is at the bottom of the band, in a very narrow slice of it."],
          suggestions: [],
        };
      }

      // A band we have a listening choice for.
      const presetId = BAND_PRESET[band.metres];
      const preset = presetId ? getPreset(presetId) : undefined;
      if (preset) {
        return {
          presetId: preset.id,
          frequencyKHz: preset.frequencyKHz,
          mode: mode ?? preset.mode,
          suggestedMode: preset.mode,
          preferQuiet,
          region,
          collection: false,
          stationId: null,
          title: null,
          explanation: `That is the ${preset.title.toLowerCase()}.`,
          notes,
          suggestions: [],
        };
      }

      // A band we do not have a choice for: the middle of that band, in the
      // mode that band uses.
      const frequencyKHz = bandCentreKHz(band);
      const chosenMode = mode ?? band.mode;
      return {
        presetId: null,
        frequencyKHz,
        mode: chosenMode,
        suggestedMode: band.mode,
        preferQuiet,
        region,
        collection: false,
        stationId: null,
        title: `${band.label} amateur band`,
        explanation: `The ${band.label} band runs from ${(band.minKHz / 1000).toFixed(3)} to ${(band.maxKHz / 1000).toFixed(3)} MHz. We will tune to ${(frequencyKHz / 1000).toFixed(3)} MHz in ${chosenMode.toUpperCase()}.`,
        notes: [
          "We do not have a listening choice for this band yet, so we tune to the middle of it. You can move the frequency on the receiver's own page.",
        ],
        suggestions: [],
      };
    }
  }

  // 6. A phrase that names one of our choices.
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
        collection: false,
        stationId: null,
        title: null,
        explanation: `We read that as ${preset.title.toLowerCase()}.`,
        notes,
        suggestions: [],
      };
    }
  }

  // 7. A frequency the user wrote.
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
        collection: false,
        stationId: null,
        title: null,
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
      collection: false,
      stationId: null,
      title: band ? `${band.label} amateur band` : null,
      explanation: `We will tune to ${(frequency / 1000).toFixed(3)} MHz.`,
      notes: mode
        ? band
          ? [`That frequency is in the amateur ${band.label} band, which normally uses ${band.mode.toUpperCase()}.`]
          : []
        : ["We do not know which mode you want, so we will ask you."],
      suggestions: mode ? [] : ["AM", "USB", "LSB", "CW"],
    };
  }

  // 8. "A quiet receiver" - the request is about the receiver, not the band.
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
        collection: false,
        stationId: null,
        title: null,
        explanation: "We will find a quiet receiver on the 20 m band.",
        notes,
        suggestions: [],
      };
    }
  }

  // 9. Nothing we can act on.
  const unknown = unknownRequest(trimmed);
  return {
    ...unknown,
    preferQuiet,
    region,
    notes: [
      ...unknown.notes,
      ...(region ? [`We did note that you asked for ${region.label}.`] : []),
    ],
  };
}

/** The amateur bands, re-exported so the interface can describe them. */
export { AMATEUR_BANDS };
