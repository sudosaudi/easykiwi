import { describe, expect, it } from "vitest";

import {
  CACHE_KEY,
  cacheAgeMs,
  clearCache,
  describeAge,
  isFresh,
  readCache,
  writeCache,
  type StorageLike,
} from "@/core/cache";
import fixture from "./fixtures/directory.json";

/** A tiny in-memory stand-in for localStorage. */
function memoryStorage(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

describe("writeCache", () => {
  it("stores a payload that can be used", () => {
    const storage = memoryStorage();
    expect(writeCache(storage, fixture, 1000)).toBe(true);
    expect(storage.map.get(CACHE_KEY)).toBeTruthy();
  });

  it("refuses to replace a good copy with an empty download", () => {
    const storage = memoryStorage();
    writeCache(storage, fixture, 1000);
    const before = storage.map.get(CACHE_KEY);

    expect(writeCache(storage, { receivers: [] }, 2000)).toBe(false);
    expect(storage.map.get(CACHE_KEY)).toBe(before);
  });

  it("refuses to replace a good copy with a broken download", () => {
    const storage = memoryStorage();
    writeCache(storage, fixture, 1000);
    const before = storage.map.get(CACHE_KEY);

    expect(writeCache(storage, { receivers: [{ name: "no url" }] }, 2000)).toBe(false);
    expect(writeCache(storage, "not json at all", 2000)).toBe(false);
    expect(writeCache(storage, null, 2000)).toBe(false);
    expect(storage.map.get(CACHE_KEY)).toBe(before);
  });

  it("does nothing without storage", () => {
    expect(writeCache(null, fixture, 1000)).toBe(false);
  });
});

describe("readCache", () => {
  it("reads back what was stored", () => {
    const storage = memoryStorage();
    writeCache(storage, fixture, 1000);
    const cached = readCache(storage);
    expect(cached?.savedAt).toBe(1000);
    expect(cached?.payload).toEqual(fixture);
  });

  it("ignores a copy that was damaged", () => {
    const storage = memoryStorage();
    storage.map.set(CACHE_KEY, "{not json");
    expect(readCache(storage)).toBeNull();

    storage.map.set(CACHE_KEY, JSON.stringify({ savedAt: "soon", payload: fixture }));
    expect(readCache(storage)).toBeNull();

    storage.map.set(CACHE_KEY, JSON.stringify({ savedAt: 1, payload: { receivers: [] } }));
    expect(readCache(storage)).toBeNull();
  });

  it("returns null when there is nothing stored", () => {
    expect(readCache(memoryStorage())).toBeNull();
    expect(readCache(null)).toBeNull();
  });
});

describe("freshness", () => {
  it("calls a copy fresh for half an hour", () => {
    const storage = memoryStorage();
    writeCache(storage, fixture, 0);
    const cached = readCache(storage)!;

    expect(isFresh(cached, 10 * 60 * 1000)).toBe(true);
    expect(isFresh(cached, 31 * 60 * 1000)).toBe(false);
    expect(cacheAgeMs(cached, 5 * 60 * 1000)).toBe(5 * 60 * 1000);
  });
});

describe("clearCache", () => {
  it("forgets the copy", () => {
    const storage = memoryStorage();
    writeCache(storage, fixture, 0);
    clearCache(storage);
    expect(readCache(storage)).toBeNull();
  });
});

describe("describeAge", () => {
  it("describes an age in words", () => {
    expect(describeAge(30_000)).toBe("less than a minute ago");
    expect(describeAge(60_000)).toBe("1 minute ago");
    expect(describeAge(5 * 60_000)).toBe("5 minutes ago");
    expect(describeAge(60 * 60_000)).toBe("1 hour ago");
    expect(describeAge(3 * 60 * 60_000)).toBe("3 hours ago");
    expect(describeAge(25 * 60 * 60_000)).toBe("1 day ago");
  });
});
