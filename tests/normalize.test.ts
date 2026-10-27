import { describe, expect, it } from "vitest";

import {
  isUsableDirectoryPayload,
  normalizeDirectory,
  normalizeReceiver,
  parseAntennaConnected,
  parseBands,
  parseSnr,
  plainText,
} from "@/core/normalize";
import fixture from "./fixtures/directory.json";

describe("normalizeReceiver", () => {
  it("keeps the fields the interface relies on", () => {
    const receiver = normalizeReceiver({
      id: "abc",
      name: "Some Kiwi",
      loc: "Assen | Netherlands",
      users: 2,
      users_max: 8,
      snr: [41, 37],
      bands: [0, 30_000_000],
      url: "http://example.test:8073/",
      ext_api: 4,
      ant_connected: true,
      flagged: false,
      uptime: 417_338,
      freq_offset: 0,
      status: "active",
    })!;

    expect(receiver.id).toBe("abc");
    expect(receiver.name).toBe("Some Kiwi");
    expect(receiver.location).toBe("Assen | Netherlands");
    expect(receiver.users).toBe(2);
    expect(receiver.usersMax).toBe(8);
    expect(receiver.freeSlots).toBe(6);
    expect(receiver.snrDb).toBe(41);
    expect(receiver.minHz).toBe(0);
    expect(receiver.maxHz).toBe(30_000_000);
    expect(receiver.extApi).toBe(4);
    expect(receiver.antennaConnected).toBe(true);
    expect(receiver.flagged).toBe(false);
    expect(receiver.uptimeSeconds).toBe(417_338);
    expect(receiver.directoryState).toBe("active");
  });

  it("drops the trailing slash from the address", () => {
    const receiver = normalizeReceiver({ url: "http://example.test:8073/" })!;
    expect(receiver.url).toBe("http://example.test:8073");
  });

  it("refuses a record without a usable address", () => {
    expect(normalizeReceiver({ name: "no url" })).toBeNull();
    expect(normalizeReceiver({ url: "   " })).toBeNull();
    expect(normalizeReceiver({ url: "ftp://example.test" })).toBeNull();
    expect(normalizeReceiver(null)).toBeNull();
    expect(normalizeReceiver("nonsense")).toBeNull();
    expect(normalizeReceiver([])).toBeNull();
  });

  it("uses the address as the id when no id is published", () => {
    const receiver = normalizeReceiver({ url: "http://example.test:8073" })!;
    expect(receiver.id).toBe("http://example.test:8073");
  });

  it("leaves unknown values unknown instead of inventing zeroes", () => {
    const receiver = normalizeReceiver({ url: "http://example.test:8073" })!;
    expect(receiver.users).toBeNull();
    expect(receiver.usersMax).toBeNull();
    expect(receiver.freeSlots).toBeNull();
    expect(receiver.snrDb).toBeNull();
    expect(receiver.minHz).toBeNull();
    expect(receiver.maxHz).toBeNull();
    expect(receiver.extApi).toBeNull();
    expect(receiver.antennaConnected).toBeNull();
    expect(receiver.directoryState).toBe("unknown");
  });

  it("reads the antenna flag as a boolean or as 0/1", () => {
    expect(parseAntennaConnected(true)).toBe(true);
    expect(parseAntennaConnected(1)).toBe(true);
    expect(parseAntennaConnected(false)).toBe(false);
    expect(parseAntennaConnected(0)).toBe(false);
    expect(parseAntennaConnected("yes")).toBeNull();
    expect(parseAntennaConnected(undefined)).toBeNull();
  });

  it("only accepts a sensible tuning range", () => {
    expect(parseBands([0, 30_000_000])).toEqual({ minHz: 0, maxHz: 30_000_000 });
    expect(parseBands([30_000_000, 0])).toEqual({ minHz: null, maxHz: null });
    expect(parseBands([0])).toEqual({ minHz: null, maxHz: null });
    expect(parseBands(undefined)).toEqual({ minHz: null, maxHz: null });
    expect(parseBands(["x", "y"])).toEqual({ minHz: null, maxHz: null });
  });

  it("reads the signal strength from any of the published shapes", () => {
    expect(parseSnr({ snr_all: 44 })).toBe(44);
    expect(parseSnr({ snr: [39, 35] })).toBe(39);
    expect(parseSnr({ snr: 22 })).toBe(22);
    expect(parseSnr({})).toBeNull();
  });

  it("removes markup from operator supplied text", () => {
    expect(plainText("Active loop antenna <b>PAHGOR</b>")).toBe("Active loop antenna PAHGOR");
    expect(plainText("  spaced   out  ")).toBe("spaced out");
    expect(plainText(undefined)).toBe("");
  });

  it("reads the state the directory publishes", () => {
    expect(normalizeReceiver({ url: "http://a.test", status: "active" })!.directoryState).toBe(
      "active",
    );
    expect(normalizeReceiver({ url: "http://a.test", offline: true })!.directoryState).toBe(
      "offline",
    );
    expect(normalizeReceiver({ url: "http://a.test" })!.directoryState).toBe("unknown");
  });
});

describe("normalizeDirectory", () => {
  const normalised = normalizeDirectory(fixture);

  it("keeps the usable records and counts the rest", () => {
    expect(normalised.receivers).toHaveLength(8);
    expect(normalised.skipped).toBe(1);
    expect(normalised.receivers.map((r) => r.id)).not.toContain("aaaa0008");
  });

  it("reads the freshness the upstream document publishes", () => {
    expect(normalised.fetchedAt).toBe("2026-10-27T21:00:28.000Z");
    expect(normalised.reportedTotal).toBe(9);
  });

  it("survives a document that is not what we expected", () => {
    expect(normalizeDirectory(null).receivers).toHaveLength(0);
    expect(normalizeDirectory({ receivers: "nope" }).receivers).toHaveLength(0);
    expect(normalizeDirectory({ receivers: [null, 3, {}] }).skipped).toBe(3);
  });
});

describe("isUsableDirectoryPayload", () => {
  it("accepts a document with usable receivers", () => {
    expect(isUsableDirectoryPayload(fixture)).toBe(true);
  });

  it("rejects anything we could not use", () => {
    expect(isUsableDirectoryPayload({ receivers: [] })).toBe(false);
    expect(isUsableDirectoryPayload({ receivers: [{ name: "no url" }] })).toBe(false);
    expect(isUsableDirectoryPayload(null)).toBe(false);
    expect(isUsableDirectoryPayload("")).toBe(false);
    expect(isUsableDirectoryPayload({})).toBe(false);
  });
});
