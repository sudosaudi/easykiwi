import { useEffect, useMemo, useRef, useState } from "react";

import { apiPermitted, fetchLiveStatus, type LiveStatus } from "../core/status";
import type { Receiver } from "../core/types";

/** How many receivers we check at the same time. */
const CONCURRENCY = 4;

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
 *
 * The results are remembered as the visitor reveals more receivers, so
 * revealing another group does not ask the receivers we already asked a
 * second time.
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

  /** The status we have read, kept as the visitor reveals more receivers. */
  const statusesRef = useRef<Map<string, LiveStatus>>(new Map());
  /** The receivers we have already tried, so we do not ask twice. */
  const triedRef = useRef<Set<string>>(new Set());

  const [statuses, setStatuses] = useState<Map<string, LiveStatus>>(new Map());

  useEffect(() => {
    if (allowed.length === 0) return;

    // Only the receivers we have not asked about yet.
    const todo = allowed.filter(
      (receiver) => !statusesRef.current.has(receiver.id) && !triedRef.current.has(receiver.id),
    );
    if (todo.length === 0) return;

    for (const receiver of todo) triedRef.current.add(receiver.id);

    let cancelled = false;

    const run = async () => {
      const queue = [...todo];

      const worker = async () => {
        for (;;) {
          const receiver = queue.shift();
          if (!receiver) return;
          const status = await fetchLiveStatus(receiver.id, receiver.url);
          if (status) statusesRef.current.set(receiver.id, status);
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker()),
      );

      if (!cancelled) setStatuses(new Map(statusesRef.current));
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [allowed, key]);

  const attempted = useMemo(
    () => new Set(allowed.map((receiver) => receiver.id)),
    [allowed],
  );

  return { statuses, attempted };
}
