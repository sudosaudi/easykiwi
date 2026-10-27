/**
 * Types for the small Chrome DevTools Protocol helper.
 */

export interface CDP {
  eval<T = unknown>(expression: string): Promise<T>;
  send(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>>;
  on(method: string, handler: (params: Record<string, unknown>) => void): void;
  events: Array<{ method: string; params: Record<string, unknown> }>;
  close(): void;
}

export interface LaunchedChrome {
  process: { kill(signal?: string): void };
  cdp: CDP;
  chrome: string;
  version: Record<string, unknown>;
}

export function sleep(ms: number): Promise<void>;
export function findChrome(): string | null;
export function launchChrome(options?: {
  port?: number;
  width?: number;
  height?: number;
  userDataDir?: string;
}): Promise<LaunchedChrome>;
