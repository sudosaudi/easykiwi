/**
 * The published transmission schedule for the Numbers & Mystery stations.
 *
 * The schedule comes from the public calendar that Priyom publishes:
 *
 *   https://calendar2.priyom.org/events?timeMin=...&timeMax=...&maxResults=300
 *
 * That calendar sends `access-control-allow-origin: https://priyom.org`, so a
 * browser on any other origin cannot read it. We therefore keep a copy of the
 * schedule as a data file that ships with the application
 * (`public/numbers.schedule.json`), refreshed by `npm run refresh:numbers`.
 * There is no server and no API key.
 *
 * Two rules keep this honest:
 *
 * 1. An entry only exists when the source actually gave us a frequency and a
 *    mode. The calendar sometimes carries "search" notices - "M12 Search [Last
 *    used: 16325kHz]" - which name no frequency to listen on. Those are
 *    dropped rather than turned into a guess.
 * 2. Every schedule-driven station keeps its *scheduled* transmissions
 *    separate from its *fixed* frequency. A station that always uses the
 *    same frequency is not a schedule-driven station, whatever the calendar
 *    happens to say about it.
 */

import type { Mode } from "./types";

/** The file that ships with the application. */
export const SCHEDULE_FILE = "numbers.schedule.json";

/**
 * Whether the saved schedule could be read.
 *
 * "error" is not the same as "nothing is scheduled", and the interface says
 * which one it is.
 */
export type ScheduleState = "loading" | "ready" | "error";

/** One transmission, as the source described it. */
export interface ScheduledTransmission {
  /** The station this belongs to, using the calendar's own key ("V32"). */
  station: string;
  /** When the transmission starts, in UTC. */
  startUtc: string;
  /** The frequency to tune to, in kHz. */
  frequencyKHz: number;
  /** The modes it can be received on. A transmission can offer more than one. */
  modes: Mode[];
  /** The region the broadcast is aimed at, when the source says so. */
  target: string | null;
  /** Anything extra the source said, e.g. "In case of traffic". */
  note: string | null;
}

/** Where the schedule came from. */
export interface ScheduleSource {
  name: string;
  /** The address the data is read from. */
  url: string;
  /** The page a visitor can read to check it by hand. */
  page: string;
}

/** The saved schedule. */
export interface ScheduleFile {
  schema: number;
  /** When the file was written. */
  generatedAt: string;
  /** When the data was last checked against the source. */
  lastVerifiedAt: string;
  /** Where the data came from. */
  source: ScheduleSource;
  /** The range the file covers. */
  window: { from: string; to: string };
  /** The transmissions, earliest first. */
  transmissions: ScheduledTransmission[];
}

/** The modes the front-end understands, and the ones the calendar uses. */
const MODE_BY_NAME: Record<string, Mode> = {
  AM: "am",
  SAM: "sam",
  LSB: "lsb",
  USB: "usb",
  CW: "cw",
  NBFM: "nbfm",
  IQ: "iq",
};

/** "USB/AM" -> ["usb", "am"]. Unknown names are dropped. */
export function parseModes(text: string): Mode[] {
  const modes: Mode[] = [];
  for (const part of text.split("/")) {
    const name = part.trim().toUpperCase();
    const mode = MODE_BY_NAME[name];
    if (mode && !modes.includes(mode)) modes.push(mode);
  }
  return modes;
}

/** "7910kHz" or "4.625 MHz" -> 7910 / 4625. */
export function parseFrequencyKHz(text: string): number | null {
  const match = /^(\d+(?:[.,]\d+)?)\s*(kHz|MHz)?$/.exec(text.trim());
  if (!match) return null;

  const value = Number.parseFloat((match[1] ?? "").replace(",", "."));
  if (!Number.isFinite(value) || value <= 0) return null;

  const unit = (match[2] ?? "kHz").toUpperCase();
  return unit === "MHZ" ? value * 1000 : value;
}

/**
 * Read one entry of the published calendar.
 *
 * The entries look like this:
 *
 *   "V32 7910kHz USB"
 *   "E11 8680kHz USB"
 *   "M12 12135kHz CW"
 *   "V13 15388kHz USB/AM [Target: East Asia]"
 *   "M12 9153kHz CW (In case of traffic) [Target: Pacific]"
 *
 * Some entries name no frequency at all - "M12 Search [Last used: 16325kHz]"
 * is the station looking for a frequency rather than using one. Those return
 * null, so nothing is ever invented.
 */
