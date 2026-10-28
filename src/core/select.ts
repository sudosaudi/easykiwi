/**
 * Choosing which receivers to show.
 *
 * Two steps, both deliberately simple:
 *
 * 1. Hard filters - reasons a receiver genuinely cannot serve the request
 *    (wrong frequency range, no free slot, antenna down, flagged by the
 *    operator, and so on).
 * 2. Ordering - free slots first, then signal quality, then how many people
 *    are already listening, then how long the receiver has been up.
 *
 * There is no opaque score. Every reason the interface shows is one the data
 * actually supports.
 */

import { matchesRegion, type Region } from "./regions";
import type { RankedReceiver, Receiver } from "./types";

/** How well a receiver's published tuning range covers a frequency. */
export type Coverage = "covers" | "outside" | "unknown";

/** Does this receiver cover the requested frequency? */
export function coverageOf(receiver: Receiver, frequencyHz: number): Coverage {
  if (receiver.minHz === null || receiver.maxHz === null) return "unknown";
  if (frequencyHz < receiver.minHz || frequencyHz > receiver.maxHz) return "outside";
  return "covers";
}

/**
 * Why this receiver cannot be offered, or null when it can.
 *
 * The returned string is only used for logging and tests - the interface
 * never shows why a receiver was left out, because that is noise for a
 * beginner.
 */
export function exclusionReason(receiver: Receiver, frequencyHz: number): string | null {
  if (receiver.directoryState === "offline") return "the directory reports it as offline";
  if (receiver.flagged) return "the operator has flagged this receiver";
  if (receiver.antennaConnected === false) return "its antenna is reported as disconnected";
  if (
    receiver.freqOffsetKHz !== null &&
    Math.abs(receiver.freqOffsetKHz) >= 0.001
  ) {
    return "its dial scale is offset, so a frequency would land on the wrong signal";
  }
  if (coverageOf(receiver, frequencyHz) === "outside") {
    return "it cannot reach this frequency";
  }
  if (
    receiver.users !== null &&
    receiver.usersMax !== null &&
    receiver.users >= receiver.usersMax
  ) {
    return "it has no free slots";
  }
  return null;
}

/** Short, honest reasons a receiver is worth trying. */
export function reasonsFor(receiver: Receiver): string[] {
  const reasons: string[] = [];

  // The wording says "listed" because these figures come from the directory
  // listing, which is a snapshot of the last hour rather than a live check.
  if (receiver.freeSlots !== null && receiver.freeSlots > 0) {
    reasons.push(
      receiver.freeSlots === 1 ? "1 free slot listed" : `${receiver.freeSlots} free slots listed`,
    );
  }
  if (receiver.users === 0) reasons.push("no other listeners listed");
  if (receiver.snrDb !== null) {
    const quality = receiver.snrDb >= 25 ? "strong" : receiver.snrDb >= 12 ? "fair" : "weak";
    reasons.push(`${quality} signal (${receiver.snrDb} dB)`);
  }
  if (receiver.uptimeSeconds !== null && receiver.uptimeSeconds >= 86_400) {
    const days = Math.floor(receiver.uptimeSeconds / 86_400);
    reasons.push(days === 1 ? "up for 1 day" : `up for ${days} days`);
  }
  if (receiver.minHz === null || receiver.maxHz === null) {
    reasons.push("tuning range not published");
  }

  return reasons;
}

function compareRanked(a: RankedReceiver, b: RankedReceiver): number {
  const aSlots = a.receiver.freeSlots ?? -1;
  const bSlots = b.receiver.freeSlots ?? -1;
  if (aSlots !== bSlots) return bSlots - aSlots;

  const aSnr = a.receiver.snrDb ?? Number.NEGATIVE_INFINITY;
  const bSnr = b.receiver.snrDb ?? Number.NEGATIVE_INFINITY;
  if (aSnr !== bSnr) return bSnr - aSnr;

  const aUsers = a.receiver.users ?? Number.POSITIVE_INFINITY;
  const bUsers = b.receiver.users ?? Number.POSITIVE_INFINITY;
  if (aUsers !== bUsers) return aUsers - bUsers;

  const aUptime = a.receiver.uptimeSeconds ?? -1;
  const bUptime = b.receiver.uptimeSeconds ?? -1;
  if (aUptime !== bUptime) return bUptime - aUptime;

  return a.receiver.name.localeCompare(b.receiver.name);
}

/** How the receivers should be picked. */
export interface SelectOptions {
  /** How many receivers to return. 0 means "all of them". */
  limit?: number;
  /** Prefer receivers that nobody is listening to. */
  preferQuiet?: boolean;
  /** Only receivers whose published location is in this region. */
  region?: Region | null;
}

/**
 * The receivers worth offering for a frequency, best first.
 *
 * `limit` caps how many come back; the caller can ask for more and show fewer.
 */
export function selectReceivers(
  receivers: Receiver[],
  frequencyKHz: number,
  options: SelectOptions = {},
): RankedReceiver[] {
  const { limit = 5, preferQuiet = false, region = null } = options;
  const frequencyHz = frequencyKHz * 1000;

  let usable = receivers.filter(
    (receiver) =>
      exclusionReason(receiver, frequencyHz) === null &&
      matchesRegion(receiver.location, region),
  );

  if (preferQuiet) {
    const empty = usable.filter((receiver) => receiver.users === 0);
    // Only narrow the list when there is something to narrow it to.
    if (empty.length > 0) usable = empty;
  }

  const ranked = usable.map((receiver) => ({ receiver, reasons: reasonsFor(receiver) }));
  ranked.sort(compareRanked);

  return limit > 0 ? ranked.slice(0, limit) : ranked;
}

/** How many receivers could serve this frequency (before the limit). */
export function countUsableReceivers(receivers: Receiver[], frequencyKHz: number): number {
  const frequencyHz = frequencyKHz * 1000;
  return receivers.filter((receiver) => exclusionReason(receiver, frequencyHz) === null).length;
}
