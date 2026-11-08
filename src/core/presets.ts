/**
 * The listening choices EasyKiwi offers.
 *
 * Every preset here is something that is *always* there:
 *
 * - amateur bands carry traffic whenever the band is open (day or night),
 * - the WWV time signal runs continuously, all year,
 * - FT8 is transmitted continuously by thousands of stations.
 *
 * We deliberately do not name shortwave broadcasters. Their frequencies change
 * with the broadcast season, so naming one would mean publishing something we
 * cannot keep true. The AM shortwave preset therefore points at the band and
 * explains how to sweep it.
 *
 * Frequencies follow the amateur band plan (ITU/ARRL) and the NIST time-signal
 * allocation. Modes follow the standard sideband convention: LSB below 10 MHz,
 * USB above it.
 */

import type { Mode } from "./types";

export type PresetCategory = "amateur" | "broadcast" | "digital";

export interface Preset {
  id: string;
  /** The name shown on the choice card. */
  title: string;
  /** One short line under the title. */
  summary: string;
  category: PresetCategory;
  /** Dial frequency in kHz - exactly what goes into the KiwiSDR URL. */
  frequencyKHz: number;
  /** Reception mode. */
  mode: Mode;
  /**
   * Absolute KiwiSDR zoom level. The visible span is bandwidth / 2^zoom, so
   * with the usual 30 MHz bandwidth: z9 = 59 kHz, z10 = 29 kHz, z11 = 15 kHz.
   * We stay at or below 11 because a receiver refuses a zoom above its own
   * `zoom_cap`.
   */
  zoom: number;
  /** The band the frequency belongs to, for display. */
  bandLabel: string;
  /** Lowest frequency of the band, in kHz. */
  bandMinKHz: number;
  /** Highest frequency of the band, in kHz. */
  bandMaxKHz: number;
  /** What a beginner will probably hear. */
  whatYouHear: string;
  /** Why this mode is used the way it is. */
  whyThisMode: string;
  /** One practical tip. */
  goodToKnow: string;
  /** KiwiSDR extension to open, when the receiver has it. */
  extension?: string;
  /** A stable, factual reference to read more. */
  learnMore?: { label: string; href: string };
}

export const CATEGORY_INFO: Record<PresetCategory, { title: string; blurb: string }> = {
  amateur: {
    title: "Amateur radio",
    blurb: "Ordinary people talking to each other across the world. The friendliest place to start.",
  },
  broadcast: {
    title: "Shortwave and time signals",
    blurb: "Whole programmes from around the world, and the clock signals that keep radio stations in step.",
  },
  digital: {
    title: "Digital modes",
    blurb: "Machines talking in code. Some receivers turn the signals into readable text.",
  },
};

