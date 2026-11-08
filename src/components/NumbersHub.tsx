import { useMemo, useState } from "react";

import { formatFrequencyKHz } from "../core/format";
import {
  fixedTargetOf,
  NUMBERS_STATIONS,
  type NumbersStation,
  type NumbersTuneRequest,
} from "../core/numbers";
import {
  describeCountdown,
  formatLocalDateTime,
  formatUtcTime,
  localTimeZoneName,
  upcomingTransmissions,
  type ScheduleFile,
  type ScheduledTransmission,
  type ScheduleState,
} from "../core/schedule";
import type { Mode } from "../core/types";

/** How many upcoming transmissions a card lists. */
const LISTED_TRANSMISSIONS = 4;

/** What the visitor has picked on each card. */
interface CardChoice {
  /** Which of the listed transmissions is selected. */
  index: number;
  /** The mode, when the visitor has chosen one. */
  mode: Mode | null;
}

/**
 * The schedule of one station, as the card shows it.
 *
 * An empty list means there is nothing scheduled that we know of - which is
 * the honest answer for a station that transmits continuously.
 */
function useStationSchedule(
  schedule: ScheduleFile | null,
  station: NumbersStation,
  now: number,
): ScheduledTransmission[] {
  return useMemo(() => {
    if (!station.calendarKey) return [];
    return upcomingTransmissions(schedule, station.calendarKey, now, LISTED_TRANSMISSIONS);
  }, [schedule, station, now]);
}

/** One transmission, as a row. */
function TransmissionRow({
  transmission,
  onTuneIn,
  station,
}: {
  transmission: ScheduledTransmission;
  onTuneIn: (request: NumbersTuneRequest) => void;
  station: NumbersStation;
}) {
  return (
    <li className="transmission">
      <div className="transmission-when">
        <span className="transmission-time">{formatLocalDateTime(transmission.startUtc)}</span>
        <span className="transmission-utc">{formatUtcTime(transmission.startUtc)}</span>
      </div>
      <div className="transmission-what">
        <span className="transmission-freq">
          {formatFrequencyKHz(transmission.frequencyKHz)}
        </span>
        <span className="chip chip-quiet">
          {transmission.modes.map((mode) => mode.toUpperCase()).join(" or ")}
        </span>
        {transmission.target ? (
          <span className="chip chip-quiet">Target: {transmission.target}</span>
        ) : null}
        {transmission.note ? (
          <span className="chip chip-quiet">{transmission.note}</span>
        ) : null}
      </div>
      <button
        type="button"
        className="btn btn-primary btn-small"
        onClick={() =>
          onTuneIn({
            station,
            frequencyKHz: transmission.frequencyKHz,
            mode: transmission.modes[0] ?? "usb",
          })
        }
      >
        Tune In
        <span className="sr-only">
          {" "}
          to {formatFrequencyKHz(transmission.frequencyKHz)}{" "}
          {transmission.modes[0]?.toUpperCase()}
        </span>
      </button>
    </li>
  );
}

