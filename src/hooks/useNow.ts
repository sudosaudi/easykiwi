import { useEffect, useState } from "react";

/**
 * The clock, read the honest way.
 *
 * The interface says things like "in 3 hours 20 minutes", and that has to
 * stay true while the page is left open. React does not allow an impure
 * call such as `Date.now()` during a render, so the time is kept outside
 * the render, read from state, and refreshed once a minute.
 *
 * The starting value is taken when this module is loaded, which is just
 * before the application mounts - so it is never stale by more than a
 * moment.
 */

let clock = Date.now();

/** The current time, to the nearest minute. */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(clock);

  useEffect(() => {
    const update = () => {
      clock = Date.now();
      setNow(clock);
    };

    update();
    const timer = setInterval(update, intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  return now;
}
