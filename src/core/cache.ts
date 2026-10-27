/**
 * The local copy of the receiver directory.
 *
 * The upstream file is served with `cache-control: max-age=1800`, so half an
 * hour is a sensible freshness window. We keep one copy in the browser so a
 * failed download does not leave the visitor with nothing - and we only ever
 * replace the copy with a payload we have checked, so a broken response can
 * never destroy a good list.
 */

import { isUsableDirectoryPayload } from "./normalize";
import type { DirectoryPayload } from "./types";

/** Where the copy lives in the browser. */
export const CACHE_KEY = "easykiwi.receivers.v1";

/** How long a downloaded copy stays fresh (30 minutes, like the upstream CDN). */
export const FRESHNESS_MS = 30 * 60 * 1000;

/** The cached copy. */
export interface CachedDirectory {
  /** Epoch milliseconds when we stored it. */
  savedAt: number;
  /** The raw payload, exactly as downloaded. */
  payload: DirectoryPayload;
}

/** A `localStorage`-like object. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The browser's storage, or null when it is not available. */
export function browserStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    // Some browsers throw when storage is disabled.
    return null;
  }
}

/** Read the cached copy, or null when there is none we can trust. */
export function readCache(storage: StorageLike | null): CachedDirectory | null {
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(CACHE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as CachedDirectory;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.savedAt !== "number" || !Number.isFinite(parsed.savedAt)) return null;
    if (!isUsableDirectoryPayload(parsed.payload)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Store a downloaded payload.
 *
 * Returns false - and leaves any existing copy alone - when the payload is
 * not usable. An empty or malformed download must never replace a good list.
 */
export function writeCache(
  storage: StorageLike | null,
  payload: unknown,
  now = Date.now(),
): boolean {
  if (!storage) return false;
  if (!isUsableDirectoryPayload(payload)) return false;

  const entry: CachedDirectory = {
    savedAt: now,
    payload: payload as DirectoryPayload,
  };

  try {
    storage.setItem(CACHE_KEY, JSON.stringify(entry));
    return true;
  } catch {
    // Storage full or blocked - the app still works without the cache.
    return false;
  }
}

/** Forget the cached copy. */
export function clearCache(storage: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.removeItem(CACHE_KEY);
  } catch {
    /* nothing to do */
  }
}

/** How old the cached copy is, in milliseconds. */
export function cacheAgeMs(cached: CachedDirectory, now = Date.now()): number {
  return Math.max(0, now - cached.savedAt);
}

/** Is the cached copy still fresh? */
export function isFresh(cached: CachedDirectory, now = Date.now()): boolean {
  return cacheAgeMs(cached, now) < FRESHNESS_MS;
}

/** "3 minutes ago", "2 hours ago" - used to label a stale copy. */
export function describeAge(ageMs: number): string {
  const minutes = Math.floor(ageMs / 60_000);
  if (minutes < 1) return "less than a minute ago";
  if (minutes === 1) return "1 minute ago";
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours === 1) return "1 hour ago";
  if (hours < 24) return `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}
