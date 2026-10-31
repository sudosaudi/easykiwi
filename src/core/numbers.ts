/**
 * The Numbers & Mystery collection: five broadcasts that are worth a listen.
 *
 * Everything in this file is *published information*. It comes from the
 * station profiles published by Priyom (https://priyom.org) and from the
 * reference articles they link to. Nothing here is inferred, and nothing
 * here is invented:
 *
 * - A station's frequencies, voice and mode are copied from its profile.
 * - A station with no permanent frequency (E11, V13, M12) says so. We do
 *   not give them a "default" frequency, because there is not one.
 * - The three lists - what is established, what the source reports, and what
 *   is only theory - are kept apart on purpose. A listener deserves to know
 *   which is which.
 *
 * The schedule of each transmission is *not* here: that changes daily, so it
 * lives in its own file (`schedule.ts` and `public/numbers.schedule.json`).
 */

import type { Mode } from "./types";

/** The five stations in the collection. */
export type NumbersStationId = "buzzer" | "v32" | "e11" | "v13" | "m12";

/** Where a fact came from. */
export interface NumbersSource {
  label: string;
  href: string;
}

export interface NumbersStation {
  id: NumbersStationId;
  /** The identifier shortwave listeners use (the "Enigma ID"). */
  enigmaId: string;
  /** The name shown on the card and the detail page. */
  title: string;
  /** Other names this station is known by. */
  alsoKnownAs: string[];
  /** One line for the card. */
  summary: string;
  /** What kind of signal this is. */
  classification: string;
  /** The voice, or the absence of one. */
  voice: string;
  /** How the signal is sent. */
  emission: string;
  /**
   * The frequency the station always uses, in kHz.
   *
   * `null` means the station has no permanent frequency - the published
   * schedule is the only way to know where to listen.
   */
  fixedFrequencyKHz: number | null;
  /** The mode that goes with the fixed frequency. */
  fixedMode: Mode | null;
  /** True when we need the published schedule to know where to listen. */
  scheduleDependent: boolean;
  /**
   * The frequencies the source publishes for this station, in kHz.
   *
   * For a schedule-driven station these are the frequencies the station has
   * used over time; the ones in the current schedule are a subset.
   */
  publishedFrequenciesKHz: number[];
  /** The KiwiSDR zoom level to ask for. */
  zoom: number;
  /** What a beginner will probably hear. */
  whatYouHear: string;
  /** Things that are well established. */
  established: string[];
  /** Things the source reports, which are themselves claims. */
  reported: string[];
  /** Ideas about the purpose or the operator. Not established. */
  theories: string[];
  /** Where to read more. */
  sources: NumbersSource[];
  /**
   * The key this station has in the published schedule.
   *
   * `null` means the station does not appear in the schedule - which is
   * expected for a continuous marker signal.
   */
  calendarKey: string | null;
}

