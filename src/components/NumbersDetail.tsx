import { formatFrequencyKHz } from "../core/format";
import {
  fixedTargetOf,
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
  type ScheduleState,
} from "../core/schedule";
import type { Mode } from "../core/types";

/** How many upcoming transmissions the detail page lists. */
const LISTED_TRANSMISSIONS = 12;

/** One scheduled transmission, as a row. */
function TransmissionRow({
  startUtc,
  frequencyKHz,
  modes,
  target,
  note,
  station,
  onTuneIn,
}: {
  startUtc: string;
  frequencyKHz: number;
  modes: Mode[];
  target: string | null;
  note: string | null;
  station: NumbersStation;
  onTuneIn: (request: NumbersTuneRequest) => void;
}) {
  return (
    <li className="transmission">
      <div className="transmission-when">
        <span className="transmission-time">{formatLocalDateTime(startUtc)}</span>
        <span className="transmission-utc">{formatUtcTime(startUtc)}</span>
      </div>
      <div className="transmission-what">
        <span className="transmission-freq">{formatFrequencyKHz(frequencyKHz)}</span>
        <span className="chip chip-quiet">
          {modes.map((mode) => mode.toUpperCase()).join(" or ")}
        </span>
        {target ? <span className="chip chip-quiet">Target: {target}</span> : null}
        {note ? <span className="chip chip-quiet">{note}</span> : null}
      </div>
      <button
        type="button"
        className="btn btn-primary btn-small"
        onClick={() =>
          onTuneIn({
            station,
            frequencyKHz,
            mode: modes[0] ?? "usb",
          })
        }
      >
        Tune In
        <span className="sr-only">
          {" "}
          to {formatFrequencyKHz(frequencyKHz)} {modes[0]?.toUpperCase()}
        </span>
      </button>
    </li>
  );
}

/**
 * One station in full.
 *
 * The three kinds of information are kept apart on purpose: what is
 * established, what the source itself reports, and what is only theory.
 */
