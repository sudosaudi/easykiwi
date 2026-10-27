/**
 * Getting hold of the public receiver directory.
 *
 * The KiwiSDR project publishes a list of public receivers. We read the copy
 * served by the AetherSDR CDN, which is the same document the project
 * publishes and which is served with a 30 minute cache header and a
 * `access-control-allow-origin: *` header - so the browser can read it
 * directly, with no server in between.
 */

import type { DirectoryPayload } from "./types";

/** The public directory. */
export const DIRECTORY_URL = "https://cdn.aethersdr.com/kiwi.json";

/** How long we wait for the directory before giving up. */
export const DIRECTORY_TIMEOUT_MS = 20_000;

export interface DirectoryDownload {
  payload: DirectoryPayload;
  /** Epoch milliseconds when the download finished. */
  receivedAt: number;
}

/**
 * Download the directory.
 *
 * Throws when the download fails, so the caller can fall back to the cached
 * copy and say so.
 */
export async function fetchDirectory(
  fetchImpl: typeof fetch = fetch,
  url: string = DIRECTORY_URL,
): Promise<DirectoryDownload> {
  const response = await fetchImpl(url, {
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(DIRECTORY_TIMEOUT_MS),
    headers: {
      accept: "application/json",
      "user-agent": "EasyKiwi/1.0 (beginner-friendly receiver finder)",
    },
  });

  if (!response.ok) {
    throw new Error(`The receiver directory answered ${response.status}.`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The receiver directory sent something that is not JSON.");
  }

  if (!payload || typeof payload !== "object") {
    throw new Error("The receiver directory sent an unexpected document.");
  }

  return { payload: payload as DirectoryPayload, receivedAt: Date.now() };
}