export const PRESETS: Preset[] = [
  {
    id: "20m",
    title: "20 m amateur band",
    summary: "People talking, often in many languages - the band we would start on.",
    category: "amateur",
    frequencyKHz: 14200,
    mode: "usb",
    zoom: 10,
    bandLabel: "14.000 - 14.350 MHz",
    bandMinKHz: 14000,
    bandMaxKHz: 14350,
    whatYouHear:
      "People talking, often in languages you do not know. During the day the band often carries long-distance contacts from other continents; in the evening it is usually busier, with more stations close by.",
    whyThisMode:
      "Above 10 MHz amateur stations use the upper sideband (USB). That is the convention, so USB is what you will hear everywhere else on the band too.",
    goodToKnow:
      "There is usually somebody on the band at any hour. If it sounds quiet, move a few kilohertz up - a station may only be 5 kHz away.",
    learnMore: { label: "20 m band (Wikipedia)", href: "https://en.wikipedia.org/wiki/20-meter_band" },
  },
  {
    id: "40m",
    title: "40 m amateur band",
    summary: "Often busy, especially in the evening. Deep, slow voices.",
    category: "amateur",
    frequencyKHz: 7200,
    mode: "lsb",
    zoom: 9,
    bandLabel: "7.000 - 7.300 MHz",
    bandMinKHz: 7000,
    bandMaxKHz: 7300,
    whatYouHear:
      "Overlapping conversations. This band is low down, so after dark its signals travel much further, and you may hear stations that are far away.",
    whyThisMode:
      "Below 10 MHz amateur stations use the lower sideband (LSB). Voices sound deeper and slower than on 20 m, which is normal, not a fault.",
    goodToKnow:
      "40 m is at its best in the evening and at night, when signals skip much further than they do in daylight.",
    learnMore: { label: "40 m band (Wikipedia)", href: "https://en.wikipedia.org/wiki/40-meter_band" },
  },
  {
    id: "wwv-10",
    title: "WWV time signal (10 MHz)",
    summary: "A US government time signal: a steady tone with a one-second gap on the minute, all year round.",
    category: "broadcast",
    frequencyKHz: 10000,
    mode: "am",
    zoom: 10,
    bandLabel: "10.000 MHz",
    bandMinKHz: 10000,
    bandMaxKHz: 10000,
    whatYouHear:
      "A steady tone that stops for one second on the exact minute, followed by a voice announcing the time.",
    whyThisMode:
      "The time signal is an AM broadcast, so an ordinary AM receiver can hear it. The same signal is also broadcast on 15 MHz, which we do not offer yet.",
    goodToKnow:
      "WWV transmits continuously, all year, so there is always something to listen to on this frequency. If you hear the tone clearly, the receiver you are listening through is working well.",
    learnMore: {
      label: "WWV broadcast schedule (NIST)",
      href: "https://www.nist.gov/pml/time-and-frequency-division/time-distribution/radio-broadcasts",
    },
  },
  {
    id: "am-shortwave",
    title: "Shortwave broadcasts (AM)",
    summary: "News, music and talk from stations around the world, like an old-fashioned radio.",
    category: "broadcast",
    frequencyKHz: 6000,
    mode: "am",
    zoom: 7,
    bandLabel: "3 - 30 MHz (starting at 6 MHz)",
    bandMinKHz: 3000,
    bandMaxKHz: 30000,
    whatYouHear:
      "Whole programmes in one language, with the deep, slightly muffled sound of AM. The band is shared with amateur radio, so Morse code and other signals can appear between the stations.",
    whyThisMode:
      "Shortwave broadcasters transmit in AM so that cheap, ordinary radios can receive them. Stations sit about 9 kHz apart.",
    goodToKnow:
      "Broadcasters change frequency with the seasons, which is why we do not name one here. Start at 6 MHz and listen for a minute or two; if you hear a station, note the frequency and step up a little.",
    learnMore: {
      label: "Shortwave broadcast band (Wikipedia)",
      href: "https://en.wikipedia.org/wiki/Shortwave_broadcast_band",
    },
  },
  {
    id: "cw-20m",
    title: "Morse code on 20 m",
    summary: "A steady tapping sound - the oldest digital mode still in daily use.",
    category: "amateur",
    frequencyKHz: 14020,
    mode: "cw",
    zoom: 11,
    bandLabel: "14.000 - 14.350 MHz",
    bandMinKHz: 14000,
    bandMaxKHz: 14350,
    whatYouHear:
      "Slow, rhythmic tapping. Each burst is a call sign and a location, sent over and over. You do not need to read it - listening to the rhythm is already the fun part.",
    whyThisMode:
      "Morse code (CW) uses a very narrow channel, so a weak signal that would be lost in voice still gets through. It is also the mode most receivers decode automatically.",
    goodToKnow:
      "CW activity sits low in the band, usually between 14.000 and 14.050 MHz. If the spot you are on is quiet, slide down a little.",
    learnMore: { label: "Morse code (Wikipedia)", href: "https://en.wikipedia.org/wiki/Morse_code" },
  },
  {
    id: "ft8-20",
    title: "FT8 on 20 m",
    summary: "Very short digital bursts - you see them on the waterfall, and some receivers decode them into text.",
    category: "digital",
    frequencyKHz: 14074,
    mode: "usb",
    zoom: 11,
    bandLabel: "14.074 - 14.076 MHz",
    bandMinKHz: 14000,
    bandMaxKHz: 14350,
    extension: "ft8",
    whatYouHear:
      "On the waterfall you will see thin vertical lines. Each one is a station sending its call sign and grid square every 15 seconds. Receivers with the FT8 extension decode them into text.",
    whyThisMode:
      "FT8 sends a whole message in a couple of seconds, which means it gets through where voice would not. It uses USB, right in the middle of the 20 m band.",
    goodToKnow:
      "Give it half a minute on one frequency - the first burst often decodes. If no decoder panel appears, that receiver does not have the FT8 extension installed; the audio still works.",
    learnMore: { label: "What is FT8? (WSJT-X)", href: "https://www.wsjtx.org/wsjtx-ft8/" },
  },
];

