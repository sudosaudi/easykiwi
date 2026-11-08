import { useEffect, useState } from "react";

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
 */
export function useSchedule(): ScheduleResult {
  const [schedule, setSchedule] = useState<ScheduleFile | null>(null);
  const [state, setState] = useState<ScheduleState>("loading");

  useEffect(() => {
    let current = true;

    loadSchedule()
      .then((loaded) => {
        if (!current) return;
        setSchedule(loaded);
        setState(loaded ? "ready" : "error");
      })
      .catch(() => {
        if (!current) return;
        setSchedule(null);
        setState("error");
      });

    return () => {
      current = false;
    };
  }, []);

  return { schedule, state };
}
