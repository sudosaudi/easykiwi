import { describe, expect, it } from "vitest";

import { matchesRegion, REGIONS } from "@/core/regions";
import { parseRequest, readFrequency } from "@/core/parse";

describe("readFrequency", () => {
  it("reads a frequency in megahertz", () => {
    expect(readFrequency("14.2 mhz")).toBe(14200);
    expect(readFrequency("14,2 MHz")).toBe(14200);
  });

  it("reads a frequency in kilohertz", () => {
    expect(readFrequency("14200 khz")).toBe(14200);
    expect(readFrequency("7.2 MHz")).toBe(7200);
  });

  it("reads a bare number as kilohertz", () => {
    expect(readFrequency("14200")).toBe(14200);
  });

  it("does not read a band name as a frequency", () => {
    expect(readFrequency("20m")).toBeNull();
    expect(readFrequency("40 m")).toBeNull();
    expect(readFrequency("20 metres")).toBeNull();
    expect(readFrequency("the 80 metre band")).toBeNull();
  });

  it("finds nothing in text without a number", () => {
    expect(readFrequency("a quiet receiver")).toBeNull();
    expect(readFrequency("")).toBeNull();
  });

  it("does not read a number that is part of a name", () => {
    // A station identifier is not a frequency. "UVB-76" is a station, and
    // "V32" is a station - neither is 76 MHz or 32 MHz.
    expect(readFrequency("uvb-76")).toBeNull();
    expect(readFrequency("v32")).toBeNull();
    expect(readFrequency("e11")).toBeNull();
  });

  it("does not read a bare number that falls outside the shortwave band", () => {
    // With no unit there is no way to be sure, so we only accept a bare
    // number that lands where a shortwave receiver would be listening.
    expect(readFrequency("76")).toBeNull();
    expect(readFrequency("14200")).toBe(14200);
  });
});

describe("a band name", () => {
  it("takes each band to its own frequency", () => {
    expect(parseRequest("80m").frequencyKHz).toBe(3750);
    expect(parseRequest("30m").frequencyKHz).toBe(10125);
    expect(parseRequest("20m").frequencyKHz).toBe(14200);
    expect(parseRequest("17m").frequencyKHz).toBe(18118);
    expect(parseRequest("15m").frequencyKHz).toBe(21225);
    expect(parseRequest("10m").frequencyKHz).toBe(28850);
  });

  it("keeps the mode that band normally uses", () => {
    expect(parseRequest("15m").mode).toBe("usb");
    expect(parseRequest("40m").mode).toBe("lsb");
    expect(parseRequest("80m").mode).toBe("lsb");
  });

  it("names the band, so the heading is not a bare number", () => {
    expect(parseRequest("15m").title).toBe("15 m amateur band");
    expect(parseRequest("15m").explanation).toMatch(/15 m/);
  });

  it("puts Morse code at the bottom of the band that was named", () => {
    const parsed = parseRequest("20m morse code");
    expect(parsed.presetId).toBe("cw-20m");
    expect(parsed.frequencyKHz).toBe(14020);
    expect(parsed.mode).toBe("cw");
    expect(parseRequest("40m morse").frequencyKHz).toBe(7020);
  });

  it("says when it is tuning to the middle of a band", () => {
    expect(parseRequest("15m").notes.join(" ")).toMatch(/middle of it/i);
  });
});

describe("the Numbers & Mystery collection", () => {
  it("is found by name", () => {
    const parsed = parseRequest("the buzzer");
    expect(parsed.collection).toBe(true);
    expect(parsed.stationId).toBe("buzzer");
    expect(parsed.frequencyKHz).toBeNull();
  });

  it("is found by the name of one of its stations", () => {
    expect(parseRequest("uvb-76").stationId).toBe("buzzer");
    expect(parseRequest("V32").stationId).toBe("v32");
    expect(parseRequest("oblique").stationId).toBe("e11");
    expect(parseRequest("new star").stationId).toBe("v13");
    expect(parseRequest("M12").stationId).toBe("m12");
  });

  it("is found by the name of the collection itself", () => {
    expect(parseRequest("numbers station").collection).toBe(true);
    expect(parseRequest("numbers and mystery").collection).toBe(true);
    expect(parseRequest("the numbers").collection).toBe(true);
  });

  it("does not read a station identifier as a frequency", () => {
    expect(parseRequest("V32").frequencyKHz).toBeNull();
    expect(parseRequest("uvb-76").frequencyKHz).toBeNull();
  });
});

