/**
 * Deciding what the visitor sees when the receiver list is loaded.
 *
 * The order of business:
 *
 * 1. The live list is tried, source by source.
 * 2. If no live source answers, the two saved copies are considered: the
 *    copy saved in this browser, and the copy that ships with the
 *    application. Whichever is **newer** is used, and it is labelled as a
 *    copy with the date it was made.
 * 3. If there is nothing at all, the failure is explained - which sources
 *    were tried, why they failed, and what the visitor can do about it.
 *
 * A failed download never destroys a good cached list, and never replaces the
 * shipped snapshot.
 */

import {
  cacheAgeMs,
  isFresh,
  readCache,
  writeCache,
  type StorageLike,
} from "./cache";
import {
  DirectoryUnavailableError,
  fetchDirectory,
  fetchSnapshot,
  LIVE_DIRECTORY_SOURCES,
  SNAPSHOT_URL,
  type DirectorySource,
  type SourceFailure,
} from "./directory";
import { normalizeDirectory } from "./normalize";
import type { Receiver } from "./types";

/** Where the receiver list on screen came from. */
export type DataOrigin = "live" | "cache" | "snapshot";

export interface DirectoryLoadResult {
  state: "ready" | "error";
  receivers: Receiver[];
  origin: DataOrigin | null;
  /** The date the data describes, when we know it. */
  asOf: string | null;
  /** True when the data is a copy rather than a fresh download. */
  stale: boolean;
  /** How old the copy is, in milliseconds. */
  ageMs: number | null;
  /** Why the last attempt failed, when it did. */
  error: string | null;
  /** The sources that did not answer. */
  failures: SourceFailure[];
  /** How many records in the document we could not use. */
  skipped: number;
}

/** The copy saved in the browser, ready to be shown while we refresh. */
export interface CachedDirectoryView {
  receivers: Receiver[];
  asOf: string | null;
  ageMs: number;
  stale: boolean;
  skipped: number;
}

/**
 * The message we show when nothing at all could be loaded.
 *
 * It names what we tried, why it failed, and what the visitor can do about
 * it - because "something went wrong" on its own is useless.
 */
export function describeFailure(failures: SourceFailure[], snapshotReason: string | null): string {
  const lines: string[] = [];

  if (failures.length > 0) {
    lines.push(
      `We tried ${failures
        .map((failure) => `${failure.url} (${failure.reason})`)
        .join(", ")}.`,
    );
  }

  if (snapshotReason) {
    lines.push(
      `The copy of the list that comes with this app could not be used either: ${snapshotReason}.`,
    );
  }

  lines.push(
    "This is nearly always your network or a content blocker stopping the list, not a fault in this page. Things worth trying: allow cdn.aethersdr.com in your blocker or privacy settings, try a different network, or open a receiver directly from kiwisdr.com.",
  );

  return lines.join(" ");
}

/** The copy saved in the browser, if there is one we can trust. */
export function readCachedDirectory(
  storage: StorageLike | null,
  now = Date.now(),
): CachedDirectoryView | null {
  const cached = readCache(storage);
  if (!cached) return null;

  const normalised = normalizeDirectory(cached.payload);
  if (normalised.receivers.length === 0) return null;

  return {
    receivers: normalised.receivers,
    asOf: normalised.fetchedAt,
    ageMs: cacheAgeMs(cached, now),
    stale: !isFresh(cached, now),
    skipped: normalised.skipped,
  };
}

export interface LoadDirectoryOptions {
  /** The function used to make requests. */
  fetchImpl?: typeof fetch;
  /** Where the browser's copy is kept. */
  storage?: StorageLike | null;
  /** The live sources, in order. */
  sources?: DirectorySource[];
  /** Where the copy that ships with the app can be found. */
  snapshotUrl?: string;
  /** The clock, for tests. */
  now?: number;
}

/**
 * Load the receiver list, preferring the live directory and falling back to
 * the copy that ships with the application.
 */
export async function loadDirectory(
  options: LoadDirectoryOptions = {},
): Promise<DirectoryLoadResult> {
  const {
    fetchImpl = fetch,
    storage = null,
    sources = LIVE_DIRECTORY_SOURCES,
    snapshotUrl = SNAPSHOT_URL,
    now = Date.now(),
  } = options;

  const cached = readCachedDirectory(storage, now);

  let failures: SourceFailure[];

  try {
    const download = await fetchDirectory(fetchImpl, sources);
    const normalised = normalizeDirectory(download.payload);

    if (normalised.receivers.length === 0) {
      // An empty document is a failed download, not an empty directory.
      throw new DirectoryUnavailableError([
        {
          sourceId: download.sourceId,
          url: "the receiver list",
          reason: "it came back with no receivers in it",
        },
      ]);
    }

    // Only replace what we keep when the download is actually usable.
    writeCache(storage, download.payload, download.receivedAt);

    return {
      state: "ready",
      receivers: normalised.receivers,
      origin: "live",
      asOf: normalised.fetchedAt,
      stale: false,
      ageMs: null,
      error: null,
      failures: download.failures,
      skipped: normalised.skipped,
    };
  } catch (cause) {
    failures =
      cause instanceof DirectoryUnavailableError
        ? cause.failures
        : [
            {
              sourceId: "unknown",
              url: "the receiver list",
              reason: cause instanceof Error ? cause.message : "unknown error",
            },
          ];
  }

  // No live source answered. Two copies are still available: the one saved in
  // this browser, and the one that ships with the application. We show
  // whichever is newer, and say which one it is.
  const snapshot = await fetchSnapshot(fetchImpl, snapshotUrl);

  let snapshotView: { receivers: Receiver[]; asOf: string; skipped: number } | null = null;
  if (snapshot) {
    const normalised = normalizeDirectory({
      fetched_at: snapshot.generatedAt,
      source: snapshot.source,
      receivers: snapshot.receivers,
    });
    if (normalised.receivers.length > 0) {
      snapshotView = {
        receivers: normalised.receivers,
        asOf: snapshot.generatedAt,
        skipped: normalised.skipped,
      };
    }
  }

  const snapshotTime = snapshotView ? Date.parse(snapshotView.asOf) : Number.NaN;
  const cachedTime = cached ? Date.parse(cached.asOf ?? "") : Number.NaN;

  // The copy in the browser is usually the fresher of the two, but not always.
  const useCache =
    cached !== null && (Number.isNaN(snapshotTime) || cachedTime > snapshotTime);

  if (useCache && cached) {
    return {
      state: "ready",
      receivers: cached.receivers,
      origin: "cache",
      asOf: cached.asOf,
      stale: true,
      ageMs: cached.ageMs,
      error: describeFailure(failures, null),
      failures,
      skipped: cached.skipped,
    };
  }

  if (snapshotView) {
    return {
      state: "ready",
      receivers: snapshotView.receivers,
      origin: "snapshot",
      asOf: snapshotView.asOf,
      stale: false,
      ageMs: null,
      error: null,
      failures,
      skipped: snapshotView.skipped,
    };
  }

  const reason = "the file was not found";

  // Nothing worked. Keep showing the copy we have, and say plainly that it
  // is old; if we have nothing, say that too.
  if (cached) {
    return {
      state: "ready",
      receivers: cached.receivers,
      origin: "cache",
      asOf: cached.asOf,
      stale: true,
      ageMs: cached.ageMs,
      error: describeFailure(failures, reason),
      failures,
      skipped: cached.skipped,
    };
  }

  return {
    state: "error",
    receivers: [],
    origin: null,
    asOf: null,
    stale: false,
    ageMs: null,
    error: describeFailure(failures, reason),
    failures,
    skipped: 0,
  };
}
