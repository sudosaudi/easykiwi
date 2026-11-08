/**
 * Shared types for EasyKiwi.
 *
 * The receiver directory (https://cdn.aethersdr.com/kiwi.json) is a public
 * JSON document with a lot of optional, loosely typed fields. We normalise it
 * into `Receiver` so that the rest of the app never has to guess.
 *
 * Design rule: when the upstream data does not tell us something, the value
 * is `null` - never a made-up default. "We do not know" and "it is zero" are
 * very different things, and the interface has to be able to say so.
 */

/** Reception modes the KiwiSDR front-end understands. */
export type Mode = "am" | "sam" | "lsb" | "usb" | "cw" | "nbfm" | "iq";

export const MODES: Mode[] = ["am", "sam", "lsb", "usb", "cw", "nbfm", "iq"];

/** One record as published in the public directory. */
export interface DirectoryRecord {
  id?: string;
  name?: string;
  loc?: string;
  grid?: string;
  gps?: number[] | number;
  users?: number;
  users_max?: number;
  snr?: number[] | number;
  snr_all?: number;
  snr_hf?: number;
  antenna?: string;
  ant_connected?: boolean | number;
  bands?: number[];
  url?: string;
  status?: string;
  offline?: boolean;
  ext_api?: number;
  gps_good?: number;
  flagged?: boolean;
  uptime?: number;
  freq_offset?: number;
  [key: string]: unknown;
}

/** The document the directory serves. */
export interface DirectoryPayload {
  schema?: number;
  source?: string;
  fetched_at?: string;
  receiver_count?: number;
  receivers?: DirectoryRecord[];
}

/** What the directory says about a receiver's own state. */
export type DirectoryState = "active" | "offline" | "unknown";

/** A normalised receiver. */
export interface Receiver {
  /** Stable identifier (the directory id, or the URL when no id is published). */
  id: string;
  /** Operator supplied name, cleaned up for display. */
  name: string;
  /** Operator supplied location text, e.g. "Assen | Netherlands". */
  location: string;
  /** How many people are connected, according to the directory. */
  users: number | null;
  /** How many people may connect at the same time. */
  usersMax: number | null;
  /** usersMax - users, when both are known. */
  freeSlots: number | null;
  /** Signal to noise ratio in dB. */
  snrDb: number | null;
  /** Antenna description, with any HTML removed. */
  antenna: string;
  /** False when the operator reports the antenna as disconnected. */
  antennaConnected: boolean | null;
  /** Lowest frequency the receiver can tune, in Hz. Null when unknown. */
  minHz: number | null;
  /** Highest frequency the receiver can tune, in Hz. Null when unknown. */
  maxHz: number | null;
  /** True when the operator flagged the receiver in the public directory. */
  flagged: boolean;
  /**
   * The operator's external-API allowance, in channels.
   * `0` means "web only", a positive number is an allowance, `null` means no
   * policy was published. We only ever make programmatic requests when a
   * positive allowance was published.
   */
  extApi: number | null;
  /** Seconds the receiver has been running, when published. */
  uptimeSeconds: number | null;
  /**
   * The receiver's own frequency-scale offset, in Hz.
   *
   * The directory publishes this in hertz, and it is added to the frequency
   * the receiver tunes to. A receiver whose scale is off by more than about
   * a tenth of a kilohertz would land on the wrong signal.
   */
  freqOffsetHz: number | null;
  /** What the directory says about the receiver's state. */
  directoryState: DirectoryState;
  /** Base URL of the receiver, without a trailing slash. */
  url: string;
}

/** A receiver plus the reasons it is worth trying, in plain language. */
export interface RankedReceiver {
  receiver: Receiver;
  /** Honest, data-backed reasons. Empty when the data supports none. */
  reasons: string[];
}
