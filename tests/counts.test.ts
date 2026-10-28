import { describe, expect, it } from "vitest";

import {
  COMPATIBLE_EXPLANATION,
  describeDatasetCount,
  describeEligibleCount,
  describeShowingCount,
  FIGURES_PROVENANCE,
  type CountContext,
} from "@/core/counts";
import { formatFrequencyKHz } from "@/core/format";

/**
 * A dataset with known totals:
 *
 * - 10 records in all
 * - 8 whose advertised bands include 14.200 MHz
 * - 6 that can actually serve it (the other two are full, one is flagged and
 *   one has a disconnected antenna)
 * - 5 of those are shown
 */
const context: CountContext = {
  listed: 10,
  compatible: 6,
  shown: 5,
  frequencyKHz: 14200,
  origin: "live",
  asOf: "2026-10-28T19:00:00.000Z",
};

describe("the counts on the page", () => {
  it("says how many receivers the list on screen holds", () => {
    const line = describeDatasetCount(context);
    expect(line).toContain("10 receivers");
    expect(line).toContain("listed in the directory");
    expect(line).not.toContain("saved copy");
  });

  it("says how many of them could serve the frequency", () => {
    const line = describeEligibleCount(context);
    expect(line).toContain("6 of the 10 listed receivers");
    expect(line).toContain("14.200 MHz");
  });

  it("says how many are on screen, out of how many there are", () => {
    expect(describeShowingCount({ showing: 10, available: 789 })).toBe(
      "Showing 10 of 789 suitable receivers.",
    );
    expect(describeShowingCount({ showing: 20, available: 789 })).toBe(
      "Showing 20 of 789 suitable receivers.",
    );
  });

  it("says when everything is on screen", () => {
    expect(describeShowingCount({ showing: 789, available: 789 })).toBe(
      "Showing all 789 suitable receivers.",
    );
  });

  it("does not repeat the eligible count when the visitor's own filters apply", () => {
    expect(describeShowingCount({ showing: 10, available: 120, filtered: true })).toBe(
      "Showing 10 of 120 that match your current filters.",
    );
    expect(describeShowingCount({ showing: 120, available: 120, filtered: true })).toBe(
      "Showing all 120 that match your current filters.",
    );
  });

  it("explains what 'can serve' means", () => {
    expect(COMPATIBLE_EXPLANATION).toContain("advertised band");
    expect(COMPATIBLE_EXPLANATION).toContain("free slot");
    expect(COMPATIBLE_EXPLANATION).toContain("operator flag");
  });

  it("says where the per-receiver figures come from", () => {
    expect(FIGURES_PROVENANCE).toContain("directory listing");
    expect(FIGURES_PROVENANCE).toContain("not a live check");
  });
});

describe("when the saved copy is on screen", () => {
  const snapshot: CountContext = {
    ...context,
    listed: 868,
    compatible: 789,
    shown: 5,
    origin: "snapshot",
    asOf: "2026-10-28T06:00:00.000Z",
  };

  it("calls the data a saved copy, never the live directory", () => {
    expect(describeDatasetCount(snapshot)).toContain("saved copy");
    expect(describeDatasetCount(snapshot)).not.toContain("updated");
    expect(describeEligibleCount(snapshot)).toContain("in the saved copy");
    expect(describeEligibleCount(snapshot)).not.toContain("listed receivers");
  });

  it("still counts the same three things", () => {
    const line = describeEligibleCount(snapshot);
    expect(line).toContain("789");
    expect(line).toContain("868");
    expect(line).toContain("14.200 MHz");
  });
});

describe("formatFrequencyKHz", () => {
  it("shows megahertz with three decimals", () => {
    expect(formatFrequencyKHz(14200)).toBe("14.200 MHz");
    expect(formatFrequencyKHz(10000)).toBe("10.000 MHz");
    expect(formatFrequencyKHz(6000)).toBe("6.000 MHz");
  });
});
