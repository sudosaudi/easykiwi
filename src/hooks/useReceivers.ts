import { useCallback, useEffect, useRef, useState } from "react";

import {
  browserStorage,
  cacheAgeMs,
  isFresh,
  readCache,
  writeCache,
} from "../core/cache";
import { fetchDirectory } from "../core/directory";
import { normalizeDirectory } from "../core/normalize";
import type { Receiver } from "../core/types";

export type DirectoryState = "loading" | "ready" | "error";

export interface ReceiversResult {
  state: DirectoryState;
  /** The receivers we can offer. */
  receivers: Receiver[];
  /** When the list was generated, if the upstream document says so. */
  fetchedAt: string | null;
  /** True when we are showing a cached copy instead of a fresh download. */
  stale: boolean;
  /** How old the copy we are showing is, in milliseconds. */
  ageMs: number | null;
  /** Why the last attempt failed, when it did. */
  error: string | null;
  /** How many records in the document we could not use. */
  skipped: number;
  /** Try the download again. */
  retry: () => void;
}

/**
 * Load the public receiver directory.
 *
 * The order of business:
 *
 * 1. A fresh cached copy is used straight away, and refreshed in the
 *    background.
 * 2. An older cached copy is shown straight away, clearly labelled as old,
 *    while we try for a newer one.
 * 3. A failed download never destroys a cached copy.
 */
export function useReceivers(): ReceiversResult {
  const [state, setState] = useState<DirectoryState>("loading");
  const [receivers, setReceivers] = useState<Receiver[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [ageMs, setAgeMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(0);

  const storage = browserStorage();
  const started = useRef(false);

  const load = useCallback(async () => {
    setState("loading");
    setError(null);

    const cached = readCache(storage);
    if (cached) {
      const normalised = normalizeDirectory(cached.payload);
      setReceivers(normalised.receivers);
      setFetchedAt(normalised.fetchedAt);
      setSkipped(normalised.skipped);
      setAgeMs(cacheAgeMs(cached));
      setStale(!isFresh(cached));
      setState("ready");
    }

    try {
      const download = await fetchDirectory();
      const normalised = normalizeDirectory(download.payload);

      if (normalised.receivers.length === 0) {
        // An empty document is a failed download, not an empty directory.
        throw new Error("The receiver directory came back with no receivers in it.");
      }

      // Only replace what we are showing when the download is actually usable.
      writeCache(storage, download.payload, download.receivedAt);
      setReceivers(normalised.receivers);
      setFetchedAt(normalised.fetchedAt);
      setSkipped(normalised.skipped);
      setAgeMs(
        cacheAgeMs({ savedAt: download.receivedAt, payload: download.payload }, download.receivedAt),
      );
      setStale(false);
      setState("ready");
      setError(null);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "The receiver directory could not be reached.";
      if (cached) {
        // Keep showing the copy we have, and say plainly that it is old.
        setStale(true);
        setState("ready");
        setError(message);
      } else {
        setState("error");
        setError(message);
      }
    }
  }, [storage]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void load();
  }, [load]);

  return {
    state,
    receivers,
    fetchedAt,
    stale,
    ageMs,
    error,
    skipped,
    retry: () => {
      void load();
    },
  };
}
