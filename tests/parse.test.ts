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
});
