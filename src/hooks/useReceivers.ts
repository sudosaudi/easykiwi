import { useCallback, useEffect, useRef, useState } from "react";

import { browserStorage } from "../core/cache";
import {
  loadDirectory,
  readCachedDirectory,
  type CachedDirectoryView,
  type DataOrigin,
} from "../core/loadDirectory";
import type { Receiver } from "../core/types";

export type DirectoryState = "loading" | "ready" | "error";

export interface ReceiversResult {
  state: DirectoryState;
  /** The receivers we can offer. */
  receivers: Receiver[];
  /** Where the list came from. */
  origin: DataOrigin | null;
  /** The date the data describes, when we know it. */
  asOf: string | null;
  /** True when we are showing a copy instead of a fresh download. */
  stale: boolean;
  /** How old the copy we are showing is, in milliseconds. */
  ageMs: number | null;
  /** Why the last attempt failed, when it did. */
  error: string | null;
  /** The sources that did not answer. */
  failures: Array<{ sourceId: string; url: string; reason: string }>;
  /** How many records in the document we could not use. */
  skipped: number;
  /** Try the download again. */
  retry: () => void;
}

/**
 * Load the public receiver directory.
 *
 * A copy saved in the browser is shown straight away while the fresh list is
 * fetched, so a returning visitor never waits on a slow network.
 */
export function useReceivers(): ReceiversResult {
  const [state, setState] = useState<DirectoryState>("loading");
  const [receivers, setReceivers] = useState<Receiver[]>([]);
  const [origin, setOrigin] = useState<DataOrigin | null>(null);
  const [asOf, setAsOf] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [ageMs, setAgeMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failures, setFailures] = useState<Array<{ sourceId: string; url: string; reason: string }>>(
    [],
  );
  const [skipped, setSkipped] = useState(0);

  const storage = browserStorage();
  const started = useRef(false);

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    setFailures([]);

    // Show the copy we already have, straight away, if we have one.
    const cached: CachedDirectoryView | null = readCachedDirectory(storage);
    if (cached) {
      setReceivers(cached.receivers);
      setAsOf(cached.asOf);
      setAgeMs(cached.ageMs);
      setStale(cached.stale);
      setOrigin("cache");
      setSkipped(cached.skipped);
      setState("ready");
    }

    const result = await loadDirectory({ storage });

    setReceivers(result.receivers);
    setOrigin(result.origin);
    setAsOf(result.asOf);
    setStale(result.stale);
    setAgeMs(result.ageMs);
    setError(result.error);
    setFailures(result.failures);
    setSkipped(result.skipped);
    setState(result.state);
  }, [storage]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void load();
  }, [load]);

  return {
    state,
    receivers,
    origin,
    asOf,
    stale,
    ageMs,
    error,
    failures,
    skipped,
    retry: () => {
      void load();
    },
  };
}
