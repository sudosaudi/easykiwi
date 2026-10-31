import { shortAntenna } from "../core/format";
import { availabilityOf, type DataSource, type LiveStatus } from "../core/status";
import type { RankedReceiver, Receiver } from "../core/types";

/** One receiver, as a row. */
function ReceiverRow({
  ranked,
  live,
  attempted,
  dataSource,
  buildUrl,
  onListen,
}: {
  ranked: RankedReceiver;
  live: LiveStatus | null | undefined;
  attempted: boolean;
  dataSource: DataSource;
  buildUrl: (receiver: Receiver) => string;
  onListen: (receiver: Receiver) => void;
}) {
  const { receiver, reasons } = ranked;
  const availability = availabilityOf(receiver, live ?? null, attempted, dataSource);

  // Many operators put the place in the name as well. Say it once.
  const showLocation =
    receiver.location !== "" && !receiver.name.toLowerCase().includes(receiver.location.toLowerCase());

  return (
    <li className="receiver">
      <div className="receiver-main">
        <h3 className="receiver-name">{receiver.name}</h3>
        {showLocation ? <p className="receiver-location">{receiver.location}</p> : null}
  {shortAntenna(receiver.antenna) !== "" ? (
    <p className="receiver-antenna" title={receiver.antenna}>
      <span className="receiver-antenna-label">Antenna:</span> {shortAntenna(receiver.antenna)}
    </p>
  ) : null}
        <p className="chip-row">
          <span
            className={`chip status status-${availability.level}`}
            title={availability.detail}
          >
            {availability.label}
          </span>
          {reasons.map((reason) => (
            <span key={reason} className="chip chip-quiet">
              {reason}
            </span>
          ))}
        </p>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => onListen(receiver)}
        data-receiver-url={buildUrl(receiver)}
      >
        Listen
        <span className="sr-only"> on {receiver.name}</span>
      </button>
    </li>
  );
}

/**
 * The receivers we are offering, with an honest word about each one's state.
 */
export function ReceiverList({
  ranked,
  statuses,
  attempted,
  dataSource,
  buildUrl,
  onListen,
}: {
  ranked: RankedReceiver[];
  statuses: Map<string, LiveStatus>;
  attempted: Set<string>;
  dataSource: DataSource;
  buildUrl: (receiver: Receiver) => string;
  onListen: (receiver: Receiver) => void;
}) {
  return (
    <ul className="receivers">
      {ranked.map((entry) => (
        <ReceiverRow
          key={entry.receiver.id}
          ranked={entry}
          live={statuses.get(entry.receiver.id)}
          attempted={attempted.has(entry.receiver.id)}
          dataSource={dataSource}
          buildUrl={buildUrl}
          onListen={onListen}
        />
      ))}
    </ul>
  );
}
