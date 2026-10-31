import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  fixedTargetOf,
  getNumbersStation,
  getStationByCalendarKey,
  NUMBERS_STATIONS,
} from "@/core/numbers";
import { parseRoute, routeHash } from "@/core/route";
import {
  describeCountdown,
  formatLocalDateTime,
  formatLocalTime,
  formatUtcTime,
  nextTransmission,
  parseCalendarEntry,
  parseFrequencyKHz,
  parseModes,
  parseSchedule,
  upcomingTransmissions,
  type ScheduleFile,
} from "@/core/schedule";
import { MODES } from "@/core/types";

const ROOT = resolve(__dirname, "..");

describe("the modes on a schedule entry", () => {
  it("reads one mode", () => {
    expect(parseModes("USB")).toEqual(["usb"]);
    expect(parseModes("CW")).toEqual(["cw"]);
    expect(parseModes("AM")).toEqual(["am"]);
  });

  it("reads a transmission that can be taken two ways", () => {
    expect(parseModes("USB/AM")).toEqual(["usb", "am"]);
  });

  it("does not invent a mode it does not know", () => {
    expect(parseModes("SSTV")).toEqual([]);
    expect(parseModes("")).toEqual([]);
  });

  it("never repeats a mode", () => {
    expect(parseModes("USB/USB")).toEqual(["usb"]);
  });
});

describe("the frequency on a schedule entry", () => {
  it("reads kilohertz", () => {
    expect(parseFrequencyKHz("7910kHz")).toBe(7910);
    expect(parseFrequencyKHz("15388 kHz")).toBe(15388);
  });

  it("reads megahertz", () => {
    expect(parseFrequencyKHz("4.625 MHz")).toBe(4625);
  });

  it("refuses anything that is not a frequency", () => {
    expect(parseFrequencyKHz("Search")).toBeNull();
    expect(parseFrequencyKHz("")).toBeNull();
    expect(parseFrequencyKHz("0kHz")).toBeNull();
  });
});

describe("an entry from the published calendar", () => {
  it("reads a plain transmission", () => {
    const entry = parseCalendarEntry("V32 7910kHz USB", "2026-11-01T02:00:00.000Z");
    expect(entry).not.toBeNull();
    expect(entry?.station).toBe("V32");
    expect(entry?.frequencyKHz).toBe(7910);
    expect(entry?.modes).toEqual(["usb"]);
    expect(entry?.target).toBeNull();
    expect(entry?.note).toBeNull();
  });

  it("reads a transmission that is aimed somewhere", () => {
    const entry = parseCalendarEntry(
      "V13 15388kHz USB/AM [Target: East Asia]",
      "2026-11-01T00:00:00.000Z",
    );
    expect(entry?.station).toBe("V13");
    expect(entry?.frequencyKHz).toBe(15388);
    expect(entry?.modes).toEqual(["usb", "am"]);
    expect(entry?.target).toBe("East Asia");
  });

  it("reads a transmission with a note and a target", () => {
    const entry = parseCalendarEntry(
      "M12 9153kHz CW (In case of traffic) [Target: Pacific]",
      "2026-11-01T08:40:00.000Z",
    );
    expect(entry?.station).toBe("M12");
    expect(entry?.frequencyKHz).toBe(9153);
    expect(entry?.modes).toEqual(["cw"]);
    expect(entry?.target).toBe("Pacific");
    expect(entry?.note).toBe("In case of traffic");
  });

  it("refuses a search notice, because it names no frequency to listen on", () => {
    expect(parseCalendarEntry("M12 Search [Last used: 16325kHz]", "2026-11-01T00:00:00.000Z")).toBeNull();
  });

  it("refuses anything it cannot read", () => {
    expect(parseCalendarEntry("", "2026-11-01T00:00:00.000Z")).toBeNull();
    expect(parseCalendarEntry("V32", "2026-11-01T00:00:00.000Z")).toBeNull();
    expect(parseCalendarEntry("V32 7910kHz", "2026-11-01T00:00:00.000Z")).toBeNull();
  });
});

