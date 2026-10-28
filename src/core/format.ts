/**
 * Small formatting helpers shared by the interface.
 */

/** "14.200 MHz" - the way frequencies are shown everywhere. */
export function formatFrequencyKHz(frequencyKHz: number): string {
  return `${(frequencyKHz / 1000).toFixed(3)} MHz`;
}

/** "Oct 28, 2026, 7:00 PM" - or "recently" when we do not know. */
export function formatTimestamp(iso: string | null): string {
  if (!iso) return "recently";
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "recently";
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
