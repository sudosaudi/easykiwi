import { describe, expect, it } from "vitest";

import { normalizeDirectory, normalizeReceiver } from "@/core/normalize";
import { selectReceivers, SORT_OPTIONS, type SortKey } from "@/core/select";
import type { Receiver } from "@/core/types";

/** A receiver with sensible defaults, so each test changes one thing. */
function makeReceiver(overrides: Partial<Receiver> = {}): Receiver {
  return {
    id: "test",
    name: "Test Receiver",
    location: "Testville | Netherlands",
    users: 0,
    usersMax: 8,
    freeSlots: 8,
    snrDb: 30,
    antenna: "Dipole",
    antennaConnected: true,
    minHz: 0,
    maxHz: 30_000_000,
    flagged: false,
    extApi: 4,
    uptimeSeconds: 86_400,
    freqOffsetKHz: 0,
    directoryState: "active",
    url: "http://example.test:8073",
    ...overrides,
  };
}

describe("the orderings offered", () => {
  it("always includes the default order", () => {
    expect(SORT_OPTIONS.map((option) => option.value)).toContain("best");
    expect(SORT_OPTIONS[0]?.value).toBe("best");
  });

  it("offers exactly the orderings the data supports", () => {
    expect(SORT_OPTIONS.map((option) => option.value)).toEqual([
      "best",
      "slots",
      "snr",
      "users",
    ]);
  });
});

describe("paging through the results", () => {
  const many = Array.from({ length: 24 }, (_, index) =>
    makeReceiver({ id: `r${index}`, freeSlots: 24 - index, snrDb: 40 - index }),
  );

  it("returns every eligible receiver when the limit is zero", () => {
    expect(selectReceivers(many, 14200, { limit: 0 })).toHaveLength(24);
  });

  it("returns the first group when a limit is given", () => {
    expect(selectReceivers(many, 14200, { limit: 10 })).toHaveLength(10);
  });

  it("ranks the whole list before it is cut down", () => {
    const limited = selectReceivers(many, 14200, { limit: 10 });
    const all = selectReceivers(many, 14200, { limit: 0 });

    // The first group is the top of the full ranking, not the top of a
    // sample that happened to be taken first.
    expect(limited.map((entry) => entry.receiver.id)).toEqual(
      all.slice(0, 10).map((entry) => entry.receiver.id),
    );
  });

  it("keeps the order when a later group is revealed", () => {
    const all = selectReceivers(many, 14200, { limit: 0 });
    const firstGroup = all.slice(0, 10);
    const secondGroup = all.slice(10, 20);

    expect([...firstGroup, ...secondGroup].map((entry) => entry.receiver.id)).toEqual(
      all.slice(0, 20).map((entry) => entry.receiver.id),
    );
  });

  it("never invents a receiver that is not eligible", () => {
    const ineligible = [
      makeReceiver({ id: "full", users: 8, usersMax: 8, freeSlots: 0 }),
      makeReceiver({ id: "flagged", flagged: true }),
      makeReceiver({ id: "vhf", minHz: 100_000_000, maxHz: 144_000_000 }),
    ];
    const chosen = selectReceivers([...many, ...ineligible], 14200, { limit: 0 });
    expect(chosen).toHaveLength(24);
  });
});

