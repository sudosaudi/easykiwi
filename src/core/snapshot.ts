/**
 * The saved copy of the receiver directory.
 *
 * The live directory is a third-party file. A visitor whose browser cannot
 * reach it - a content blocker, a privacy browser, a filtered network - would
 * otherwise get nothing at all. So we keep a trimmed copy of the directory
 * with the application itself, and fall back to it when the live list cannot
 * be reached.
 *
 * The rules that keep this honest:
 *
 * - the snapshot is only written from a directory that was downloaded and
 *   validated; a failed or empty download never replaces a good snapshot;
 * - the snapshot always carries the time it was generated, and the interface
 *   shows that date whenever the snapshot is on screen;
 * - snapshot data is never presented as live receiver status.
 */

import { normalizeReceiver } from "./normalize";
import type { DirectoryRecord } from "./types";

/** The file name, served from the same origin as the application. */
export const SNAPSHOT_FILE = "receivers.snapshot.json";

/** The fields we keep in the snapshot. Everything else is dropped. */
const KEPT_FIELDS = [
  "id",
  "name",
  "loc",
  "grid",
  "users",
  "users_max",
  "snr",
  "snr_all",
  "snr_hf",
  "antenna",
  "ant_connected",
  "bands",
  "url",
  "status",
  "offline",
  "ext_api",
  "gps_good",
  "flagged",
  "uptime",
  "freq_offset",
] as const;

/** A saved copy of the directory. */
export interface Snapshot {
  schema: number;
  /** When this copy was made. */
  generatedAt: string;
  /** Where the list was downloaded from. */
  source: string;
  /** When the downloaded document said it was generated. */
  sourceFetchedAt: string | null;
  /** How many receivers the copy contains. */
  receiverCount: number;
  /** The trimmed records. */
  receivers: DirectoryRecord[];
}

/** Keep only the fields the application uses. */
export function trimRecord(record: DirectoryRecord): DirectoryRecord {
  const trimmed: DirectoryRecord = {};
  for (const field of KEPT_FIELDS) {
    const value = record[field];
    if (value !== undefined) {
      (trimmed as Record<string, unknown>)[field] = value;
    }
  }
  return trimmed;
}

/**
 * Build a snapshot from a downloaded directory.
 *
 * Returns null when the payload is not usable, so that a failed download can
 * never replace a good snapshot.
 */
export function buildSnapshot(payload: unknown, now = Date.now()): Snapshot | null {
  if (!payload || typeof payload !== "object") return null;

  const document = payload as {
    schema?: unknown;
    source?: unknown;
    fetched_at?: unknown;
    receivers?: unknown;
  };

  if (!Array.isArray(document.receivers) || document.receivers.length === 0) return null;

  const records: DirectoryRecord[] = [];
  for (const entry of document.receivers) {
    if (!entry || typeof entry !== "object") continue;
    // Only keep records we can actually use.
    if (normalizeReceiver(entry) === null) continue;
    records.push(trimRecord(entry as DirectoryRecord));
  }

  if (records.length === 0) return null;

  return {
    schema: typeof document.schema === "number" ? document.schema : 1,
    generatedAt: new Date(now).toISOString(),
    source: typeof document.source === "string" ? document.source : "unknown",
    sourceFetchedAt: typeof document.fetched_at === "string" ? document.fetched_at : null,
    receiverCount: records.length,
    receivers: records,
  };
}

/** Is this a snapshot we can use? */
export function isValidSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<Snapshot>;
  if (typeof snapshot.generatedAt !== "string") return false;
  if (!Array.isArray(snapshot.receivers) || snapshot.receivers.length === 0) return false;
  return snapshot.receivers.some((record) => normalizeReceiver(record) !== null);
}

/** Read a snapshot, or null when it is missing or unusable. */
export function parseSnapshot(value: unknown): Snapshot | null {
  return isValidSnapshot(value) ? (value as Snapshot) : null;
}

/** "28 October 2026" - how the snapshot's age is shown. */
export function describeSnapshotDate(generatedAt: string): string {
  const parsed = Date.parse(generatedAt);
  if (Number.isNaN(parsed)) return generatedAt;
  return new Date(parsed).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