export function parseCalendarEntry(
  summary: string,
  startUtc: string,
): ScheduledTransmission | null {
  const head = /^([A-Z]\d{2}[a-z]?)\s+(.*)$/.exec(summary.trim());
  if (!head) return null;

  const station = head[1] ?? "";
  let rest = (head[2] ?? "").trim();

  // "[Target: East Asia]" - who the broadcast is aimed at.
  let target: string | null = null;
  const targetMatch = /\[Target:\s*([^\]]+)\]/.exec(rest);
  if (targetMatch) {
    target = (targetMatch[1] ?? "").trim() || null;
    rest = rest.replace(targetMatch[0], " ").trim();
  }

  // "(In case of traffic)" - a note about the transmission.
  let note: string | null = null;
  const noteMatch = /\(([^)]*)\)/.exec(rest);
  if (noteMatch) {
    note = (noteMatch[1] ?? "").trim() || null;
    rest = rest.replace(noteMatch[0], " ").trim();
  }

  // What is left must be "<frequency> <modes>".
  const parts = rest.split(/\s+/).filter((part) => part !== "");
  if (parts.length < 2) return null;

  const frequencyKHz = parseFrequencyKHz(parts[0] ?? "");
  if (frequencyKHz === null) return null;

  const modes = parseModes(parts.slice(1).join("/"));
  if (modes.length === 0) return null;

  return { station, startUtc, frequencyKHz, modes, target, note };
}

/** Is this value a schedule we can use? */
export function isValidSchedule(value: unknown): value is ScheduleFile {
  if (!value || typeof value !== "object") return false;
  const file = value as Partial<ScheduleFile>;
  if (typeof file.generatedAt !== "string") return false;
  if (!Array.isArray(file.transmissions)) return false;

  return file.transmissions.every((entry) => {
    if (!entry || typeof entry !== "object") return false;
    const transmission = entry as Partial<ScheduledTransmission>;
    if (typeof transmission.station !== "string") return false;
    if (typeof transmission.startUtc !== "string") return false;
    if (typeof transmission.frequencyKHz !== "number") return false;
    if (!Number.isFinite(transmission.frequencyKHz)) return false;
    if (!Array.isArray(transmission.modes) || transmission.modes.length === 0) return false;
    return Number.isFinite(Date.parse(transmission.startUtc));
  });
}

/** Read a schedule document, or null when it is missing or unusable. */
export function parseSchedule(value: unknown): ScheduleFile | null {
  if (!isValidSchedule(value)) return null;
  const file = value as ScheduleFile;
  return {
    ...file,
    transmissions: [...file.transmissions].sort(
      (a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc),
    ),
  };
}

/**
 * The transmissions a station still has ahead of it.
 *
 * A transmission whose start time has passed is left out: the calendar tells
 * us when a broadcast begins, not how long it lasts, so a started
 * transmission cannot honestly be called "on air".
 */
export function upcomingTransmissions(
  schedule: ScheduleFile | null,
  stationKey: string,
  now = Date.now(),
  limit = 8,
): ScheduledTransmission[] {
  if (!schedule) return [];

  // Sorted here rather than trusted from the file: the order is what
  // "the next transmission" means, so it must not depend on how the
  // document happened to be written.
  return schedule.transmissions
    .filter((entry) => entry.station === stationKey && Date.parse(entry.startUtc) > now)
    .sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc))
    .slice(0, limit);
}

/** The next transmission a station has scheduled. */
export function nextTransmission(
  schedule: ScheduleFile | null,
  stationKey: string,
  now = Date.now(),
): ScheduledTransmission | null {
  return upcomingTransmissions(schedule, stationKey, now, 1)[0] ?? null;
}

/**
 * The time of a transmission in the visitor's own time zone.
 *
 * The browser's time zone is used, so this is automatically correct wherever
 * the visitor is. The UTC time is shown alongside it, because a schedule
 * published in UTC is easier to check against the source.
 */
export function formatLocalDateTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** Just the clock time, in the visitor's own time zone. */
export function formatLocalTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** The clock time in UTC, as the source publishes it. */
export function formatUtcTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  const date = new Date(parsed);
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${hours}:${minutes} UTC`;
}

/** The name of the visitor's own time zone, so the conversion is visible. */
export function localTimeZoneName(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "your local time";
  } catch {
    return "your local time";
  }
}

/** How long until a transmission starts, in plain words. */
export function describeCountdown(targetUtc: string, now = Date.now()): string {
  const target = Date.parse(targetUtc);
  if (Number.isNaN(target)) return "";

  const difference = target - now;
  if (difference <= 0) return "already started";

  const minutes = Math.round(difference / 60_000);
  if (minutes < 1) return "in under a minute";
  if (minutes === 1) return "in 1 minute";
  if (minutes < 60) return `in ${minutes} minutes`;

  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  if (hours < 24) {
    return restMinutes === 0
      ? `in ${hours} ${hours === 1 ? "hour" : "hours"}`
      : `in ${hours} ${hours === 1 ? "hour" : "hours"} ${restMinutes} min`;
  }

  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours === 0
    ? `in ${days} ${days === 1 ? "day" : "days"}`
    : `in ${days} ${days === 1 ? "day" : "days"} ${restHours} h`;
}

/**
 * Load the saved schedule.
 *
 * The file ships with the application, so this is a same-origin read and
 * there is nothing to configure. When it cannot be read the caller simply
 * has no schedule - the stations with a fixed frequency still work.
 */
export async function loadSchedule(url = SCHEDULE_FILE): Promise<ScheduleFile | null> {
  try {
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) return null;
    return parseSchedule(await response.json());
  } catch {
    return null;
  }
}