describe("the stations in the collection", () => {
  it("are the five that were asked for", () => {
    expect(NUMBERS_STATIONS.map((station) => station.id)).toEqual([
      "buzzer",
      "v32",
      "e11",
      "v13",
      "m12",
    ]);
  });

  it("all say what they are", () => {
    for (const station of NUMBERS_STATIONS) {
      expect(station.title.length).toBeGreaterThan(3);
      expect(station.summary.length).toBeGreaterThan(20);
      expect(station.classification.length).toBeGreaterThan(3);
      expect(station.voice.length).toBeGreaterThan(3);
      expect(station.whatYouHear.length).toBeGreaterThan(40);
      expect(station.established.length).toBeGreaterThan(2);
      expect(station.theories.length).toBeGreaterThan(0);
      expect(station.sources.length).toBeGreaterThan(0);
      expect(station.zoom).toBeLessThanOrEqual(11);
    }
  });

  it("separate what is established from what is only theory", () => {
    for (const station of NUMBERS_STATIONS) {
      const established = station.established.join(" ").toLowerCase();
      const theories = station.theories.join(" ").toLowerCase();
      // No sentence may be in both lists.
      for (const fact of station.established) {
        expect(theories).not.toContain(fact.toLowerCase());
      }
      expect(established.length).toBeGreaterThan(0);
    }
  });

  it("give the Buzzer its permanent frequency", () => {
    const buzzer = getNumbersStation("buzzer");
    expect(buzzer?.fixedFrequencyKHz).toBe(4625);
    expect(buzzer?.fixedMode).toBe("usb");
    expect(buzzer?.scheduleDependent).toBe(false);
    expect(buzzer?.calendarKey).toBeNull();
  });

  it("give V32 its permanent frequency", () => {
    const v32 = getNumbersStation("v32");
    expect(v32?.fixedFrequencyKHz).toBe(7910);
    expect(v32?.fixedMode).toBe("usb");
  });

  it("do not invent a frequency for the three scheduled stations", () => {
    for (const id of ["e11", "v13", "m12"]) {
      const station = getNumbersStation(id);
      expect(station?.fixedFrequencyKHz).toBeNull();
      expect(station?.fixedMode).toBeNull();
      expect(station?.scheduleDependent).toBe(true);
      expect(fixedTargetOf(station!)).toBeNull();
    }
  });

  it("can be found by the key they have in the schedule", () => {
    expect(getStationByCalendarKey("V32")?.id).toBe("v32");
    expect(getStationByCalendarKey("E11")?.id).toBe("e11");
    expect(getStationByCalendarKey("V13")?.id).toBe("v13");
    expect(getStationByCalendarKey("M12")?.id).toBe("m12");
    expect(getStationByCalendarKey("S28")).toBeUndefined();
  });

  it("use modes the front-end understands", () => {
    for (const station of NUMBERS_STATIONS) {
      if (station.fixedMode) expect(MODES).toContain(station.fixedMode);
    }
  });
});

describe("finding the next transmission", () => {
  const schedule: ScheduleFile = {
    schema: 1,
    generatedAt: "2026-10-31T00:00:00.000Z",
    lastVerifiedAt: "2026-10-31T00:00:00.000Z",
    source: { name: "test", url: "https://example.test/", page: "https://example.test/" },
    window: { from: "2026-10-31T00:00:00.000Z", to: "2026-11-02T00:00:00.000Z" },
    transmissions: [
      {
        station: "E11",
        startUtc: "2026-11-01T06:00:00.000Z",
        frequencyKHz: 8680,
        modes: ["usb"],
        target: null,
        note: null,
      },
      {
        station: "E11",
        startUtc: "2026-11-01T02:00:00.000Z",
        frequencyKHz: 9079,
        modes: ["usb"],
        target: null,
        note: null,
      },
      {
        station: "M12",
        startUtc: "2026-11-01T19:00:00.000Z",
        frequencyKHz: 12135,
        modes: ["cw"],
        target: null,
        note: null,
      },
    ],
  };

  const now = Date.parse("2026-11-01T00:00:00.000Z");

  it("picks the earliest one that is still ahead", () => {
    const next = nextTransmission(schedule, "E11", now);
    expect(next?.frequencyKHz).toBe(9079);
    expect(next?.startUtc).toBe("2026-11-01T02:00:00.000Z");
  });

  it("leaves out a transmission that has already started", () => {
    const later = Date.parse("2026-11-01T07:00:00.000Z");
    const next = nextTransmission(schedule, "E11", later);
    expect(next).toBeNull();
  });

  it("keeps the stations apart", () => {
    expect(nextTransmission(schedule, "M12", now)?.modes).toEqual(["cw"]);
    expect(nextTransmission(schedule, "V13", now)).toBeNull();
  });

  it("lists them in the order they happen", () => {
    const list = upcomingTransmissions(schedule, "E11", now, 10);
    expect(list.map((entry) => entry.frequencyKHz)).toEqual([9079, 8680]);
  });

  it("has nothing to say when there is no schedule at all", () => {
    expect(nextTransmission(null, "E11", now)).toBeNull();
    expect(upcomingTransmissions(null, "E11", now, 5)).toEqual([]);
  });
});