/**
 * The amateur bands, with the sideband each one uses.
 *
 * These are the international band plan: LSB below 10 MHz, USB above it.
 * We use them to suggest a mode when a visitor gives us a frequency but not
 * a mode.
 *
 * The `metres` field is the name people actually use - "15 metres", "15m".
 * The parser needs it, because a band name has to lead to that band's own
 * frequency and not to some other band's.
 */
export const AMATEUR_BANDS: Array<{
  label: string;
  /** The band name in metres: 80, 40, 30, 20, 17, 15, 10. */
  metres: number;
  minKHz: number;
  maxKHz: number;
  mode: Mode;
}> = [
  { label: "80 m", metres: 80, minKHz: 3500, maxKHz: 4000, mode: "lsb" },
  { label: "40 m", metres: 40, minKHz: 7000, maxKHz: 7300, mode: "lsb" },
  { label: "30 m", metres: 30, minKHz: 10100, maxKHz: 10150, mode: "lsb" },
  { label: "20 m", metres: 20, minKHz: 14000, maxKHz: 14350, mode: "usb" },
  { label: "17 m", metres: 17, minKHz: 18068, maxKHz: 18168, mode: "usb" },
  { label: "15 m", metres: 15, minKHz: 21000, maxKHz: 21450, mode: "usb" },
  { label: "10 m", metres: 10, minKHz: 28000, maxKHz: 29700, mode: "usb" },
];

/**
 * Where Morse code sits in an amateur band.
 *
 * The convention on the high-frequency bands is that CW occupies the bottom
 * of the band. Twenty kilohertz above the bottom edge is the usual place to
 * listen, and it is where the "Morse code on 20 m" choice sits - 14 020 kHz.
 */
export const CW_OFFSET_KHZ = 20;

/** The amateur band a frequency belongs to, if any. */
export function amateurBandFor(frequencyKHz: number) {
  return AMATEUR_BANDS.find(
    (band) => frequencyKHz >= band.minKHz && frequencyKHz <= band.maxKHz,
  );
}

/** The amateur band with a given name in metres, if there is one. */
export function amateurBandByMetres(metres: number) {
  return AMATEUR_BANDS.find((band) => band.metres === metres);
}

/** The middle of a band, in kHz. */
export function bandCentreKHz(band: { minKHz: number; maxKHz: number }): number {
  return Math.round((band.minKHz + band.maxKHz) / 2);
}

/** Look up a preset by id. */
export function getPreset(id: string | null | undefined): Preset | undefined {
  if (!id) return undefined;
  return PRESETS.find((preset) => preset.id === id);
}

/** The presets, grouped by category, in display order. */
export function presetsByCategory(): Array<{
  category: PresetCategory;
  title: string;
  blurb: string;
  presets: Preset[];
}> {
  const order: PresetCategory[] = ["amateur", "broadcast", "digital"];
  return order.map((category) => ({
    category,
    title: CATEGORY_INFO[category].title,
    blurb: CATEGORY_INFO[category].blurb,
    presets: PRESETS.filter((preset) => preset.category === category),
  }));
}