export function NumbersDetail({
  station,
  schedule,
  scheduleState,
  now,
  onTuneIn,
}: {
  station: NumbersStation;
  schedule: ScheduleFile | null;
  /** Whether the saved schedule could be read. */
  scheduleState: ScheduleState;
  /** The current time, so the schedule is judged against the right moment. */
  now: number;
  onTuneIn: (request: NumbersTuneRequest) => void;
}) {
  const fixed = fixedTargetOf(station);
  const transmissions = station.calendarKey
    ? upcomingTransmissions(schedule, station.calendarKey, now, LISTED_TRANSMISSIONS)
    : [];

  return (
    <section className="numbers numbers-detail" aria-labelledby="station-heading">
      <p className="muted small">
        <a href="#numbers" className="btn btn-link">
          ← Numbers &amp; Mystery
        </a>
      </p>

      <h1 id="station-heading">{station.title}</h1>

      <p className="chip-row">
        <span className="chip">{station.enigmaId}</span>
        <span className="chip chip-quiet">{station.classification}</span>
        <span className="chip chip-quiet">{station.voice}</span>
        <span className="chip chip-quiet">{station.emission}</span>
      </p>

      {station.alsoKnownAs.length > 0 ? (
        <p className="muted small">Also known as: {station.alsoKnownAs.join(", ")}</p>
      ) : null}

      <p className="lede">{station.summary}</p>

      <p className="card-actions">
        {fixed ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              onTuneIn({
                station,
                frequencyKHz: fixed.frequencyKHz,
                mode: fixed.mode,
              })
            }
          >
            Tune In
            <span className="sr-only">
              {" "}
              to {formatFrequencyKHz(fixed.frequencyKHz)} {fixed.mode.toUpperCase()}
            </span>
          </button>
        ) : null}
      </p>

      <details className="explain" open>
        <summary>What you will hear</summary>
        <div className="explain-body">
          <p>{station.whatYouHear}</p>
        </div>
      </details>

      <section className="detail-block" aria-labelledby="station-frequency-heading">
        <h2 id="station-frequency-heading">Frequency and mode</h2>
        {fixed ? (
          <p>
            It transmits on <strong>{formatFrequencyKHz(fixed.frequencyKHz)}</strong> (
            {fixed.frequencyKHz} kHz) in <strong>{fixed.mode.toUpperCase()}</strong> mode. That is
            the same every day, so you can tune in whenever you like.
          </p>
        ) : (
          <p>
            This station has <strong>no permanent frequency</strong>. The published schedule says
            which frequency each transmission uses, and that changes from day to day and from
            month to month. We will not give you a made-up default - pick a transmission below and
            we will tune to exactly that.
          </p>
        )}
        {station.publishedFrequenciesKHz.length > 0 ? (
          <p className="muted small">
            Frequencies published for this station:{" "}
            {station.publishedFrequenciesKHz.map((frequency) => frequency).join(", ")} kHz.
          </p>
        ) : null}
      </section>

      <section className="detail-block" aria-labelledby="station-schedule-heading">
        <h2 id="station-schedule-heading">Scheduled transmissions</h2>
        {transmissions.length > 0 ? (
          <>
            <p className="muted small">
              Times are shown in {localTimeZoneName()}, with the UTC time alongside.
            </p>
            <ul className="transmissions">
              {transmissions.map((transmission, index) => (
                <TransmissionRow
                  key={`${transmission.startUtc}-${transmission.frequencyKHz}-${index}`}
                  startUtc={transmission.startUtc}
                  frequencyKHz={transmission.frequencyKHz}
                  modes={transmission.modes}
                  target={transmission.target}
                  note={transmission.note}
                  station={station}
                  onTuneIn={onTuneIn}
                />
              ))}
            </ul>
            <p className="muted small">
              The next one is{" "}
              <strong>
                {formatLocalDateTime(transmissions[0]?.startUtc ?? "")}
              </strong>{" "}
              ({describeCountdown(transmissions[0]?.startUtc ?? "")}).
            </p>
          </>
        ) : station.scheduleDependent ? (
          <p>
            {scheduleState === "error"
              ? "We could not read the saved schedule, so we cannot say when this station next transmits."
              : scheduleState === "loading"
                ? "We are reading the saved schedule."
                : "No transmission is scheduled for this station in the saved schedule. The schedule is checked regularly, so try again later."}
          </p>
        ) : (
          <p>
            This station does not appear in the published schedule, because it does not follow one:
            it transmits continuously.
          </p>
        )}
      </section>

      <section className="detail-block" aria-labelledby="station-established-heading">
        <h2 id="station-established-heading">What is established</h2>
        <ul className="fact-list">
          {station.established.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </section>

      <section className="detail-block" aria-labelledby="station-reported-heading">
        <h2 id="station-reported-heading">What Priyom reports</h2>
        <ul className="fact-list">
          {station.reported.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
        <p className="muted small">
          These are the source&apos;s own claims. They have not been confirmed independently.
        </p>
      </section>

      <section className="detail-block" aria-labelledby="station-theories-heading">
        <h2 id="station-theories-heading">Theory, not fact</h2>
        <ul className="fact-list">
          {station.theories.map((theory) => (
            <li key={theory}>{theory}</li>
          ))}
        </ul>
        <p className="muted small">
          Nobody has ever proved what these broadcasts are for. Read them as possibilities, not
          answers.
        </p>
      </section>

      <section className="detail-block" aria-labelledby="station-sources-heading">
        <h2 id="station-sources-heading">Sources</h2>
        <ul className="fact-list">
          {station.sources.map((source) => (
            <li key={source.href}>
              <a href={source.href} target="_blank" rel="noreferrer noopener">
                {source.label}
              </a>
            </li>
          ))}
          {schedule ? (
            <li>
              <a href={schedule.source.page} target="_blank" rel="noreferrer noopener">
                {schedule.source.name} - published schedule
              </a>
            </li>
          ) : null}
        </ul>
        {schedule ? (
          <p className="muted small">
            Schedule last checked against the source on{" "}
            {new Date(schedule.lastVerifiedAt).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
            . The saved schedule covers{" "}
            {new Date(schedule.window.from).toLocaleDateString(undefined, {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}{" "}
            to{" "}
            {new Date(schedule.window.to).toLocaleDateString(undefined, {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
            .
          </p>
        ) : (
          <p className="muted small">
            The saved schedule could not be read, so only the stations with a permanent frequency
            can be tuned in.
          </p>
        )}
      </section>
    </section>
  );
}
