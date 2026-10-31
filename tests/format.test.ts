import { describe, expect, it } from "vitest";

import { formatFrequencyKHz, formatTimestamp, shortAntenna } from "@/core/format";

describe("shortAntenna", () => {
  it("keeps a short description unchanged", () => {
    expect(shortAntenna("Active loop antenna PAHGOR")).toBe("Active loop antenna PAHGOR");
  });

  it("collapses excessive whitespace", () => {
    expect(shortAntenna("  Wellbrook   ALA1530 \n loop  ")).toBe("Wellbrook ALA1530 loop");
  });

  it("returns nothing for an empty description", () => {
    expect(shortAntenna("")).toBe("");
    expect(shortAntenna("   ")).toBe("");
  });

  it("cuts a long description at a word boundary", () => {
    const long =
      "Apologies for intermittent signal, i need to replace antenna cable through my loft, " +
      "Wellbrook Active Loop Antenna ALA1530LN on home-made stand";
    const short = shortAntenna(long, 80);

    expect(short.length).toBeLessThanOrEqual(83);
    expect(short.endsWith("...")).toBe(true);

    // It ends on a whole word: the head is a prefix of the original, and the
    // character just after the cut is a space.
    const head = short.slice(0, -3).trim();
    expect(long.startsWith(head)).toBe(true);
    expect(long.charAt(head.length)).toBe(" ");
  });

  it("respects the length it is given", () => {
    expect(shortAntenna("a".repeat(200), 40).length).toBeLessThanOrEqual(43);
    expect(shortAntenna("a".repeat(200), 40).endsWith("...")).toBe(true);
  });

  it("does not cut a word in half when there is no space to cut at", () => {
    const short = shortAntenna("x".repeat(120), 20);
    expect(short.endsWith("...")).toBe(true);
    expect(short.length).toBeLessThanOrEqual(23);
  });

  it("leaves a description that is exactly the maximum length alone", () => {
    const exact = "b".repeat(40);
    expect(shortAntenna(exact, 40)).toBe(exact);
  });
});

describe("formatFrequencyKHz", () => {
  it("shows megahertz with three decimals", () => {
    expect(formatFrequencyKHz(14200)).toBe("14.200 MHz");
    expect(formatFrequencyKHz(4625)).toBe("4.625 MHz");
    expect(formatFrequencyKHz(10000)).toBe("10.000 MHz");
  });
});

describe("formatTimestamp", () => {
  it("falls back when there is no usable date", () => {
    expect(formatTimestamp(null)).toBe("recently");
    expect(formatTimestamp("not a date")).toBe("recently");
  });

  it("formats a real date", () => {
    expect(formatTimestamp("2026-10-28T19:00:00.000Z")).toContain("2026");
  });
});
