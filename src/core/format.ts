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

/**
 * Shorten an operator's antenna description for a list row.
 *
 * The descriptions are free text and some of them run to several sentences
 * (an operator explaining why their signal is intermittent). We keep the
 * operator's own words, cut at a word boundary, and put the whole thing in the
 * row's title attribute.
 *
 * The text has already had any HTML removed when the record was normalised,
 * so it is safe to render as text.
 */
export function shortAntenna(antenna: string, max = 80): string {
  const collapsed = antenna.replace(/\s+/g, " ").trim();
  if (collapsed === "") return "";
  if (collapsed.length <= max) return collapsed;

  const cut = collapsed.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  const head = lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut;
  return `${head.replace(/[\s,;:-]+$/, "")}...`;
}