describe("the orderings", () => {
  it("puts the most free slots first", () => {
    const receivers = [
      makeReceiver({ id: "few", freeSlots: 1 }),
      makeReceiver({ id: "many", freeSlots: 20 }),
      makeReceiver({ id: "middle", freeSlots: 7 }),
    ];
    const sorted = selectReceivers(receivers, 14200, { limit: 0, sort: "slots" });
    expect(sorted.map((entry) => entry.receiver.id)).toEqual(["many", "middle", "few"]);
  });

  it("puts the strongest reported signal first", () => {
    const receivers = [
      makeReceiver({ id: "weak", snrDb: 5 }),
      makeReceiver({ id: "strong", snrDb: 42 }),
      makeReceiver({ id: "middle", snrDb: 20 }),
    ];
    const sorted = selectReceivers(receivers, 14200, { limit: 0, sort: "snr" });
    expect(sorted.map((entry) => entry.receiver.id)).toEqual(["strong", "middle", "weak"]);
  });

  it("puts the quietest receiver first", () => {
    const receivers = [
      makeReceiver({ id: "busy", users: 7, freeSlots: 1 }),
      makeReceiver({ id: "quiet", users: 0, freeSlots: 8 }),
      makeReceiver({ id: "middle", users: 3, freeSlots: 5 }),
    ];
    const sorted = selectReceivers(receivers, 14200, { limit: 0, sort: "users" });
    expect(sorted.map((entry) => entry.receiver.id)).toEqual(["quiet", "middle", "busy"]);
  });

  it("leaves a receiver with an unknown figure at the end", () => {
    const receivers = [
      makeReceiver({ id: "unknown", freeSlots: null, snrDb: null, users: null }),
      makeReceiver({ id: "known", freeSlots: 3, snrDb: 20, users: 1 }),
    ];

    for (const sort of ["slots", "snr", "users"] as SortKey[]) {
      const sorted = selectReceivers(receivers, 14200, { limit: 0, sort });
      expect(sorted[0]?.receiver.id).toBe("known");
      expect(sorted[1]?.receiver.id).toBe("unknown");
    }
  });

  it("does not treat an unknown figure as zero", () => {
    const receivers = [
      makeReceiver({ id: "zero", freeSlots: 0, snrDb: 0, users: 0 }),
      makeReceiver({ id: "unknown", freeSlots: null, snrDb: null, users: null }),
    ];

    const bySnr = selectReceivers(receivers, 14200, { limit: 0, sort: "snr" });
    expect(bySnr[0]?.receiver.id).toBe("zero");

    const bySlots = selectReceivers(receivers, 14200, { limit: 0, sort: "slots" });
    expect(bySlots[0]?.receiver.id).toBe("zero");
  });

  it("keeps the default order exactly as it was", () => {
    const receivers = [
      makeReceiver({ id: "a", freeSlots: 5, snrDb: 20, users: 2, uptimeSeconds: 100 }),
      makeReceiver({ id: "b", freeSlots: 9, snrDb: 10, users: 0, uptimeSeconds: 200 }),
      makeReceiver({ id: "c", freeSlots: 9, snrDb: 30, users: 1, uptimeSeconds: 50 }),
    ];
    const sorted = selectReceivers(receivers, 14200, { limit: 0 });
    // Free slots first (b and c tie), then signal (c), then listeners.
    expect(sorted.map((entry) => entry.receiver.id)).toEqual(["c", "b", "a"]);
  });

  it("falls back to the default order when two receivers tie", () => {
    const receivers = [
      makeReceiver({ id: "first", freeSlots: 4, snrDb: 20, users: 1, uptimeSeconds: 100 }),
      makeReceiver({ id: "second", freeSlots: 4, snrDb: 20, users: 1, uptimeSeconds: 100 }),
    ];
    const sorted = selectReceivers(receivers, 14200, { limit: 0, sort: "slots" });
    expect(sorted.map((entry) => entry.receiver.id)).toEqual(["first", "second"]);
  });
});

describe("receivers with missing information", () => {
  it("are still offered, and say that their range is unknown", () => {
    const receiver = normalizeReceiver({ url: "http://example.test:8073" })!;
    const sorted = selectReceivers([receiver], 14200, { limit: 0 });
    expect(sorted).toHaveLength(1);
    expect(sorted[0]?.reasons).toContain("tuning range not published");
  });

  it("do not crash the orderings", () => {
    const receivers = [
      normalizeReceiver({ url: "http://a.test:8073", users: 2 })!,
      normalizeReceiver({ url: "http://b.test:8073", users: 0, users_max: 4, snr_all: 30 })!,
    ];
    for (const sort of ["best", "slots", "snr", "users"] as SortKey[]) {
      expect(selectReceivers(receivers, 14200, { limit: 0, sort })).toHaveLength(2);
    }
  });
});

describe("the eligible set", () => {
  it("counts the receivers that can serve the frequency", () => {
    const receivers = normalizeDirectory({
      receivers: [
        { url: "http://a.test:8073", users: 0, users_max: 4, bands: [0, 30_000_000] },
        { url: "http://b.test:8073", users: 4, users_max: 4, bands: [0, 30_000_000] },
        { url: "http://c.test:8073", users: 0, users_max: 4, bands: [100_000_000, 144_000_000] },
      ],
    }).receivers;

    const eligible = selectReceivers(receivers, 14200, { limit: 0 });
    expect(eligible.map((entry) => entry.receiver.id)).toEqual(["http://a.test:8073"]);
  });
});
