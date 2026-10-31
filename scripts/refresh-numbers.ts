/**
 * Refresh the saved transmission schedule for the Numbers & Mystery stations.
 *
 *   npm run refresh:numbers
 *
 * The schedule is read from the public calendar that Priyom publishes:
 *
 *   https://calendar2.priyom.org/events?timeMin=...&timeMax=...&maxResults=300
 *
 * That calendar only allows `https://priyom.org` to read it, so a browser
 * cannot fetch it directly. We keep a copy as a data file that ships with
 * the application (`public/numbers.schedule.json`) instead. There is no
 * server and no API key.
 *
 * The calendar caps a single request at 300 entries, and a couple of days of
 * schedule already reaches that cap, so the window is walked a day at a time.
 * Any window that still comes back full is split in half and asked again.
 *
 * The file is only written when the download actually worked. A failed run
 * leaves the existing file exactly as it was.
 */

import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { NUMBERS_STATIONS } from "../src/core/numbers";
import {
  parseCalendarEntry,
  SCHEDULE_FILE,
  type ScheduledTransmission,
  type ScheduleFile,
} from "../src/core/schedule";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const TARGET = resolve(ROOT, "public", SCHEDULE_FILE);

/** Where the calendar lives. */
const CALENDAR_URL = "https://calendar2.priyom.org/events";

/** The page a visitor can read to check the schedule by hand. */
const CALENDAR_PAGE = "https://priyom.org/number-stations/station-schedule";

/** The calendar never returns more than this many entries for one request. */
const MAX_RESULTS = 300;

/** How far ahead the saved schedule reaches, in days. */
const DAYS_AHEAD = 21;

/** How long we wait for the calendar. */
const TIMEOUT_MS = 20_000;

/** The stations we keep entries for. */
const KEYS = new Set(
  NUMBERS_STATIONS.map((station) => station.calendarKey).filter((key): key is string => key !== null),
);

/** One entry as the calendar serves it. */
interface CalendarItem {
  summary?: string;
  start?: { dateTime?: string };
}

/** Read one window of the calendar. */
async function readWindow(from: Date, to: Date): Promise<CalendarItem[]> {
  const url =
    `${CALENDAR_URL}?timeMin=${encodeURIComponent(from.toISOString())}` +
    `&timeMax=${encodeURIComponent(to.toISOString())}&maxResults=${MAX_RESULTS}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`the calendar answered ${response.status}`);
    }
    const document = (await response.json()) as { items?: CalendarItem[] };
    return Array.isArray(document.items) ? document.items : [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Read a window, splitting it when the calendar fills up.
 *
 * When the calendar returns its maximum number of entries we cannot tell
 * what was cut off, so the window is halved and asked again.
 */
async function readWindowSafely(from: Date, to: Date): Promise<CalendarItem[]> {
  const items = await readWindow(from, to);
  if (items.length < MAX_RESULTS) return items;

  const middle = new Date((from.getTime() + to.getTime()) / 2);
  if (to.getTime() - from.getTime() <= 60 * 60 * 1000) {
    // One hour still fills up: take what we have rather than loop forever.
    return items;
  }

  const first = await readWindowSafely(from, middle);
  const second = await readWindowSafely(middle, to);
  return [...first, ...second];
}

/** Read the whole window we care about, a day at a time. */
async function readCalendar(daysAhead: number): Promise<CalendarItem[]> {
  const items: CalendarItem[] = [];
  const start = new Date();
  start.setUTCMinutes(0, 0, 0);

  for (let day = 0; day < daysAhead; day += 1) {
    const from = new Date(start.getTime() + day * 86_400_000);
    const to = new Date(from.getTime() + 86_400_000);
    const window = await readWindowSafely(from, to);
    items.push(...window);
    console.log(`  ${from.toISOString().slice(0, 10)}  ${window.length} entries`);
  }

  return items;
}

async function main(): Promise<void> {
  console.log("Refreshing the saved transmission schedule...\n");

  const days = Number.parseInt(process.env.EASYKIWI_SCHEDULE_DAYS ?? "", 10);
  const daysAhead = Number.isFinite(days) && days > 0 ? days : DAYS_AHEAD;

  let items: CalendarItem[];
  try {
    items = await readCalendar(daysAhead);
  } catch (error) {
    console.error("FAIL  the calendar could not be read, so the saved schedule was left untouched.");
    console.error(
      error instanceof Error ? `      ${error.message}` : "      unknown error",
    );
    process.exitCode = 1;
    return;
  }

  const transmissions: ScheduledTransmission[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const summary = item.summary;
    const startUtc = item.start?.dateTime;
    if (typeof summary !== "string" || typeof startUtc !== "string") continue;
    if (!KEYS.has(summary.split(/\s+/)[0] ?? "")) continue;

    const entry = parseCalendarEntry(summary, startUtc);
    if (!entry) continue;

    const key = `${entry.station}|${entry.startUtc}|${entry.frequencyKHz}`;
    if (seen.has(key)) continue;
    seen.add(key);
    transmissions.push(entry);
  }

  if (transmissions.length === 0) {
    console.error("FAIL  the calendar returned nothing usable, so the saved schedule was left untouched.");
    process.exitCode = 1;
    return;
  }

  transmissions.sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc));

  const now = new Date();
  const schedule: ScheduleFile = {
    schema: 1,
    generatedAt: now.toISOString(),
    lastVerifiedAt: now.toISOString(),
    source: {
      name: "Priyom.org public transmission calendar",
      url: CALENDAR_URL,
      page: CALENDAR_PAGE,
    },
    window: {
      from: transmissions[0]?.startUtc ?? now.toISOString(),
      to: transmissions[transmissions.length - 1]?.startUtc ?? now.toISOString(),
    },
    transmissions,
  };

  mkdirSync(dirname(TARGET), { recursive: true });
  const temporary = `${TARGET}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(schedule, null, 2)}\n`, "utf8");
  renameSync(temporary, TARGET);

  const kilobytes = (JSON.stringify(schedule).length / 1024).toFixed(0);
  console.log(`\nPASS  wrote public/${SCHEDULE_FILE}`);
  console.log(`      ${transmissions.length} transmissions, ${kilobytes} kB`);
  console.log(`      verified ${schedule.lastVerifiedAt}`);

  for (const station of NUMBERS_STATIONS) {
    if (!station.calendarKey) continue;
    const count = transmissions.filter((entry) => entry.station === station.calendarKey).length;
    console.log(`      ${station.enigmaId}: ${count} transmissions`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