/** The station that has buzzed on and off since 1976. */
const BUZZER: NumbersStation = {
  id: "buzzer",
  enigmaId: "S28",
  title: "The Buzzer (UVB-76)",
  alsoKnownAs: [
    "Zhuzhzhalka - the hummer",
    "UZB-76 (before 1997-2010)",
    "MDZhB (2010-2015)",
    "ZhUOZ (2016-2019)",
    "ANVF (2019-2020)",
    "NZhTI (2021-present)",
  ],
  summary:
    "A low hum that has been on air, almost without a break, since 1976. It is the strangest thing you can listen to on shortwave.",
  classification: "Military marker signal",
  voice: "Male and female, live",
  emission: "USB",
  fixedFrequencyKHz: 4625,
  fixedMode: "usb",
  scheduleDependent: false,
  publishedFrequenciesKHz: [4625],
  zoom: 11,
  whatYouHear:
    "A continuous, low buzzing note, broken every few seconds by a short gap. Every so often the buzz stops and a voice reads out a brief message in Russian, in a calm, almost bored voice - and then the buzzing starts again. There is no programme, no music and no schedule. It just keeps going.",
  established: [
    "It has been transmitting since 1976 and has never been switched off for good.",
    "It transmits on 4625 kHz in the upper sideband (USB).",
    "The carrier is a steady hum, interrupted at regular intervals, with spoken messages occasionally appearing in it.",
    "The station has changed its callsign several times: UZB76, then MDZhB, ZhUOZ, ANVF and now NZhTI.",
    "Priyom lists the station as Active, controlled from Saint Petersburg (the 60th Communication Hub \"Vulkan\") and transmitted from near Saint Petersburg and Moscow.",
  ],
  reported: [
    "Priyom reports that the station is operated as part of the Russian military's communications network, and that its transmissions are heard well beyond Russia.",
  ],
  theories: [
    "It is widely believed to be a one-way signal rather than a station that listens - something for ships and aircraft to tune in and check, rather than a channel anyone talks on.",
    "The often-quoted name \"UVB-76\" is a mistranscription of the station's own callsign, \"UZB-76\". The UVB spelling came from early Western listeners and stuck.",
    "What the spoken messages say is not known, and nobody has ever produced a verified decoding of them.",
  ],
  sources: [
    {
      label: "The Buzzer - station profile (Priyom)",
      href: "https://priyom.org/military-stations/russia/the-buzzer",
    },
    { label: "UVB-76 (Wikipedia)", href: "https://en.wikipedia.org/wiki/UVB-76" },
  ],
  calendarKey: null,
};

/** A Persian-language numbers station that reads five-digit groups. */
const V32: NumbersStation = {
  id: "v32",
  enigmaId: "V32",
  title: "V32 (Persian numbers station)",
  alsoKnownAs: [],
  summary:
    "A man reads out long runs of five-digit groups in Persian, twice a day, on the same frequency.",
  classification: "Numbers station",
  voice: "Male, Persian (Farsi)",
  emission: "USB",
  fixedFrequencyKHz: 7910,
  fixedMode: "usb",
  scheduleDependent: false,
  publishedFrequenciesKHz: [7910, 7842],
  zoom: 11,
  whatYouHear:
    "A male voice reading numbers in Persian, with no other words. Each message is a long sequence of five-digit groups, unpaired - one group after another, with no pause to mark them off. A transmission carries six such messages in a row, and the whole thing can run for two hours.",
  established: [
    "It transmits on 7910 kHz in the upper sideband (USB).",
    "It transmits daily, at 02:00 UTC and again at 18:00 UTC. The 18:00 UTC transmission repeats the 02:00 UTC one.",
    "Each transmission carries six messages. Each message is a fixed 20 minutes long, so a full transmission runs for two hours.",
    "Every message begins with the word \"tavajjoh\" (Persian for \"attention\"), spoken three times.",
    "After the call-up there is a five-digit group header, then 181 unpaired five-digit groups, and the message ends on exactly the twentieth minute.",
    "The voice is male and the language is Persian. Some messages have contained a plain English word read out among the numbers.",
  ],
  reported: [
    "Priyom reports that V32 was first logged on 28 February 2026, twelve hours after the first strikes against Iran began, and that it is broadcast from a United States military base near Stuttgart, Germany.",
    "Priyom also reports that the station has been jammed by the Iranian \"bubble\" jammer, and that it briefly moved to 7842 kHz because of it. The current schedule only ever lists 7910 kHz.",
  ],
  theories: [
    "It is widely assumed to be a United States intelligence operation aimed at Iran - which would make it unusual among number stations, whose operator is normally unknown.",
    "Some listeners wonder whether the voice is a live operator or a text-to-speech system. The varying intonations and the loose grouping of digits have been read both ways.",
  ],
  sources: [
    { label: "V32 - station profile (Priyom)", href: "https://priyom.org/number-stations/other/v32" },
  ],
  calendarKey: "V32",
};

