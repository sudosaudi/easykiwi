import { describe, expect, it } from "vitest";

import { normalizeDirectory, normalizeReceiver } from "@/core/normalize";
import { REGIONS } from "@/core/regions";
import {
  coverageOf,
  countUsableReceivers,
  exclusionReason,
  reasonsFor,
  selectReceivers,
} from "@/core/select";
import type { Receiver } from "@/core/types";
import fixture from "./fixtures/directory.json";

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
    freqOffsetHz: 0,
    directoryState: "active",
    url: "http://example.test:8073",
    ...overrides,
  };
}

const europe = REGIONS.find((region) => region.id === "europe")!;

describe("coverageOf", () => {
  it("knows when a receiver covers the frequency", () => {
    expect(coverageOf(makeReceiver(), 14_200_000)).toBe("covers");
  });

  it("knows when it does not", () => {
    expect(coverageOf(makeReceiver({ minHz: 100_000_000, maxHz: 144_000_000 }), 14_200_000)).toBe(
      "outside",
    );
  });

  it("says so when the receiver does not publish a range", () => {
    expect(coverageOf(makeReceiver({ minHz: null, maxHz: null }), 14_200_000)).toBe("unknown");
  });
});

describe("exclusionReason", () => {
  it("lets a good receiver through", () => {
    expect(exclusionReason(makeReceiver(), 14_200_000)).toBeNull();
  });

  it("drops a receiver with no free slots", () => {
    const full = makeReceiver({ users: 8, usersMax: 8, freeSlots: 0 });
    expect(exclusionReason(full, 14_200_000)).toMatch(/no free slots/);
  });

  it("drops a receiver that cannot reach the frequency", () => {
    const vhf = makeReceiver({ minHz: 100_000_000, maxHz: 144_000_000 });
    expect(exclusionReason(vhf, 14_200_000)).toMatch(/cannot reach/);
  });

  it("drops a receiver whose antenna is down", () => {
    const broken = makeReceiver({ antennaConnected: false });
    expect(exclusionReason(broken, 14_200_000)).toMatch(/antenna/);
  });

  it("drops a receiver whose dial scale is shifted", () => {
    const shifted = makeReceiver({ freqOffsetHz: 45066.565 });
    expect(exclusionReason(shifted, 14_200_000)).toMatch(/offset/);
  });

  it("keeps a receiver whose dial is off by less than a tenth of a kilohertz", () => {
    // The directory publishes the offset in hertz. A receiver that is a
    // hundredth of a hertz out is not out at all, and used to be dropped.
    const barely = makeReceiver({ freqOffsetHz: -0.01 });
    expect(exclusionReason(barely, 14_200_000)).toBeNull();
  });

  it("drops a receiver the operator flagged", () => {
    expect(exclusionReason(makeReceiver({ flagged: true }), 14_200_000)).toMatch(/flagged/);
  });

  it("drops a receiver the directory says is offline", () => {
    const offline = makeReceiver({ directoryState: "offline" });
    expect(exclusionReason(offline, 14_200_000)).toMatch(/offline/);
  });

  it("keeps a receiver whose range is unknown", () => {
    const unknown = makeReceiver({ minHz: null, maxHz: null });
    expect(exclusionReason(unknown, 14_200_000)).toBeNull();
  });
});

