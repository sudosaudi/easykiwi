/**
 * Getting hold of the public receiver directory.
 *
 * The KiwiSDR project publishes a list of public receivers. We read it from
 * the AetherSDR CDN first, fall back to the project's own copy, and finally
 * fall back to the copy of the list that ships with this application (see
 * `snapshot.ts`).
 *
 * Both live sources send `access-control-allow-origin: *`, so the browser can
 * read them directly - there is no server in between.
 */

import { SNAPSHOT_FILE, parseSnapshot, type Snapshot } from "./snapshot";
import type { DirectoryPayload } from "./types";

/** Where the list of public receivers can be read from. */
export interface DirectorySource {
  id: string;
  /** A human description, used in error messages. */
  label: string;
  url: string;
  /** How long we wait before trying the next source. */
  timeoutMs: number;
}

/** The live sources, in the order we try them. */
export const LIVE_DIRECTORY_SOURCES: DirectorySource[] = [
  {
    id: "aethersdr",
    label: "the AetherSDR copy of the KiwiSDR directory",
    url: "https://cdn.aethersdr.com/kiwi.json",
    timeoutMs: 15_000,
  },
  {
    id: "kiwisdr",
    label: "the KiwiSDR project's own copy of the directory",
    url: "https://files.kiwisdr.com/public/kiwi.json",
    timeoutMs: 5_000,
  },
];

/** The copy of the list that ships with the application. */
export const SNAPSHOT_URL = SNAPSHOT_FILE;

/** The primary source, for callers that just want "the" address. */
export const DIRECTORY_URL = LIVE_DIRECTORY_SOURCES[0]!.url;

export interface DirectoryDownload {
  payload: DirectoryPayload;
  /** Epoch milliseconds when the download finished. */
  receivedAt: number;
  /** Which source answered. */
  sourceId: string;
  /** The sources that were tried before this one and did not answer. */
  failures: SourceFailure[];
}

/** One source that did not answer, and why. */
export interface SourceFailure {
  sourceId: string;
  url: string;
  reason: string;
}

/** Raised when no source answered. */
export class DirectoryUnavailableError extends Error {
  readonly failures: SourceFailure[];

  constructor(failures: SourceFailure[]) {
    super(
      failures.length > 0
        ? `None of the receiver list sources answered. ${failures
            .map((failure) => `${failure.url} (${failure.reason})`)
            .join("; ")}`
        : "No receiver list source was tried.",
    );
    this.name = "DirectoryUnavailableError";
    this.failures = failures;
  }
}

/** Download the directory from one source. */
export async function fetchDirectoryFrom(
  source: DirectorySource,
  fetchImpl: typeof fetch = fetch,
): Promise<DirectoryDownload> {
  const response = await fetchImpl(source.url, {
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(source.timeoutMs),
    headers: {
      accept: "application/json",
      "user-agent": "EasyKiwi/1.0 (beginner-friendly receiver finder)",
    },
  });

  if (!response.ok) {
    throw new Error(`the server answered ${response.status}`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("the answer was not JSON");
  }

  if (!payload || typeof payload !== "object") {
    throw new Error("the answer was not a receiver list");
  }

  return {
    payload: payload as DirectoryPayload,
    receivedAt: Date.now(),
    sourceId: source.id,
    failures: [],
  };
}

/**
 * Download the directory, trying each live source in turn.
 *
 * Throws `DirectoryUnavailableError` when none of them answers.
 */
export async function fetchDirectory(
  fetchImpl: typeof fetch = fetch,
  sources: DirectorySource[] = LIVE_DIRECTORY_SOURCES,
): Promise<DirectoryDownload> {
  const failures: SourceFailure[] = [];

  for (const source of sources) {
    try {
      const download = await fetchDirectoryFrom(source, fetchImpl);
      return { ...download, failures };
    } catch (error) {
      failures.push({
        sourceId: source.id,
        url: source.url,
        reason: error instanceof Error ? error.message : "unknown error",
      });
    }
  }

  throw new DirectoryUnavailableError(failures);
}

/**
 * Load the copy of the list that ships with the application.
 *
 * Returns null when there is no usable copy - for example when the file was
 * not built into the site.
 */
export async function fetchSnapshot(
  fetchImpl: typeof fetch = fetch,
  url: string = SNAPSHOT_URL,
): Promise<Snapshot | null> {
  try {
    const response = await fetchImpl(url, {
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    return parseSnapshot(await response.json());
  } catch {
    return null;
  }
}
