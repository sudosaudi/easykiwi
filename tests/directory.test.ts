import { describe, expect, it } from "vitest";

import { CACHE_KEY, type StorageLike } from "@/core/cache";
import {
  DirectoryUnavailableError,
  fetchDirectory,
  fetchDirectoryFrom,
  fetchSnapshot,
  LIVE_DIRECTORY_SOURCES,
  type DirectorySource,
} from "@/core/directory";
import { describeFailure, loadDirectory, readCachedDirectory } from "@/core/loadDirectory";
import { buildSnapshot, describeSnapshotDate, parseSnapshot } from "@/core/snapshot";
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

/** A fetch that answers from a table of URLs. */
function fakeFetch(
  responses: Record<string, { status?: number; body?: unknown; fail?: string; jsonFails?: boolean }>,
) {
  const calls: string[] = [];
  const impl = (async (input: string | URL) => {
    const url = String(input);
    calls.push(url);
    const answer = responses[url];
    if (!answer) throw new Error("no answer configured");
    if (answer.fail) throw new Error(answer.fail);
    const status = answer.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => {
        if (answer.jsonFails) throw new SyntaxError("Unexpected token");
        return answer.body;
      },
    } as unknown as Response;
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const PRIMARY = LIVE_DIRECTORY_SOURCES[0]!;
const SECONDARY = LIVE_DIRECTORY_SOURCES[1]!;
const SNAPSHOT_URL = "receivers.snapshot.json";

const snapshot = buildSnapshot(fixture, Date.parse("2026-10-28T06:00:00.000Z"))!;

describe("the live sources", () => {
  it("names a primary and a secondary source, and gives the secondary less time", () => {
    expect(LIVE_DIRECTORY_SOURCES.length).toBeGreaterThanOrEqual(2);
    expect(PRIMARY.url).toContain("cdn.aethersdr.com");
    expect(SECONDARY.url).toContain("kiwisdr.com");
    expect(SECONDARY.timeoutMs).toBeLessThan(PRIMARY.timeoutMs);
  });
});

describe("fetchDirectory", () => {
  it("uses the primary source when it answers", async () => {
    const { impl, calls } = fakeFetch({ [PRIMARY.url]: { body: fixture } });
    const download = await fetchDirectory(impl);
    expect(download.sourceId).toBe(PRIMARY.id);
    expect(download.payload).toEqual(fixture);
    expect(calls).toEqual([PRIMARY.url]);
  });

  it("falls back to the secondary source when the primary fails", async () => {
    const { impl, calls } = fakeFetch({
      [PRIMARY.url]: { fail: "the server answered 403" },
      [SECONDARY.url]: { body: fixture },
    });
    const download = await fetchDirectory(impl);
    expect(download.sourceId).toBe(SECONDARY.id);
    expect(calls).toEqual([PRIMARY.url, SECONDARY.url]);
  });

  it("reports every failure when nothing answers", async () => {
    const { impl } = fakeFetch({
      [PRIMARY.url]: { fail: "the server answered 500" },
      [SECONDARY.url]: { status: 404 },
    });
    await expect(fetchDirectory(impl)).rejects.toBeInstanceOf(DirectoryUnavailableError);

    try {
      await fetchDirectory(impl);
    } catch (error) {
      const failures = (error as DirectoryUnavailableError).failures;
      expect(failures).toHaveLength(2);
      expect(failures[0]?.url).toBe(PRIMARY.url);
      expect(failures[1]?.url).toBe(SECONDARY.url);
    }
  });

  it("rejects an answer that is not JSON", async () => {
    const { impl } = fakeFetch({ [PRIMARY.url]: { jsonFails: true } });
    await expect(fetchDirectoryFrom(PRIMARY, impl)).rejects.toThrow(/not JSON/);
  });

  it("rejects an answer that is not a receiver list", async () => {
    const { impl } = fakeFetch({ [PRIMARY.url]: { body: "not a list at all" } });
    await expect(fetchDirectoryFrom(PRIMARY, impl)).rejects.toThrow(/not a receiver list/);
  });
});

describe("fetchSnapshot", () => {
  it("reads a usable saved copy", async () => {
    const { impl } = fakeFetch({ [SNAPSHOT_URL]: { body: snapshot } });
    const loaded = await fetchSnapshot(impl);
    expect(loaded?.generatedAt).toBe(snapshot.generatedAt);
    expect(loaded?.receivers).toHaveLength(snapshot.receivers.length);
  });

  it("returns nothing when the file is missing or unusable", async () => {
    const missing = fakeFetch({});
    expect(await fetchSnapshot(missing.impl)).toBeNull();

    const broken = fakeFetch({ [SNAPSHOT_URL]: { body: { generatedAt: "x", receivers: [] } } });
    expect(await fetchSnapshot(broken.impl)).toBeNull();
  });
});

describe("loadDirectory", () => {
  it("uses the live list when the primary source answers", async () => {
    const { impl } = fakeFetch({ [PRIMARY.url]: { body: fixture } });
    const result = await loadDirectory({ fetchImpl: impl, storage: null });

    expect(result.state).toBe("ready");
    expect(result.origin).toBe("live");
    expect(result.receivers.length).toBeGreaterThan(0);
    expect(result.stale).toBe(false);
    expect(result.error).toBeNull();
  });

  it("uses the live list when only the secondary source answers", async () => {
    const { impl } = fakeFetch({
      [PRIMARY.url]: { fail: "blocked" },
      [SECONDARY.url]: { body: fixture },
    });
    const result = await loadDirectory({ fetchImpl: impl, storage: null });

    expect(result.state).toBe("ready");
    expect(result.origin).toBe("live");
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.url).toBe(PRIMARY.url);
  });

  it("falls back to the copy that ships with the app when both live sources fail", async () => {
    const { impl } = fakeFetch({
      [PRIMARY.url]: { fail: "blocked" },
      [SECONDARY.url]: { fail: "blocked too" },
      [SNAPSHOT_URL]: { body: snapshot },
    });
    const result = await loadDirectory({ fetchImpl: impl, storage: null });

    expect(result.state).toBe("ready");
    expect(result.origin).toBe("snapshot");
    expect(result.receivers.length).toBeGreaterThan(0);
    expect(result.failures).toHaveLength(2);
    // The saved copy is never presented as a fresh download.
    expect(result.stale).toBe(false);
    expect(result.asOf).toBe(snapshot.generatedAt);
  });

  it("prefers the fresher copy when the browser has a newer one than the shipped copy", async () => {
    const storage = memoryStorage();
    const first = fakeFetch({ [PRIMARY.url]: { body: fixture } });
    await loadDirectory({ fetchImpl: first.impl, storage, now: Date.parse("2026-10-28T12:00:00.000Z") });

    const older = buildSnapshot(fixture, Date.parse("2026-10-01T06:00:00.000Z"))!;
    const second = fakeFetch({
      [PRIMARY.url]: { fail: "blocked" },
      [SECONDARY.url]: { fail: "blocked too" },
      [SNAPSHOT_URL]: { body: older },
    });
    const result = await loadDirectory({ fetchImpl: second.impl, storage });

    expect(result.origin).toBe("cache");
    expect(result.stale).toBe(true);
  });

  it("prefers the shipped copy when it is the newer of the two", async () => {
    const storage = memoryStorage();
    const first = fakeFetch({ [PRIMARY.url]: { body: fixture } });
    await loadDirectory({ fetchImpl: first.impl, storage, now: Date.parse("2026-10-01T12:00:00.000Z") });

    const newer = buildSnapshot(fixture, Date.parse("2026-10-28T06:00:00.000Z"))!;
    const second = fakeFetch({
      [PRIMARY.url]: { fail: "blocked" },
      [SECONDARY.url]: { fail: "blocked too" },
      [SNAPSHOT_URL]: { body: newer },
    });
    const result = await loadDirectory({ fetchImpl: second.impl, storage });

    expect(result.origin).toBe("snapshot");
    expect(result.stale).toBe(false);
  });

  it("fails when there is neither a live list nor a usable saved copy", async () => {
    const { impl } = fakeFetch({
      [PRIMARY.url]: { fail: "blocked" },
      [SECONDARY.url]: { fail: "blocked too" },
      [SNAPSHOT_URL]: { status: 404 },
    });
    const result = await loadDirectory({ fetchImpl: impl, storage: null });

    expect(result.state).toBe("error");
    expect(result.receivers).toHaveLength(0);
    expect(result.error).toContain("cdn.aethersdr.com");
    expect(result.error).toContain("content blocker");
  });

  it("keeps the copy saved in the browser when the refresh fails", async () => {
    const storage = memoryStorage();
    const first = fakeFetch({ [PRIMARY.url]: { body: fixture } });
    await loadDirectory({ fetchImpl: first.impl, storage });

    const second = fakeFetch({
      [PRIMARY.url]: { fail: "blocked" },
      [SECONDARY.url]: { fail: "blocked too" },
      [SNAPSHOT_URL]: { status: 404 },
    });
    const result = await loadDirectory({ fetchImpl: second.impl, storage });

    expect(result.state).toBe("ready");
    expect(result.origin).toBe("cache");
    expect(result.stale).toBe(true);
    expect(result.receivers.length).toBeGreaterThan(0);
    expect(result.error).toContain("We tried");
    expect(result.error).toContain(PRIMARY.url);
  });

  it("never replaces a good saved copy with an empty download", async () => {
    const storage = memoryStorage();
    const first = fakeFetch({ [PRIMARY.url]: { body: fixture } });
    await loadDirectory({ fetchImpl: first.impl, storage });
    const before = storage.map.get(CACHE_KEY);

    const empty = fakeFetch({ [PRIMARY.url]: { body: { receivers: [] } } });
    const result = await loadDirectory({ fetchImpl: empty.impl, storage });

    expect(storage.map.get(CACHE_KEY)).toBe(before);
    expect(result.receivers.length).toBeGreaterThan(0);
  });

  it("does not use a saved copy that has no usable receivers", async () => {
    const { impl } = fakeFetch({
      [PRIMARY.url]: { fail: "blocked" },
      [SECONDARY.url]: { fail: "blocked too" },
      [SNAPSHOT_URL]: { body: { generatedAt: "2026-10-28T06:00:00.000Z", receivers: [] } },
    });
    const result = await loadDirectory({ fetchImpl: impl, storage: null });
    expect(result.state).toBe("error");
  });

  it("saves a fresh download into the browser", async () => {
    const storage = memoryStorage();
    const { impl } = fakeFetch({ [PRIMARY.url]: { body: fixture } });
    await loadDirectory({ fetchImpl: impl, storage });
    expect(storage.map.get(CACHE_KEY)).toBeTruthy();
    expect(readCachedDirectory(storage)?.receivers.length).toBeGreaterThan(0);
  });
});

describe("describeFailure", () => {
  it("names the endpoints, the reason and what to do", () => {
    const message = describeFailure(
      [{ sourceId: "a", url: "https://example.test/list", reason: "the server answered 403" }],
      "the file was not found",
    );
    expect(message).toContain("https://example.test/list");
    expect(message).toContain("403");
    expect(message).toContain("comes with this app");
    expect(message).toContain("content blocker");
  });
});

describe("the saved copy of the list", () => {
  it("keeps only the fields the application uses", () => {
    const built = buildSnapshot({
      schema: 1,
      source: "https://example.test/",
      fetched_at: "2026-10-28T05:00:00.000Z",
      receivers: [{ ...fixture.receivers[0], something_extra: "ignored" }],
    })!;

    expect(built.receiverCount).toBe(1);
    expect(built.receivers[0]).not.toHaveProperty("something_extra");
    expect(built.receivers[0]).toHaveProperty("url");
    expect(built.sourceFetchedAt).toBe("2026-10-28T05:00:00.000Z");
  });

  it("refuses to build a copy from an empty or broken download", () => {
    expect(buildSnapshot({ receivers: [] })).toBeNull();
    expect(buildSnapshot({ receivers: [{ name: "no url" }] })).toBeNull();
    expect(buildSnapshot(null)).toBeNull();
    expect(buildSnapshot("nonsense")).toBeNull();
  });

  it("records when it was made", () => {
    const built = buildSnapshot(fixture, Date.parse("2026-10-28T06:00:00.000Z"))!;
    expect(built.generatedAt).toBe("2026-10-28T06:00:00.000Z");
  });

  it("refuses a saved copy that has no usable receivers", () => {
    expect(parseSnapshot({ generatedAt: "2026-10-28T06:00:00.000Z", receivers: [] })).toBeNull();
    expect(parseSnapshot({ receivers: [{ name: "no url" }] })).toBeNull();
    expect(parseSnapshot(null)).toBeNull();
  });

  it("shows the date it was made", () => {
    const described = describeSnapshotDate("2026-10-28T06:00:00.000Z");
    expect(described).toMatch(/2026/);
    expect(described.length).toBeGreaterThan(6);
  });
});

describe("the source chain used by the application", () => {
  it("never takes the snapshot from an address on another site", () => {
    const source: DirectorySource = LIVE_DIRECTORY_SOURCES[0]!;
    expect(source.url.startsWith("https://")).toBe(true);
    expect(SNAPSHOT_URL).not.toMatch(/^https?:/);
  });
});
