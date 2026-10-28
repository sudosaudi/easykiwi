/**
 * Live receiver status.
 *
 * A KiwiSDR publishes a plain-text status page at `/status` with one
 * `key=value` pair per line:
 *
 *   status=active
 *   offline=no
 *   users=1
 *   users_max=4
 *   ext_api=4
 *   snr=44,41
 *   ant_connected=1
 *   uptime=651247
 *
 * We only read it for receivers whose operator publishes an external-API
 * allowance (`ext_api` greater than zero). Opening a receiver in a browser
 * tab is always fine - that is the interface the operator published - but a
 * programmatic request has to respect the published policy. A receiver that
 * publishes no policy is treated the same as one that says "web only".
 */

import type { Receiver } from "./types";

/** How long a single status request may take. */
export const STATUS_TIMEOUT_MS = 4000;

/** The status of one receiver, as read from its own status page. */
export interface LiveStatus {
  id: string;
  /** False when the receiver says it is offline. Null when it did not say. */
  online: boolean | null;
  users: number | null;
  usersMax: number | null;
  freeSlots: number | null;
  snrDb: number | null;
  antennaConnected: boolean | null;
  uptimeSeconds: number | null;
  extApi: number | null;
  /** Epoch milliseconds when this was read. */
  fetchedAt: number;
}

/** Parse the plain-text status document into its fields. */
export function parseStatusText(text: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const index = line.indexOf("=");
    if (index <= 0) continue;
    const key = line.slice(0, index).trim();
    if (key === "") continue;
    fields[key] = line.slice(index + 1).trim();
  }
  return fields;
}

function numberOrNull(value: string | undefined): number | null {
  if (value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Turn parsed status fields into a `LiveStatus`. */
export function toLiveStatus(
  id: string,
  fields: Record<string, string>,
  fetchedAt = Date.now(),
): LiveStatus {
  const snrParts = (fields.snr ?? "").split(",");
  let snrDb: number | null = null;
  for (const part of snrParts) {
    const text = part.trim();
    if (text === "") continue;
    const value = numberOrNull(text);
    if (value !== null) {
      snrDb = value;
      break;
    }
  }

  const users = numberOrNull(fields.users);
  const usersMax = numberOrNull(fields.users_max);
  const offline = fields.offline === "yes" || fields.status === "offline";
  const status = (fields.status ?? "").toLowerCase();

  return {
    id,
    online:
      fields.status === undefined && fields.offline === undefined
        ? null
        : !offline && status !== "inactive",
    users,
    usersMax,
    freeSlots: users !== null && usersMax !== null ? Math.max(0, usersMax - users) : null,
    snrDb,
    antennaConnected:
      fields.ant_connected === undefined ? null : fields.ant_connected !== "0",
    uptimeSeconds: numberOrNull(fields.uptime),
    extApi: numberOrNull(fields.ext_api),
    fetchedAt,
  };
}

/**
 * Read one receiver's live status.
 *
 * Returns null when the receiver did not answer. That is normal: a public
 * receiver may be busy, restarting or simply unreachable.
 */
export async function fetchLiveStatus(
  id: string,
  url: string,
  timeoutMs: number = STATUS_TIMEOUT_MS,
  fetchImpl: typeof fetch = fetch,
): Promise<LiveStatus | null> {
  try {
    const response = await fetchImpl(`${url.replace(/\/+$/, "")}/status`, {
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        accept: "text/plain",
        "user-agent": "EasyKiwi/1.0 (beginner-friendly receiver finder)",
      },
    });
    if (!response.ok) return null;

    const text = await response.text();
    const fields = parseStatusText(text);
    if (!("status" in fields) && !("users" in fields) && !("offline" in fields)) {
      // Not a status document we understand.
      return null;
    }

    return toLiveStatus(id, fields);
  } catch {
    return null;
  }
}

/** May we ask this receiver for its status? */
export function apiPermitted(receiver: Receiver): boolean {
  return receiver.extApi !== null && receiver.extApi > 0;
}

/** How well we know that a receiver is usable right now. */
export type Availability =
  /** We reached it and it has a free slot. */
  | "confirmed"
  /** We reached it and it is full. */
  | "busy"
  /** We reached it and it says it is offline. */
  | "offline"
  /** The directory reports it as active; we did not check it ourselves. */
  | "reported-online"
  /** It is in the directory, but the directory says nothing about its state. */
  | "listed"
  /** We were not allowed to check, or the check failed. */
  | "unverified";

export interface AvailabilityView {
  level: Availability;
  /** Short label for the row. */
  label: string;
  /** One line explaining the label. */
  detail: string;
}

/** Where the information about a receiver came from. */
export interface DataSource {
  /** "live" is the directory itself; "snapshot" is the copy shipped with the app. */
  kind: "live" | "snapshot";
  /** The date the data describes, when we know it. */
  asOf: string | null;
}

/** A short phrase for where the data came from. */
function sourcePhrase(source: DataSource | undefined): string {
  if (!source || source.kind === "live") return "The public directory";
  const date = source.asOf ? ` from ${source.asOf}` : "";
  return `The copy of the directory saved with this app${date}`;
}

/**
 * Work out what we can honestly say about a receiver.
 *
 * `attempted` tells us whether we tried to reach it. When we did not - or
 * when the check failed - we must not imply the receiver is available.
 */
export function availabilityOf(
  receiver: Receiver,
  live: LiveStatus | null,
  attempted = false,
  source?: DataSource,
): AvailabilityView {
  if (live) {
    if (live.online === false) {
      return {
        level: "offline",
        label: "Offline just now",
        detail: "We reached this receiver a moment ago and it reported itself offline.",
      };
    }
    if (live.online === true) {
      if (live.freeSlots !== null && live.freeSlots <= 0) {
        return {
          level: "busy",
          label: "No free slots right now",
          detail: "We reached this receiver a moment ago and every slot was taken.",
        };
      }
      return {
        level: "confirmed",
        label: "Confirmed available",
        detail: "We reached this receiver a moment ago and it has room for you.",
      };
    }
  }

  if (attempted) {
    return {
      level: "unverified",
      label: "Status not confirmed",
      detail: "We could not read this receiver's status, so we cannot promise it is free.",
    };
  }

  const phrase = sourcePhrase(source);

  if (receiver.directoryState === "active") {
    return {
      level: "reported-online",
      label: "Reported online",
      detail: `${phrase} lists this receiver as active. We did not check it ourselves.`,
    };
  }

  return {
    level: "listed",
    label: "In the directory",
    detail: `${phrase} lists this receiver, but does not say whether it is running.`,
  };
}