describe("parseRequest", () => {
  it("understands a band written in words", () => {
    const parsed = parseRequest("20 metres");
    expect(parsed.presetId).toBe("20m");
    expect(parsed.frequencyKHz).toBe(14200);
    expect(parsed.mode).toBe("usb");
  });

  it("understands a band written as an amateur band name", () => {
    expect(parseRequest("40m").presetId).toBe("40m");
    expect(parseRequest("20 m").presetId).toBe("20m");
  });

  it("understands a band plus a region", () => {
    const parsed = parseRequest("40m from Europe");
    expect(parsed.presetId).toBe("40m");
    expect(parsed.region?.id).toBe("europe");
  });

  it("understands a request for shortwave broadcasts", () => {
    expect(parseRequest("shortwave broadcasts").presetId).toBe("am-shortwave");
    expect(parseRequest("am broadcast").presetId).toBe("am-shortwave");
  });

  it("reads the word shortwave on its own as the broadcast band", () => {
    expect(parseRequest("shortwave").presetId).toBe("am-shortwave");
    expect(parseRequest("shortwave radio").presetId).toBe("am-shortwave");
  });

  it("understands a request for a time signal", () => {
    expect(parseRequest("the time signal").presetId).toBe("wwv-10");
    expect(parseRequest("WWV").presetId).toBe("wwv-10");
  });

  it("understands morse code", () => {
    expect(parseRequest("morse code").presetId).toBe("cw-20m");
  });

  it("understands FT8", () => {
    const parsed = parseRequest("FT8");
    expect(parsed.presetId).toBe("ft8-20");
    expect(parsed.explanation.length).toBeGreaterThan(5);
  });

  it("says so when we offer the nearest thing to WSPR", () => {
    const parsed = parseRequest("wspr");
    expect(parsed.notes.length).toBeGreaterThan(0);
    expect(parsed.notes.join(" ")).toMatch(/WSPR/i);
  });

  it("understands a frequency written in megahertz", () => {
    const parsed = parseRequest("14.2 MHz");
    expect(parsed.frequencyKHz).toBe(14200);
    expect(parsed.mode).toBe("usb");
  });

  it("understands a frequency written in kilohertz", () => {
    expect(parseRequest("7200 khz").frequencyKHz).toBe(7200);
  });

  it("asks for a mode when a frequency is given without one", () => {
    const parsed = parseRequest("5.9 MHz");
    expect(parsed.frequencyKHz).toBe(5900);
    expect(parsed.mode).toBeNull();
    expect(parsed.notes.join(" ")).toMatch(/mode/i);
    expect(parsed.suggestions).toContain("AM");
  });

  it("understands a request for a quiet receiver, and says what it chose", () => {
    const parsed = parseRequest("a quiet receiver");
    expect(parsed.preferQuiet).toBe(true);
    expect(parsed.presetId).toBe("20m");
    expect(parsed.notes.join(" ")).toMatch(/did not name a band/i);
  });

  it("understands a quiet band", () => {
    const parsed = parseRequest("quiet 40m");
    expect(parsed.presetId).toBe("40m");
    expect(parsed.preferQuiet).toBe(true);
  });

  it("does not turn a sentence it does not understand into a choice", () => {
    const parsed = parseRequest("make me a sandwich");
    expect(parsed.presetId).toBeNull();
    expect(parsed.frequencyKHz).toBeNull();
    expect(parsed.explanation).toMatch(/could not/i);
    expect(parsed.suggestions.length).toBeGreaterThan(0);
  });

  it("does not invent a frequency for an empty request", () => {
    const parsed = parseRequest("   ");
    expect(parsed.presetId).toBeNull();
    expect(parsed.frequencyKHz).toBeNull();
  });

  it("notices a region even when it cannot use it", () => {
    const parsed = parseRequest("make me a sandwich in Asia");
    expect(parsed.region?.id).toBe("asia");
    expect(parsed.presetId).toBeNull();
  });

  it("keeps a mode the visitor named", () => {
    const parsed = parseRequest("20m in lsb");
    expect(parsed.mode).toBe("lsb");
  });
});

describe("matchesRegion", () => {
  const europe = REGIONS.find((region) => region.id === "europe")!;
  const oceania = REGIONS.find((region) => region.id === "oceania")!;
  const northAmerica = REGIONS.find((region) => region.id === "north-america")!;
  const asia = REGIONS.find((region) => region.id === "asia")!;
  const middleEast = REGIONS.find((region) => region.id === "middle-east")!;

  it("matches a receiver whose location names a European country", () => {
    expect(matchesRegion("Assen | Netherlands", europe)).toBe(true);
    expect(matchesRegion("Berlin | Germany", europe)).toBe(true);
  });

  it("does not match a receiver somewhere else", () => {
    expect(matchesRegion("Sydney | Australia", europe)).toBe(false);
  });

  it("matches everything when no region was asked for", () => {
    expect(matchesRegion("Sydney | Australia", null)).toBe(true);
  });

  it("matches the name an operator wrote in their own language", () => {
    expect(matchesRegion("Chichester UK", europe)).toBe(true);
    expect(matchesRegion("Somewhere, Deutschland", europe)).toBe(true);
    expect(matchesRegion("Jokela, Suomi", europe)).toBe(true);
  });

  it("matches a sub-national name when no country was published", () => {
    expect(matchesRegion("Half Moon Bay, California", northAmerica)).toBe(true);
    expect(matchesRegion("Kitchener, Ontario", northAmerica)).toBe(true);
    expect(matchesRegion("Hobart, Tasmania", oceania)).toBe(true);
  });

  it("does not mistake one place for another", () => {
    // "romania" contains "oman", and "indiana" contains "india".
    expect(matchesRegion("Bucharest, Romania", middleEast)).toBe(false);
    expect(matchesRegion("Edinburgh, Indiana USA", asia)).toBe(false);
    // "wales" inside "new south wales" is New South Wales.
    expect(matchesRegion("Sydney, New South Wales, Australia", europe)).toBe(false);
    expect(matchesRegion("Sydney, New South Wales, Australia", oceania)).toBe(true);
    // ...but Wales is still Wales.
    expect(matchesRegion("Merthyr Tydfil, South Wales, UK", europe)).toBe(true);
  });

  it("does not match a short name inside a longer word", () => {
    expect(matchesRegion("Edogawa-ku, Tokyo, Japan", europe)).toBe(false);
  });
});