/** One station, as a card in the collection. */
export function StationCard({
  station,
  schedule,
  scheduleState,
  now,
  onTuneIn,
  onOpenDetails,
}: {
  station: NumbersStation;
  schedule: ScheduleFile | null;
  /** Whether the saved schedule could be read. */
  scheduleState: ScheduleState;
  /** The current time, so the schedule is judged against the right moment. */
  now: number;
  onTuneIn: (request: NumbersTuneRequest) => void;
  onOpenDetails: (stationId: string) => void;
}) {
  const transmissions = useStationSchedule(schedule, station, now);
  const fixed = fixedTargetOf(station);

  const [choice, setChoice] = useState<CardChoice>({ index: 0, mode: null });

  const selected = transmissions[choice.index] ?? transmissions[0] ?? null;
  const selectedMode: Mode | null = selected
    ? selected.modes.includes(choice.mode as Mode)
      ? (choice.mode as Mode)
      : (selected.modes[0] ?? null)
    : null;

  const modes = selected ? selected.modes : [];
  const multiMode = modes.length > 1;

  /** The frequency and mode a Tune In would use. */
  const target = (() => {
    if (selected && selectedMode) {
      return { frequencyKHz: selected.frequencyKHz, mode: selectedMode };
    }
    if (fixed) return fixed;
    return null;
  })();

  return (
    <li className="card card-station" data-station={station.id}>
      <h3 className="card-title">{station.title}</h3>
      <p className="card-meta">
        <span className="chip">{station.enigmaId}</span>
        <span className="chip chip-quiet">{station.classification}</span>
        <span className="chip chip-quiet">{station.voice}</span>
      </p>
      <p className="card-summary">{station.summary}</p>

      {fixed ? (
        <p className="station-frequency">
          <span className="station-frequency-value">
            {formatFrequencyKHz(fixed.frequencyKHz)}
          </span>
          <span className="chip chip-quiet">{fixed.mode.toUpperCase()}</span>
          <span className="muted small">
            ({fixed.frequencyKHz} kHz {fixed.mode.toUpperCase()})
          </span>
        </p>
      ) : (
        <p className="station-frequency">
          <span className="chip chip-quiet">Schedule-dependent</span>
          <span className="muted small">No permanent frequency - pick a transmission below.</span>
        </p>
      )}

      {selected ? (
        <div className="station-next">
          <p className="station-next-label">Next transmission</p>
          <p className="station-next-when">
            <strong>{formatLocalDateTime(selected.startUtc)}</strong>{" "}
            <span className="muted">({localTimeZoneName()})</span>
          </p>
          <p className="muted small">
            {formatFrequencyKHz(selected.frequencyKHz)} ·{" "}
            {selected.modes.map((mode) => mode.toUpperCase()).join(" or ")}
            {selected.target ? ` · Target: ${selected.target}` : ""} ·{" "}
            {describeCountdown(selected.startUtc)}
          </p>
          {multiMode ? (
            <p className="station-mode">
              <label htmlFor={`mode-${station.id}`}>Receive as</label>
              <select
                id={`mode-${station.id}`}
                value={selectedMode ?? ""}
                onChange={(event) =>
                  setChoice((current) => ({
                    ...current,
                    mode: event.target.value as Mode,
                  }))
                }
              >
                {modes.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode.toUpperCase()}
                  </option>
                ))}
              </select>
            </p>
          ) : null}
        </div>
      ) : station.scheduleDependent ? (
        <div className="station-next">
          <p className="station-next-label">Next transmission</p>
          <p className="muted small">
            {scheduleState === "error"
              ? "We could not read the saved schedule, so we cannot say when this station next transmits."
              : scheduleState === "loading"
                ? "We are reading the saved schedule."
                : "No transmission is scheduled in the saved schedule. The schedule is checked regularly, so try again later."}
          </p>
        </div>
      ) : (
        <div className="station-next">
          <p className="station-next-label">Schedule</p>
          <p className="muted small">
            This one transmits continuously. There is nothing to wait for - tune in and listen
            whenever you like.
          </p>
        </div>
      )}

      {transmissions.length > 0 ? (
        <details className="explain">
          <summary>Other scheduled transmissions</summary>
          <ul className="transmissions">
            {transmissions.map((transmission, index) => (
              <TransmissionRow
                key={`${transmission.startUtc}-${transmission.frequencyKHz}-${index}`}
                transmission={transmission}
                station={station}
                onTuneIn={onTuneIn}
              />
            ))}
          </ul>
        </details>
      ) : null}

      <details className="explain">
        <summary>What you will hear</summary>
        <div className="explain-body">
          <p>{station.whatYouHear}</p>
        </div>
      </details>

      <p className="card-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={target === null}
          onClick={() => {
            if (!target) return;
            onTuneIn({ station, frequencyKHz: target.frequencyKHz, mode: target.mode });
          }}
        >
          Tune In
          <span className="sr-only"> to {station.title}</span>
        </button>
        <button
          type="button"
          className="btn btn-link"
          onClick={() => onOpenDetails(station.id)}
        >
          Details
          <span className="sr-only"> about {station.title}</span>
        </button>
      </p>
      {target === null ? (
        <p className="muted small">
          There is nothing to tune to yet. Pick one of the scheduled transmissions above.
        </p>
      ) : null}
    </li>
  );
}

/**
 * The Numbers & Mystery collection.
 *
 * Five stations that are worth a listen, in one place: a signal that has
 * buzzed since 1976, three number stations, and one that counts in Morse
 * code.
 */
export function NumbersHub({
  schedule,
  scheduleState,
  now,
  onTuneIn,
  onOpenDetails,
  onGoHome,
}: {
  schedule: ScheduleFile | null;
  /** Whether the saved schedule could be read. */
  scheduleState: ScheduleState;
  /** The current time, so the schedule is judged against the right moment. */
  now: number;
  onTuneIn: (request: NumbersTuneRequest) => void;
  onOpenDetails: (stationId: string) => void;
  /** Go back to the start of the journey. */
  onGoHome: () => void;
}) {
  return (
    <section className="numbers" aria-labelledby="numbers-heading">
      <p className="muted small">
        <button type="button" className="btn btn-link" onClick={onGoHome}>
          ← Back to the start
        </button>
      </p>

      <h1 id="numbers-heading">Numbers &amp; Mystery</h1>
      <p className="lede">
        Five broadcasts that do not sound like anything else on shortwave. A hum that has not
        stopped since 1976, three number stations that read out digits to somebody, and one that
        counts in Morse code. Everything here is real and still being transmitted - pick one and
        we will find you a receiver to listen on.
      </p>

      {scheduleState === "error" ? (
        <p className="muted small">
          The saved transmission schedule could not be read, so the cards below cannot say when
          each station next transmits. The stations that always use the same frequency can still
          be tuned in.
        </p>
      ) : null}

      <ul className="card-grid">
        {NUMBERS_STATIONS.map((station) => (
          <StationCard
            key={station.id}
            station={station}
            schedule={schedule}
            scheduleState={scheduleState}
            now={now}
            onTuneIn={onTuneIn}
            onOpenDetails={onOpenDetails}
          />
        ))}
      </ul>
    </section>
  );
}
