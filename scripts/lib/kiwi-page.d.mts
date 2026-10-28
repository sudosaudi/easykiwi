/**
 * Types for the KiwiSDR page helpers.
 */

export interface ReceiverState {
  frequency: string | null;
  mode: string | null;
  zoom: number | null;
  audioRunning: boolean | null;
  silenceCount: number | null;
  samplesReceived: number | null;
  startOverlay: boolean;
  startOverlayText: string | null;
  title: string;
  url: string;
}

export interface PageConnection {
  eval<T = unknown>(expression: string): Promise<T>;
  send(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>>;
  on(method: string, handler: (params: Record<string, unknown>) => void): void;
}

export function readReceiverState(cdp: PageConnection): Promise<ReceiverState>;
export function openReceiver(
  cdp: PageConnection,
  url: string,
  expectedKHz: number,
  timeoutMs?: number,
  sleep?: (ms: number) => Promise<void>,
): Promise<ReceiverState | null>;
