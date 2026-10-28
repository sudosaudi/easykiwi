/**
 * What the numbers on the page mean.
 *
 * Three different counts are shown, and they are not interchangeable:
 *
 * 1. **listed** - the records in the dataset on screen. That is the live
 *    directory, or the saved copy that ships with the application, or the copy
 *    saved in this browser. It says nothing about whether those receivers are
 *    running.
 * 2. **can serve** - the listed records that could actually serve this
 *    request: their advertised bands include the frequency, and the directory
 *    lists them as running, with a connected antenna, a free slot and no
 *    operator flag.
 * 3. **shown** - how many of those are on screen after ranking.
 *
 * The wording lives here, not in the interface, so it can be tested and so the
 * three numbers can never drift apart.
 */

import { formatFrequencyKHz, formatTimestamp } from "./format";

export interface ReceiverCounts {
  /** Records in the dataset on screen. */
  listed: number;
  /** Records that could serve this frequency. */
  compatible: number;
  /** How many are displayed. */
  shown: number;
}

export interface CountContext extends ReceiverCounts {
  /** The frequency the receivers are being picked for. */
  frequencyKHz: number;
  /** Where the dataset came from. */
  origin: "live" | "snapshot";
  /** The date the data describes, when we know it. */
  asOf: string | null;
}

/**
 * The header line: how many receivers the list on screen holds.
 *
 * A saved copy says so; it is never called the live directory.
 */
export function describeDatasetCount(context: CountContext): string {
  const listed = context.listed.toLocaleString();

  if (context.origin === "snapshot") {
    return `${listed} receivers in the saved copy of the directory.`;
  }

  return `${listed} receivers listed in the directory, updated ${formatTimestamp(context.asOf)}.`;
}

/**
 * How many of the listed records could serve this frequency.
 */
export function describeEligibleCount(context: CountContext): string {
  const listed = context.listed.toLocaleString();
  const compatible = context.compatible.toLocaleString();
  const frequency = formatFrequencyKHz(context.frequencyKHz);

  const of =
    context.origin === "snapshot"
      ? `of the ${listed} receivers in the saved copy`
      : `of the ${listed} listed receivers`;

  return `${compatible} ${of} can serve ${frequency}.`;
}

/** How many receivers are on screen, and how many there are in all. */
export interface ShowingContext {
  /** How many are on screen now. */
  showing: number;
  /** How many there are in all, after the visitor's own filters. */
  available: number;
  /**
   * True when the visitor's own preferences (a region, or a quiet receiver)
   * have narrowed the list, so the number here is smaller than the number
   * that could serve the frequency.
   */
  filtered?: boolean;
}

/**
 * What is on screen right now.
 *
 * "Showing 10 of 791" tells the visitor where they are in the list; it does
 * not claim that the other 781 are unavailable.
 */
export function describeShowingCount(context: ShowingContext): string {
  const available = context.available.toLocaleString();

  const what = context.filtered
    ? "that match your current filters"
    : "suitable receivers";

  if (context.showing >= context.available) {
    return `Showing all ${available} ${what}.`;
  }

  return `Showing ${context.showing} of ${available} ${what}.`;
}

/**
 * What "can serve" means, in one sentence.
 *
 * Without it, the difference between the listed count and the compatible count
 * looks like a mistake.
 */
export const COMPATIBLE_EXPLANATION =
  "A receiver can serve a frequency when its advertised band includes it and the directory lists it as running, with a connected antenna, a free slot and no operator flag.";

/**
 * Where the per-receiver figures come from.
 *
 * Free slots, signal levels and uptime are read from the directory listing,
 * which is regenerated about once an hour. They are not a live check.
 */
export const FIGURES_PROVENANCE =
  "Free slots, signal levels and uptime come from the directory listing, which refreshes about once an hour - they are not a live check.";
