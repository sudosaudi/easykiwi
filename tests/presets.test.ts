import { describe, expect, it } from "vitest";

import { MODES } from "@/core/types";
import { getPreset, PRESETS, presetsByCategory } from "@/core/presets";

describe("the presets", () => {
  it("are all present and all different", () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(5);
    const ids = PRESETS.map((preset) => preset.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("use modes the front-end understands", () => {
    for (const preset of PRESETS) {
      expect(MODES).toContain(preset.mode);
    }
  });

  it("sit inside the shortwave range", () => {
    for (const preset of PRESETS) {
      expect(preset.frequencyKHz).toBeGreaterThan(3000);
      expect(preset.frequencyKHz).toBeLessThan(30_000);
    }
  });

  it("explain themselves in ordinary words", () => {
    for (const preset of PRESETS) {
      expect(preset.title.length).toBeGreaterThan(3);
      expect(preset.summary.length).toBeGreaterThan(20);
      expect(preset.whatYouHear.length).toBeGreaterThan(40);
      expect(preset.whyThisMode.length).toBeGreaterThan(30);
      expect(preset.goodToKnow.length).toBeGreaterThan(30);
      expect(preset.bandLabel.length).toBeGreaterThan(3);
    }
  });

  it("link to something stable and external", () => {
    for (const preset of PRESETS) {
      expect(preset.learnMore).toBeDefined();
      expect(preset.learnMore!.href.startsWith("https://")).toBe(true);
    }
  });

  it("keep the frequency inside the band they advertise", () => {
    for (const preset of PRESETS) {
      expect(preset.frequencyKHz).toBeGreaterThanOrEqual(preset.bandMinKHz);
      expect(preset.frequencyKHz).toBeLessThanOrEqual(preset.bandMaxKHz);
    }
  });

  it("only use an extension where it really helps", () => {
    const withExtension = PRESETS.filter((preset) => preset.extension);
    expect(withExtension.map((preset) => preset.id)).toEqual(["ft8-20"]);
  });
});

describe("getPreset", () => {
  it("finds a preset by id", () => {
    expect(getPreset("20m")?.frequencyKHz).toBe(14200);
  });

  it("returns nothing for an unknown id", () => {
    expect(getPreset("nonsense")).toBeUndefined();
    expect(getPreset(null)).toBeUndefined();
    expect(getPreset("")).toBeUndefined();
  });
});

describe("presetsByCategory", () => {
  it("shows every preset exactly once", () => {
    const grouped = presetsByCategory();
    const all = grouped.flatMap((group) => group.presets);
    expect(all).toHaveLength(PRESETS.length);
    expect(new Set(all.map((preset) => preset.id)).size).toBe(PRESETS.length);
  });

  it("gives every category a title and a blurb", () => {
    for (const group of presetsByCategory()) {
      expect(group.title.length).toBeGreaterThan(3);
      expect(group.blurb.length).toBeGreaterThan(20);
    }
  });
});