describe("the time a transmission starts", () => {
  it("is shown in the visitor's own time zone", () => {
    const original = process.env.TZ;
    try {
      process.env.TZ = "UTC";
      expect(formatLocalDateTime("2026-11-01T02:00:00.000Z")).toContain("2:00");
      process.env.TZ = "Asia/Riyadh";
      expect(formatLocalDateTime("2026-11-01T02:00:00.000Z")).toContain("5:00");
    } finally {
      process.env.TZ = original;
    }
  });

  it("is also shown in UTC, because the source publishes it that way", () => {
    expect(formatUtcTime("2026-11-01T02:00:00.000Z")).toBe("02:00 UTC");
    expect(formatUtcTime("2026-11-01T18:30:00.000Z")).toBe("18:30 UTC");
  });

  it("shows a clock time on its own", () => {
    expect(formatLocalTime("2026-11-01T02:00:00.000Z")).toMatch(/\d{1,2}:\d{2}/);
  });

  it("says how long is left, in plain words", () => {
    const now = Date.parse("2026-11-01T00:00:00.000Z");
    expect(describeCountdown("2026-11-01T00:45:00.000Z", now)).toBe("in 45 minutes");
    expect(describeCountdown("2026-11-01T01:00:00.000Z", now)).toBe("in 1 hour");
    expect(describeCountdown("2026-11-01T02:30:00.000Z", now)).toBe("in 2 hours 30 min");
    expect(describeCountdown("2026-10-31T23:00:00.000Z", now)).toBe("already started");
  });
});

describe("the saved schedule", () => {
  const file = JSON.parse(
    readFileSync(resolve(ROOT, "public/numbers.schedule.json"), "utf8"),
  ) as unknown;

  it("is a schedule we can read", () => {
    const schedule = parseSchedule(file);
    expect(schedule).not.toBeNull();
    expect(schedule?.transmissions.length).toBeGreaterThan(0);
  });

  it("says where it came from and when it was checked", () => {
    const schedule = parseSchedule(file)!;
    expect(schedule.source.name.length).toBeGreaterThan(3);
    expect(schedule.source.url).toContain("calendar2.priyom.org");
    expect(Number.isNaN(Date.parse(schedule.lastVerifiedAt))).toBe(false);
    expect(Number.isNaN(Date.parse(schedule.window.from))).toBe(false);
    expect(Number.isNaN(Date.parse(schedule.window.to))).toBe(false);
  });

  it("only holds entries with a frequency and a mode", () => {
    const schedule = parseSchedule(file)!;
    for (const entry of schedule.transmissions) {
      expect(entry.frequencyKHz).toBeGreaterThan(0);
      expect(entry.modes.length).toBeGreaterThan(0);
      for (const mode of entry.modes) expect(MODES).toContain(mode);
      expect(Number.isNaN(Date.parse(entry.startUtc))).toBe(false);
    }
  });

  it("covers the three scheduled stations", () => {
    const schedule = parseSchedule(file)!;
    const keys = new Set(schedule.transmissions.map((entry) => entry.station));
    for (const key of ["E11", "V13", "M12", "V32"]) {
      expect(keys.has(key)).toBe(true);
    }
  });

  it("refuses a document that is not a schedule", () => {
    expect(parseSchedule(null)).toBeNull();
    expect(parseSchedule({})).toBeNull();
    expect(
      parseSchedule({
        generatedAt: "2026-10-31T00:00:00.000Z",
        transmissions: [{ station: "E11", startUtc: "nonsense", frequencyKHz: 1, modes: ["usb"] }],
      }),
    ).toBeNull();
  });
});

describe("where in the application the visitor is", () => {
  it("reads the start of the journey", () => {
    expect(parseRoute("")).toEqual({ view: "home" });
    expect(parseRoute("#")).toEqual({ view: "home" });
    expect(parseRoute("#nonsense")).toEqual({ view: "home" });
  });

  it("reads the collection", () => {
    expect(parseRoute("#numbers")).toEqual({ view: "numbers" });
  });

  it("reads a station's details", () => {
    expect(parseRoute("#station/v32")).toEqual({ view: "station", stationId: "v32" });
  });

  it("reads a request to listen", () => {
    expect(parseRoute("#listen/v32/7910/usb")).toEqual({
      view: "listen",
      stationId: "v32",
      frequencyKHz: 7910,
      mode: "usb",
    });
  });

  it("refuses a request it cannot make sense of", () => {
    expect(parseRoute("#listen/v32/7910/sstv")).toEqual({ view: "home" });
    expect(parseRoute("#listen/v32/-5/usb")).toEqual({ view: "home" });
    expect(parseRoute("#listen/v32/abc/usb")).toEqual({ view: "home" });
    expect(parseRoute("#listen/v32/7910")).toEqual({ view: "home" });
  });

  it("writes a route back out the same way", () => {
    expect(routeHash({ view: "home" })).toBe("");
    expect(routeHash({ view: "numbers" })).toBe("#numbers");
    expect(routeHash({ view: "station", stationId: "v32" })).toBe("#station/v32");
    expect(routeHash({ view: "listen", stationId: "v32", frequencyKHz: 7910, mode: "usb" })).toBe(
      "#listen/v32/7910/usb",
    );
    expect(parseRoute(routeHash({ view: "listen", stationId: "v32", frequencyKHz: 7910, mode: "usb" }))).toEqual(
      { view: "listen", stationId: "v32", frequencyKHz: 7910, mode: "usb" },
    );
  });
});