describe("selectReceivers", () => {
  const receivers = normalizeDirectory(fixture).receivers;

  it("offers the receivers that can actually serve the request", () => {
    const chosen = selectReceivers(receivers, 14200, { limit: 0 });
    const ids = chosen.map((entry) => entry.receiver.id);

    expect(ids).toContain("aaaa0001");
    expect(ids).not.toContain("aaaa0002"); // full
    expect(ids).not.toContain("aaaa0003"); // flagged
    expect(ids).not.toContain("aaaa0004"); // antenna down
    expect(ids).not.toContain("aaaa0005"); // VHF only
    expect(ids).not.toContain("aaaa0006"); // shifted scale
    expect(ids).not.toContain("aaaa0009"); // offline
  });

  it("puts the receivers with the most free slots first", () => {
    const many = [
      makeReceiver({ id: "one", freeSlots: 1, users: 7, usersMax: 8 }),
      makeReceiver({ id: "two", freeSlots: 8, users: 0, usersMax: 8 }),
    ];
    const chosen = selectReceivers(many, 14200, { limit: 0 });
    expect(chosen[0]?.receiver.id).toBe("two");
  });

  it("prefers the better signal when the slots are equal", () => {
    const two = [
      makeReceiver({ id: "weak", snrDb: 8 }),
      makeReceiver({ id: "strong", snrDb: 40 }),
    ];
    const chosen = selectReceivers(two, 14200, { limit: 0 });
    expect(chosen[0]?.receiver.id).toBe("strong");
  });

  it("prefers the emptier receiver when the signal is equal", () => {
    const two = [
      makeReceiver({ id: "busy", users: 3, freeSlots: 5 }),
      makeReceiver({ id: "empty", users: 0, freeSlots: 8 }),
    ];
    const chosen = selectReceivers(two, 14200, { limit: 0 });
    expect(chosen[0]?.receiver.id).toBe("empty");
  });

  it("keeps the order stable for identical receivers", () => {
    const two = [
      makeReceiver({ id: "b", name: "Bravo" }),
      makeReceiver({ id: "a", name: "Alpha" }),
    ];
    const chosen = selectReceivers(two, 14200, { limit: 0 });
    expect(chosen.map((entry) => entry.receiver.id)).toEqual(["a", "b"]);
  });

  it("honours the limit", () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      makeReceiver({ id: `r${index}`, freeSlots: index }),
    );
    expect(selectReceivers(many, 14200, { limit: 5 })).toHaveLength(5);
  });

  it("only keeps empty receivers when a quiet receiver was asked for", () => {
    const mixed = [
      makeReceiver({ id: "busy", users: 3, freeSlots: 5 }),
      makeReceiver({ id: "empty", users: 0, freeSlots: 8 }),
    ];
    const quiet = selectReceivers(mixed, 14200, { limit: 0, preferQuiet: true });
    expect(quiet.map((entry) => entry.receiver.id)).toEqual(["empty"]);
  });

  it("falls back to every receiver when none of them is empty", () => {
    const busy = [makeReceiver({ id: "busy", users: 3, freeSlots: 5 })];
    const quiet = selectReceivers(busy, 14200, { limit: 0, preferQuiet: true });
    expect(quiet).toHaveLength(1);
  });

  it("filters by the region the visitor asked for", () => {
    const chosen = selectReceivers(receivers, 14200, { limit: 0, region: europe });
    const ids = chosen.map((entry) => entry.receiver.id);
    expect(ids).toContain("aaaa0001"); // Netherlands
    expect(ids).not.toContain("aaaa0005"); // Australia
  });

  it("counts every receiver that could serve the request", () => {
    expect(countUsableReceivers(receivers, 14200)).toBe(
      receivers.filter((receiver) => exclusionReason(receiver, 14_200_000) === null).length,
    );
  });
});

describe("reasonsFor", () => {
  it("only says what the data supports", () => {
    const receiver = normalizeReceiver({
      url: "http://example.test",
      users: 0,
      users_max: 4,
      snr_all: 41,
      uptime: 900_000,
      bands: [0, 30_000_000],
    })!;

    // The wording says "listed" because these are directory figures, not a
    // live check of the receiver.
    expect(reasonsFor(receiver)).toEqual([
      "4 free slots listed",
      "no other listeners listed",
      "strong signal (41 dB)",
      "up for 10 days",
    ]);
  });

  it("says nothing when the directory said nothing", () => {
    const receiver = normalizeReceiver({ url: "http://example.test" })!;
    expect(reasonsFor(receiver)).toEqual(["tuning range not published"]);
  });
});
