import { useEffect, useMemo, useState } from "react";

import { apiPermitted, fetchLiveStatus, type LiveStatus } from "../core/status";
import type { Receiver } from "../core/types";

/** How many receivers we check at the same time. */
const CONCURRENCY = 4;

const NO_STATUSES: Map<string, LiveStatus> = new Map();

export interface LiveStatusResult {
  /** Status we managed to read, by receiver id. */
  statuses: Map<string, LiveStatus>;
  /** Ids of the receivers we tried to reach. */
  attempted: Set<string>;
}

/**
 * Read the live status of the receivers we are showing.
 *
 * We only ask receivers whose operator published an external-API allowance.
 * Anything we could not read simply has no status, and the interface says so
 * rather than guessing.
 */
export function useLiveStatus(receivers: Receiver[]): LiveStatusResult {
  // The identity of the list we are showing, so a new list starts with a
  // clean slate instead of inheriting somebody else's status.
  const key = receivers.map((receiver) => receiver.id).join(",");

  const allowed = useMemo(
    () => receivers.filter((receiver) => apiPermitted(receiver)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  const attempted = useMemo(
    () => new Set(allowed.map((receiver) => receiver.id)),
    [allowed],
  );

  const [read, setRead] = useState<{ key: string; statuses: Map<string, LiveStatus> }>({
    key: "",
    statuses: NO_STATUSES,
  });

  useEffect(() => {
    if (allowed.length === 0) return;

    let cancelled = false;

    const run = async () => {
      const collected = new Map<string, LiveStatus>();
      const queue = [...allowed];

      const worker = async () => {
        for (;;) {
          const receiver = queue.shift();
          if (!receiver) return;
          const status = await fetchLiveStatus(receiver.id, receiver.url);
          if (status) collected.set(receiver.id, status);
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker()),
      );

      if (!cancelled) setRead({ key, statuses: collected });
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [allowed, key]);

  return {
    statuses: read.key === key ? read.statuses : NO_STATUSES,
    attempted,
  };
}