/** The English-language mode of the Polish 11 operator. */
const E11: NumbersStation = {
  id: "e11",
  enigmaId: "E11",
  title: "E11 (Oblique)",
  alsoKnownAs: ["Oblique"],
  summary:
    "A woman reads five-digit groups in English - and the frequency changes with the season.",
  classification: "Numbers station",
  voice: "Female, English",
  emission: "USB",
  fixedFrequencyKHz: null,
  fixedMode: null,
  scheduleDependent: true,
  publishedFrequenciesKHz: [],
  zoom: 11,
  whatYouHear:
    "A woman's voice reading numbers in English. It opens with a short preamble - a series of tones, then the word \"Oblique\" and a three-digit number - and then reads long strings of five-digit groups, paired, with a pause every ten pairs. It is one of the most listenable number stations, because it is in a language you already speak.",
  established: [
    "E11 has no permanent frequency. The published schedule uses one of three different frequencies depending on the month - one from November to February, another from May to August, and another for the rest of the year.",
    "Transmissions are twice weekly and follow UTC all year, with no daylight saving change.",
    "The voice is female and the language is English. The preamble uses the word \"Oblique\" and the words \"Attention\" and \"Out\".",
    "Most transmissions are \"null\" messages - the preamble with no traffic after it. Real traffic is sent at least once a month, on a week that appears to be chosen at random.",
    "A standard message carries 30 to 40 five-digit groups, depending on the schedule.",
    "Priyom lists the station as Active, transmitted from Warsaw, Poland.",
  ],
  reported: [
    "Priyom reports that E11 is the English-language mode of a Polish 11 operator, and that it shares its call-up system with the sister mode S11a.",
  ],
  theories: [
    "Like most number stations, E11 is generally assumed to instruct agents. The operator has never been confirmed, and the content of the traffic has never been decoded.",
  ],
  sources: [
    { label: "E11 - station profile (Priyom)", href: "https://priyom.org/number-stations/english/e11" },
    {
      label: "E11 - published schedule (Priyom)",
      href: "https://priyom.org/number-stations/english/e11/schedule",
    },
  ],
  calendarKey: "E11",
};

/** The Taiwanese station that reads four-digit groups and moves through the band. */
const V13: NumbersStation = {
  id: "v13",
  enigmaId: "V13",
  title: "V13 (New Star)",
  alsoKnownAs: ["New Star Broadcasting Station", "Xinxing Guangbo Diantai"],
  summary:
    "A woman in Mandarin reads four-digit groups - and the station moves between frequencies through the day.",
  classification: "Numbers station",
  voice: "Female, Mandarin Chinese",
  emission: "USB with carrier, also receivable as AM (the V13a variant)",
  fixedFrequencyKHz: null,
  fixedMode: null,
  scheduleDependent: true,
  publishedFrequenciesKHz: [
    7502, 7688, 8169, 8300, 9276, 11430, 13974, 14944, 15250, 15890, 16050, 17000, 18040,
    19052, 20025, 20095, 21000,
  ],
  zoom: 11,
  whatYouHear:
    "A female voice reading four-digit groups in Mandarin. It starts with a musical introduction and then an announcement in Chinese - \"this is the New Star Broadcasting Station\" - before the numbers begin. Messages are usually 30 to 35 pairs of four-digit groups. Because it moves between frequencies, you will hear the same station on a different frequency each time.",
  established: [
    "It has no permanent frequency. The station moves between a published list of frequencies, and the schedule shows which one it uses when.",
    "It runs five numbered programmes, each aimed at a different part of East Asia. Each programme has its own time slots.",
    "A transmission begins on the hour and repeats on the half hour before changing frequency.",
    "A broadcast usually carries three messages. Each message has a four-digit unit identifier and a group count, then 30 to 35 paired four-digit groups.",
    "Standard format messages are repeated for a week and then replaced, at midnight GMT on Sundays.",
    "The variant V13a transmits in AM instead of USB and carrier. Its messages begin \"0313\", which is thought to mark a training or test message.",
  ],
  reported: [
    "Priyom reports that V13 is a Taiwanese station, and that the variant V13a activates for months at a time and then goes silent.",
  ],
  theories: [
    "It is generally assumed to instruct agents in East Asia. The unit identifiers are thought to address particular recipients, but this has never been confirmed.",
  ],
  sources: [
    { label: "V13 - station profile (Priyom)", href: "https://priyom.org/number-stations/other/v13" },
    { label: "Number station (Wikipedia)", href: "https://en.wikipedia.org/wiki/Number_station" },
  ],
  calendarKey: "V13",
};

