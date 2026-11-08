import { useEffect, useRef, useState } from "react";

import { loadSchedule, type ScheduleFile, type ScheduleState } from "../core/schedule";

export interface ScheduleResult {
  /** The saved schedule, or null when it could not be read. */
  schedule: ScheduleFile | null;
  /** Whether we have finished looking, and how it went. */
  state: ScheduleState;
}

/**
 * Read the saved transmission schedule.
 *
 * The file ships with the application, so this is a same-origin read of a
 * static file - there is no server and nothing to configure. When it cannot
 * be read the collection still works: the stations that always use the same
 * frequency can still be tuned in.
 *
 * The file is only fetched when it is needed - the collection is the only
 * thing that uses it - so the start of the journey does not pay for it.
 * Once fetched it is kept, so going back to the collection is instant.
 */
export function useSchedule(enabled = true): ScheduleResult {
  const [schedule, setSchedule] = useState<ScheduleFile | null>(null);
  const [state, setState] = useState<ScheduleState>("loading");
  const requested = useRef(false);

  // The request is made once, when the collection is first needed, and the
  // result is kept so that going back to the collection is instant.
  useEffect(() => {
    if (!enabled || requested.current) return;
    requested.current = true;

    loadSchedule()
      .then((loaded) => {
        setSchedule(loaded);
        setState(loaded ? "ready" : "error");
      })
      .catch(() => {
        setSchedule(null);
        setState("error");
      });
  }, [enabled]);

  return { schedule, state: enabled ? state : "loading" };
}
