/**
 * Turning the public directory into something the app can trust.
 *
 * The directory is a community-maintained JSON file: fields come and go, some
 * values arrive as strings, some records are incomplete. Normalisation has one
 * job - never lose information and never invent it.
 */

import type { DirectoryPayload, DirectoryRecord, DirectoryState, Receiver } from "./types";

/** A number, or null when the value is missing or not a finite number. */
export function finiteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** Remove HTML tags and collapse whitespace, for operator-supplied text. */
export function plainText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

/** The operator's antenna flag can be a boolean or 0/1. */
export function parseAntennaConnected(value: unknown): boolean | null {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  return null;
}

/** The tuning range, as published in the `bands` array. */
export function parseBands(value: unknown): { minHz: number | null; maxHz: number | null } {
  if (!Array.isArray(value) || value.length < 2) return { minHz: null, maxHz: null };
  const minHz = finiteNumber(value[0]);
  const maxHz = finiteNumber(value[1]);
  if (minHz === null || maxHz === null || maxHz < minHz) return { minHz: null, maxHz: null };
  return { minHz, maxHz };
}

/** Signal to noise: the directory publishes an overall value and an HF value. */
export function parseSnr(record: DirectoryRecord): number | null {
  const overall = finiteNumber(record.snr_all);
  if (overall !== null) return overall;
  if (Array.isArray(record.snr)) {
    for (const entry of record.snr) {
      const value = finiteNumber(entry);
      if (value !== null) return value;
    }
    return null;
  }
  return finiteNumber(record.snr);
}

/** What the directory says about the receiver's own state. */
export function parseDirectoryState(record: DirectoryRecord): DirectoryState {
  if (record.offline === true) return "offline";
  if (typeof record.status === "string") {
    const status = record.status.trim().toLowerCase();
    if (status === "active") return "active";
    if (status === "offline" || status === "inactive") return "offline";
  }
  return "unknown";
}

/**
 * Normalise one directory record.
 *
 * Returns null when the record is unusable - a receiver without a URL cannot
 * be opened, so it is dropped rather than shown as a broken row.
 */
export function normalizeReceiver(raw: unknown): Receiver | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as DirectoryRecord;

  if (typeof record.url !== "string" || record.url.trim() === "") return null;
  const url = record.url.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(url)) return null;

  const location = plainText(record.loc);
  const name = plainText(record.name);

  const users = finiteNumber(record.users);
  const usersMax = finiteNumber(record.users_max);
  const freeSlots =
    users !== null && usersMax !== null ? Math.max(0, usersMax - users) : null;

  const { minHz, maxHz } = parseBands(record.bands);

  const extApiRaw = finiteNumber(record.ext_api);

  return {
    id: typeof record.id === "string" && record.id.trim() !== "" ? record.id.trim() : url,
    name: name !== "" ? name : location !== "" ? `Receiver in ${location}` : "Unnamed receiver",
    location,
    users,
    usersMax,
    freeSlots,
    snrDb: parseSnr(record),
    antenna: plainText(record.antenna),
    antennaConnected: parseAntennaConnected(record.ant_connected),
    minHz,
    maxHz,
    flagged: record.flagged === true,
    extApi: extApiRaw,
    uptimeSeconds: finiteNumber(record.uptime),
    freqOffsetKHz: finiteNumber(record.freq_offset),
    directoryState: parseDirectoryState(record),
    url,
  };
}

/** The normalised directory. */
export interface NormalisedDirectory {
  receivers: Receiver[];
  /** When the upstream document says it was generated. */
  fetchedAt: string | null;
  /** Where the document says it came from. */
  source: string | null;
  /** How many receivers the upstream document claims to contain. */
  reportedTotal: number | null;
  /** How many records we could not use. */
  skipped: number;
}

/** Normalise the whole directory document. */
export function normalizeDirectory(payload: unknown): NormalisedDirectory {
  const document = (payload && typeof payload === "object" ? payload : {}) as DirectoryPayload;
  const records = Array.isArray(document.receivers) ? document.receivers : [];

  const receivers: Receiver[] = [];
  let skipped = 0;
  for (const record of records) {
    const receiver = normalizeReceiver(record);
    if (receiver) receivers.push(receiver);
    else skipped += 1;
  }

  return {
    receivers,
    fetchedAt: typeof document.fetched_at === "string" ? document.fetched_at : null,
    source: typeof document.source === "string" ? document.source : null,
    reportedTotal: finiteNumber(document.receiver_count),
    skipped,
  };
}

/**
 * Is this payload worth caching?
 *
 * A failed or truncated download must never replace a good cache, so an
 * empty receiver list is rejected outright.
 */
export function isUsableDirectoryPayload(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  const records = (payload as DirectoryPayload).receivers;
  if (!Array.isArray(records) || records.length === 0) return false;
  return records.some((record) => normalizeReceiver(record) !== null);
}