/** The Morse-code mode of the Russian 7 operator. */
const M12: NumbersStation = {
  id: "m12",
  enigmaId: "M12",
  title: "M12 (Morse numbers station)",
  alsoKnownAs: ["The Morse voice of the Russian 7 operator"],
  summary:
    "A numbers station that sends in Morse code instead of speech - slow, patient tapping.",
  classification: "Morse-code numbers station",
  voice: "None - it is all Morse code (CW)",
  emission: "CW",
  fixedFrequencyKHz: null,
  fixedMode: null,
  scheduleDependent: true,
  publishedFrequenciesKHz: [],
  zoom: 11,
  whatYouHear:
    "Not a voice at all - a slow, steady tapping. Morse code is far easier to listen to than a spoken numbers station, because you can read it as you listen. Zero is sent as a single dash, and the intro and outro are noticeably slower than the middle of the transmission.",
  established: [
    "It has no permanent frequency. The schedule shows which frequency each transmission uses, and the frequency typically changes from month to month.",
    "Most schedules are twice weekly and consist of three identical transmissions, twenty minutes apart, each one a different frequency.",
    "The preamble is a three-digit identifier sent three times, a message count, and the group count.",
    "The traffic itself is a series of five-figure single groups.",
    "It is the Morse-code mode of the same operator that runs the V07 and S07 voice stations.",
    "If a transmission is interrupted, the station restarts with the intro and then continues the message it was in the middle of.",
  ],
  reported: [
    "Priyom reports that M12 is transmitted from Russia, from both Moscow and Khabarovsk.",
  ],
  theories: [
    "It is assumed to be the Morse equivalent of the Russian 7 voice stations, used for the same purpose, by the same operator.",
  ],
  sources: [
    { label: "M12 - station profile (Priyom)", href: "https://priyom.org/number-stations/morse/m12" },
  ],
  calendarKey: "M12",
};

/** The five stations, in the order they are shown. */
export const NUMBERS_STATIONS: NumbersStation[] = [BUZZER, V32, E11, V13, M12];

/** Look up one station by its identifier. */
export function getNumbersStation(id: string | null | undefined): NumbersStation | undefined {
  if (!id) return undefined;
  return NUMBERS_STATIONS.find((station) => station.id === id);
}

/** Look up one station by the key it has in the published schedule. */
export function getStationByCalendarKey(key: string): NumbersStation | undefined {
  return NUMBERS_STATIONS.find((station) => station.calendarKey === key);
}

/**
 * A request to listen to one station.
 *
 * The frequency and mode are always the ones the source published - either
 * the station's fixed frequency, or the frequency of a scheduled
 * transmission. Nothing here is a guess.
 */
export interface NumbersTuneRequest {
  station: NumbersStation;
  /** The frequency to tune to, in kHz. */
  frequencyKHz: number;
  /** The mode to receive it on. */
  mode: Mode;
}

/**
 * The frequency and mode a card should offer straight away.
 *
 * A schedule-driven station has neither, and the caller must ask the
 * schedule instead. This never invents a value.
 */
export function fixedTargetOf(
  station: NumbersStation,
): { frequencyKHz: number; mode: Mode } | null {
  if (station.fixedFrequencyKHz === null || station.fixedMode === null) return null;
  return { frequencyKHz: station.fixedFrequencyKHz, mode: station.fixedMode };
}
