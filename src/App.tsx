import { useEffect, useMemo, useRef, useState } from "react";

import { ChoiceList } from "./components/ChoiceList";
import { Notice, type NoticeTone } from "./components/Notice";
import { NumbersDetail } from "./components/NumbersDetail";
import { NumbersHub } from "./components/NumbersHub";
import { ReceiverList } from "./components/ReceiverList";
import { SearchForm } from "./components/SearchForm";
import { describeAge, FRESHNESS_MS } from "./core/cache";
import {
  COMPATIBLE_EXPLANATION,
  describeDatasetCount,
  describeEligibleCount,
  describeShowingCount,
  FIGURES_PROVENANCE,
} from "./core/counts";
import { formatFrequencyKHz, formatTimestamp } from "./core/format";
import { buildTuningUrl } from "./core/kiwiUrl";
import {
  fixedTargetOf,
  getNumbersStation,
  type NumbersTuneRequest,
} from "./core/numbers";
import { parseRequest } from "./core/parse";
import { getPreset, type Preset } from "./core/presets";
import { REGIONS, type Region } from "./core/regions";
import { parseRoute, routeHash, type Route } from "./core/route";
import { countUsableReceivers, selectReceivers, SORT_OPTIONS, type SortKey } from "./core/select";
import { describeSnapshotDate } from "./core/snapshot";
import type { Mode, Receiver } from "./core/types";
import { useLiveStatus } from "./hooks/useLiveStatus";
import { useNow } from "./hooks/useNow";
import { useReceivers } from "./hooks/useReceivers";
import { useSchedule } from "./hooks/useSchedule";

interface NoticeState {
  tone: NoticeTone;
  title: string;
  body: string;
  notes: string[];
  suggestions: string[];
}

/** How many receivers are shown at first, and added each time. */
const PAGE_SIZE = 10;

/** The modes a visitor can pick when they gave us a frequency but no mode. */
const MODE_CHOICES: Mode[] = ["am", "usb", "lsb", "cw"];

/** The mode choices, with the one that is usual on this band marked. */
function modeChoices(suggested: Mode | null): Array<{ mode: Mode; suggested: boolean }> {
  const ordered = suggested
    ? [suggested, ...MODE_CHOICES.filter((mode) => mode !== suggested)]
    : MODE_CHOICES;
  return ordered.map((mode) => ({ mode, suggested: mode === suggested }));
}

/**
 * The station a "listen" address points at, when it points at one we know.
 *
 * Returns null for every other address, and for a station that is not in
 * the collection.
 */
function listenTargetFromRoute(route: Route): NumbersTuneRequest | null {
  if (route.view !== "listen") return null;
  const station = getNumbersStation(route.stationId);
  if (!station) return null;
  return { station, frequencyKHz: route.frequencyKHz, mode: route.mode };
}

export default function App() {
  const directory = useReceivers();
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  const { schedule, state: scheduleState } = useSchedule(
    route.view === "numbers" || route.view === "station",
  );
  const now = useNow();
  const [preset, setPreset] = useState<Preset | null>(null);
  const [custom, setCustom] = useState<{
    frequencyKHz: number;
    mode: Mode;
    /** A name for the request, when it is not one of our presets. */
    title?: string;
  } | null>(null);
  const [preferQuiet, setPreferQuiet] = useState(false);
  const [region, setRegion] = useState<Region | null>(null);
  const [searchText, setSearchText] = useState("");
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [modePrompt, setModePrompt] = useState<{
    frequencyKHz: number;
    suggestedMode: Mode | null;
    title?: string;
  } | null>(null);
  /**
   * The station from the collection that is open, when one is.
   *
   * This is kept here rather than read from the address alone, because a
   * choice the visitor makes must always be able to override it. Typing a
   * new request while a collection station is open has to replace it, not
   * be ignored.
   */
  const [numbersTarget, setNumbersTarget] = useState<NumbersTuneRequest | null>(() =>
    listenTargetFromRoute(parseRoute(window.location.hash)),
  );
  /**
   * How many receivers are on screen, and for which frequency.
   *
   * A new frequency starts again at the first group.
   */
  const [visible, setVisible] = useState<{ frequency: number | null; count: number }>({
    frequency: null,
    count: PAGE_SIZE,
  });
  /** The order the receivers are put in. */
  const [sort, setSort] = useState<SortKey>("best");

  // The address is the only place the collection's pages live, so the back
  // button and a shared link both work.
  useEffect(() => {
    const onHashChange = () => {
      const next = parseRoute(window.location.hash);
      setRoute(next);
      setNumbersTarget(listenTargetFromRoute(next));
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  /**
   * Go to a place.
   *
   * The route is set directly when the address is already there, so the
   * page still changes.
   */
  function navigate(next: Route) {
    const hash = routeHash(next);
    if (window.location.hash === hash) {
      setRoute(next);
      setNumbersTarget(listenTargetFromRoute(next));
    } else {
      window.location.hash = hash;
    }
    window.scrollTo({ top: 0 });
  }

  /**
   * Leave the collection, so a choice of the visitor's own is not ignored.
   *
   * The address is cleared as well, so it never says one thing while the
   * page shows another.
   */
  function leaveCollection() {
    setNumbersTarget(null);
    if (route.view === "listen") {
      navigate({ view: "home" });
    }
  }

  // A Tune In from the collection: the station, and the frequency and mode
  // the source published for it.
  const listenTarget = numbersTarget;

  const frequencyKHz =
    listenTarget?.frequencyKHz ?? custom?.frequencyKHz ?? preset?.frequencyKHz ?? null;
  const mode = listenTarget?.mode ?? custom?.mode ?? preset?.mode ?? null;
  const zoom = listenTarget ? (listenTarget.station.zoom ?? 10) : (preset?.zoom ?? 10);
  const extension = listenTarget ? undefined : preset?.extension;

  // A new frequency starts again at the first group. Adjusting the state
  // while rendering is React's own way of reacting to a changed input.
  if (visible.frequency !== frequencyKHz) {
    setVisible({ frequency: frequencyKHz, count: PAGE_SIZE });
  }
  const visibleCount = visible.frequency === frequencyKHz ? visible.count : PAGE_SIZE;

  // Every eligible receiver is ranked; the interface then shows the first
  // group of them and lets the visitor reveal the rest.
  const rankedAll = useMemo(
    () =>
      frequencyKHz === null
        ? []
        : selectReceivers(directory.receivers, frequencyKHz, {
            limit: 0,
            preferQuiet,
            region,
            sort,
          }),
    [directory.receivers, frequencyKHz, preferQuiet, region, sort],
  );

  const ranked = useMemo(() => rankedAll.slice(0, visibleCount), [rankedAll, visibleCount]);

  // How many receivers could serve this frequency, whatever the visitor's
  // own preferences are.
  const canServe = useMemo(
    () =>
      frequencyKHz === null
        ? 0
        : countUsableReceivers(directory.receivers, frequencyKHz),
    [directory.receivers, frequencyKHz],
  );

  const { statuses, attempted } = useLiveStatus(ranked.map((entry) => entry.receiver));

  // The guided first step: the one signal that transmits continuously, all year.
  const starterPreset = getPreset("wwv-10");

  /**
   * The name of the page, for the tab and for a screen reader.
   */
  const documentTitle = (() => {
    if (route.view === "numbers") return "Numbers & Mystery — EasyKiwi";
    if (route.view === "station") {
      const station = getNumbersStation(route.stationId);
      return station ? `${station.title} — EasyKiwi` : "Numbers & Mystery — EasyKiwi";
    }
    if (route.view === "listen" && listenTarget) {
      return `${listenTarget.station.title} — ${formatFrequencyKHz(
        listenTarget.frequencyKHz,
      )} ${listenTarget.mode.toUpperCase()} — EasyKiwi`;
    }
    if (frequencyKHz !== null) {
      return `${formatFrequencyKHz(frequencyKHz)} ${mode?.toUpperCase() ?? ""} — EasyKiwi`;
    }
    return "EasyKiwi — find a radio to listen to";
  })();

  /**
   * Tell the visitor that the page has changed.
   *
   * The heading of the new page is given the focus, so a screen reader
   * announces it and the keyboard does not stay on a button that is no
   * longer on the page. The first page is left alone: nobody asked for a
   * change then.
   */
  const firstPage = useRef(true);
  useEffect(() => {
    document.title = documentTitle;

    if (firstPage.current) {
      firstPage.current = false;
      return;
    }

    const heading = document.querySelector<HTMLElement>("main h1");
    heading?.focus();
  }, [documentTitle, route]);

  const buildUrl = (receiver: Receiver): string =>
    buildTuningUrl(receiver, {
      frequencyKHz: frequencyKHz ?? 0,
      mode: mode ?? "usb",
      zoom,
      extension,
    });

  function resetToChoices() {
    setPreset(null);
    setCustom(null);
    setModePrompt(null);
    setNotice(null);
    setPreferQuiet(false);
    setRegion(null);
    // A Tune In from the collection goes back to the collection.
    if (listenTarget) {
      setNumbersTarget(null);
      navigate({ view: "numbers" });
      return;
    }
    window.scrollTo({ top: 0 });
  }

  /** Open the Numbers & Mystery collection. */
  function openNumbers() {
    navigate({ view: "numbers" });
  }

  /**
   * Go back to the start of the journey.
   *
   * This is a change of page rather than a new document, so the visitor does
   * not wait for the receiver list to be fetched again.
   */
  function goHome() {
    setPreset(null);
    setCustom(null);
    setModePrompt(null);
    setNotice(null);
    setPreferQuiet(false);
    setRegion(null);
    setNumbersTarget(null);
    navigate({ view: "home" });
  }

  /** Open one station's details. */
  function openStation(stationId: string) {
    navigate({ view: "station", stationId });
  }

  /**
   * Tune in to one of the collection's broadcasts.
   *
   * The frequency and mode are the ones the source published, so the
   * receiver opens on exactly that.
   */
  function handleNumbersTuneIn(request: NumbersTuneRequest) {
    setPreset(null);
    setCustom(null);
    setModePrompt(null);
    setNotice(null);
    setPreferQuiet(false);
    setRegion(null);
    setNumbersTarget(request);
    navigate({
      view: "listen",
      stationId: request.station.id,
      frequencyKHz: request.frequencyKHz,
      mode: request.mode,
    });
  }

  function choosePreset(next: Preset) {
    leaveCollection();
    setPreset(next);
    setCustom(null);
    setModePrompt(null);
    setNotice(null);
    setPreferQuiet(false);
    setRegion(null);
    window.scrollTo({ top: 0 });
  }

  function handleSearch(text: string) {
    // Nothing typed is not a failed search - it is no search at all.
    if (text.trim() === "") return;

    const parsed = parseRequest(text);
    setNotice(null);
    setModePrompt(null);

    // A request of the visitor's own always wins, even when a station from
    // the collection is open. Otherwise the search would appear to do
    // nothing at all.
    leaveCollection();

    setPreferQuiet(parsed.preferQuiet);
    setRegion(parsed.region);

    // A request that names the collection, or one of its stations.
    if (parsed.collection) {
      setPreset(null);
      setCustom(null);

      const station = parsed.stationId ? getNumbersStation(parsed.stationId) : undefined;
      const fixed = station ? fixedTargetOf(station) : null;

      if (station && fixed) {
        // The station always uses the same frequency, so we can go straight
        // to it.
        handleNumbersTuneIn({ station, frequencyKHz: fixed.frequencyKHz, mode: fixed.mode });
        return;
      }

      openNumbers();
      return;
    }

    if (parsed.presetId) {
      const found = getPreset(parsed.presetId);
      if (found) {
        setPreset(found);
        setCustom(null);
        if (parsed.notes.length > 0) {
          setNotice({
            tone: "info",
            title: "What we understood",
            body: parsed.explanation,
            notes: parsed.notes,
            suggestions: [],
          });
        }
        window.scrollTo({ top: 0 });
        return;
      }
    }

    if (parsed.frequencyKHz !== null) {
      if (parsed.mode) {
        setCustom({
          frequencyKHz: parsed.frequencyKHz,
          mode: parsed.mode,
          title: parsed.title ?? undefined,
        });
        setPreset(null);
        window.scrollTo({ top: 0 });
        return;
      }
      setModePrompt({
        frequencyKHz: parsed.frequencyKHz,
        suggestedMode: parsed.suggestedMode,
        title: parsed.title ?? undefined,
      });
      setPreset(null);
      setCustom(null);
      return;
    }

    setPreset(null);
    setCustom(null);
    setNotice({
      tone: "warning",
      title: "We did not understand that",
      body: parsed.explanation,
      notes: parsed.notes,
      suggestions: parsed.suggestions,
    });
  }

  function handleListen(receiver: Receiver) {
    const url = buildUrl(receiver);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const directoryNotice = (() => {
    if (directory.state === "loading" && directory.receivers.length === 0) {
      return <Notice tone="info" title="Loading the list of public receivers..." />;
    }
    if (directory.state === "error") {
      return (
        <Notice
          tone="error"
          title="We could not reach the receiver list"
          action={
            <button type="button" className="btn" onClick={directory.retry}>
              Try again
            </button>
          }
        >
          <p>
            {directory.error ??
              "The public list of receivers is not answering right now, so we cannot show you one."}
          </p>
        </Notice>
      );
    }
    if (directory.origin === "snapshot") {
      return (
        <Notice tone="warning" title="This is a saved copy of the receiver list">
          <p>
            The live list of receivers could not be reached, so we are showing the copy that
            comes with this app
            {directory.asOf ? `, made on ${describeSnapshotDate(directory.asOf)}` : ""}. The
            receivers, and how many free slots they had, are as they were then.
          </p>
          {directory.failures.length > 0 ? (
            <p className="muted small">
              We tried {directory.failures.map((failure) => failure.url).join(", ")}.
            </p>
          ) : null}
        </Notice>
      );
    }
    if (directory.stale) {
      const old = directory.ageMs !== null && directory.ageMs >= FRESHNESS_MS;
      return (
        <Notice
          tone="warning"
          title={
            old
              ? "This is an older copy of the receiver list"
              : "We could not check for a newer list of receivers"
          }
          action={
            <button type="button" className="btn" onClick={directory.retry}>
              Try again
            </button>
          }
        >
          <p>
            {old
              ? "We could not reach the receiver list, so we are showing the copy we saved "
              : "The list did not answer, so we are still showing the copy we saved "}
            {directory.ageMs !== null ? describeAge(directory.ageMs) : "earlier"}. The receivers
            listed may have changed.
          </p>
          {directory.error ? <p className="muted small">{directory.error}</p> : null}
        </Notice>
      );
    }
    return null;
  })();

  const selectionSummary = preset ?? null;
  /** The station whose details are being shown, when one is. */
  const detailStation =
    route.view === "station" ? (getNumbersStation(route.stationId) ?? null) : null;

  return (
    <div className="app">
      <header className="site-header">
        <a
          className="brand"
          href="./"
          aria-label="EasyKiwi - back to the start"
          onClick={(event) => {
            // A change of page, not a new document: the receiver list does
            // not have to be fetched again.
            event.preventDefault();
            goHome();
          }}
        >
          <span className="brand-mark" aria-hidden="true">
            🥝
          </span>
          EasyKiwi
        </a>
        <p className="tagline">Find a radio to listen to. It opens already tuned.</p>
        <nav className="site-nav" aria-label="Sections">
          <a
            href="#numbers"
            onClick={(event) => {
              event.preventDefault();
              openNumbers();
            }}
          >
            Numbers &amp; Mystery
          </a>
        </nav>
        {route.view === "numbers" || route.view === "station" ? (
          <p className="muted small">
            {scheduleState === "ready" && schedule
              ? `The saved transmission schedule was checked on ${formatTimestamp(
                  schedule.lastVerifiedAt,
                )}.`
              : "The saved transmission schedule could not be read."}
          </p>
        ) : directory.state === "ready" && !directory.stale ? (
          <p className="muted small">
            {describeDatasetCount({
              listed: directory.receivers.length,
              compatible: canServe,
              shown: ranked.length,
              frequencyKHz: frequencyKHz ?? 0,
              origin: directory.origin === "snapshot" ? "snapshot" : "live",
              asOf: directory.asOf,
            })}
            {directory.skipped > 0 ? ` ${directory.skipped} records were unusable.` : ""}
          </p>
        ) : null}
      </header>

      <main>
        {directoryNotice}

        {modePrompt !== null ? (
          <Notice tone="info" title="Which mode do you want?">
            <p>
              We read <strong>{formatFrequencyKHz(modePrompt.frequencyKHz)}</strong> from your
              request, but not the mode. Pick the one that sounds right - you can change it on
              the receiver&apos;s own page afterwards.
            </p>
            <p className="chip-row">
              {modeChoices(modePrompt.suggestedMode).map((choice) => (
                <button
                  key={choice.mode}
                  type="button"
                  className="chip chip-button"
                  onClick={() => {
                    setCustom({
                      frequencyKHz: modePrompt.frequencyKHz,
                      mode: choice.mode,
                      title: modePrompt.title,
                    });
                    setModePrompt(null);
                  }}
                >
                  {choice.mode.toUpperCase()}
                  {choice.suggested ? " (usual here)" : ""}
                </button>
              ))}
            </p>
            <p className="muted small">
              AM is what shortwave broadcasters use. USB and LSB are for talking. CW is morse
              code.
            </p>
          </Notice>
        ) : null}

        {notice ? (
          <Notice tone={notice.tone} title={notice.title}>
            <p>{notice.body}</p>
            {notice.notes.map((note) => (
              <p key={note} className="muted">
                {note}
              </p>
            ))}
            {notice.suggestions.length > 0 ? (
              <p className="chip-row">
                {notice.suggestions.map((suggestion) => (
                  <span key={suggestion} className="chip chip-quiet">
                    {suggestion}
                  </span>
                ))}
              </p>
            ) : null}
          </Notice>
        ) : null}

        {route.view === "numbers" ? (
          <NumbersHub
            schedule={schedule}
            scheduleState={scheduleState}
            now={now}
            onTuneIn={handleNumbersTuneIn}
            onOpenDetails={openStation}
            onGoHome={goHome}
          />
        ) : route.view === "station" ? (
          detailStation ? (
            <NumbersDetail
              station={detailStation}
              schedule={schedule}
              scheduleState={scheduleState}
              now={now}
              onTuneIn={handleNumbersTuneIn}
            />
          ) : (
            <Notice tone="warning" title="We do not know that station">
              <p>
                There is no station called &quot;{route.stationId}&quot; in the collection.
              </p>
              <p>
                <a href="#numbers" className="btn btn-link">
                  ← Numbers &amp; Mystery
                </a>
              </p>
            </Notice>
          )
        ) : frequencyKHz === null ? (
          <ChoiceList
            onChoose={choosePreset}
            onSearch={handleSearch}
            searchText={searchText}
            onSearchTextChange={setSearchText}
            starterPreset={starterPreset}
            onOpenNumbers={openNumbers}
          />
        ) : (
          <section className="selection" aria-labelledby="selection-heading">
            <button type="button" className="btn btn-link" onClick={resetToChoices}>
              {listenTarget ? "← Back to Numbers & Mystery" : "← Choose something else"}
            </button>

            <SearchForm
              searchText={searchText}
              onSearchTextChange={setSearchText}
              onSearch={handleSearch}
            />

            <h1 id="selection-heading" tabIndex={-1}>
              {listenTarget
                ? listenTarget.station.title
                : selectionSummary
                  ? selectionSummary.title
                  : (custom?.title ?? formatFrequencyKHz(frequencyKHz))}
            </h1>

            <p className="chip-row">
              <span className="chip">{formatFrequencyKHz(frequencyKHz)}</span>
              <span className="chip chip-quiet">{mode?.toUpperCase()}</span>
              {listenTarget ? (
                <span className="chip chip-quiet">{listenTarget.station.enigmaId}</span>
              ) : null}
              {preset ? <span className="chip chip-quiet">{preset.bandLabel}</span> : null}
              {preferQuiet ? <span className="chip chip-quiet">quiet receivers</span> : null}
              {region ? <span className="chip chip-quiet">{region.label}</span> : null}
            </p>

            {listenTarget ? (
              <>
                <p className="lede">{listenTarget.station.summary}</p>
                <details className="explain">
                  <summary>What you will hear</summary>
                  <div className="explain-body">
                    <p>{listenTarget.station.whatYouHear}</p>
                    <p>
                      <a
                        href={`#station/${listenTarget.station.id}`}
                        onClick={(event) => {
                          event.preventDefault();
                          openStation(listenTarget.station.id);
                        }}
                      >
                        More about {listenTarget.station.title}
                      </a>
                    </p>
                  </div>
                </details>
              </>
            ) : preset ? (
              <>
                <p className="lede">{preset.summary}</p>
                <details className="explain">
                  <summary>What you will hear</summary>
                  <div className="explain-body">
                    <p>{preset.whatYouHear}</p>
                    <p>
                      <strong>Why {preset.mode.toUpperCase()}:</strong> {preset.whyThisMode}
                    </p>
                    <p>
                      <strong>Good to know:</strong> {preset.goodToKnow}
                    </p>
                    {preset.learnMore ? (
                      <p>
                        <a
                          href={preset.learnMore.href}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          {preset.learnMore.label}
                        </a>
                      </p>
                    ) : null}
                  </div>
                </details>
              </>
            ) : (
              <p className="lede">
                We will open a receiver tuned to {formatFrequencyKHz(frequencyKHz)} in{" "}
                {mode?.toUpperCase()} mode.
              </p>
            )}

            <div className="list-header">
              <h2 className="section-heading">
                Receivers for {formatFrequencyKHz(frequencyKHz)}
              </h2>
              <div className="list-controls">
                <div className="sort-control">
                  <label htmlFor="region-receivers">Region</label>
                  <select
                    id="region-receivers"
                    title="Only receivers whose published location mentions a place in this region."
                    value={region?.id ?? ""}
                    onChange={(event) => {
                      const chosen = REGIONS.find((entry) => entry.id === event.target.value);
                      setRegion(chosen ?? null);
                    }}
                  >
                    <option value="">Anywhere</option>
                    {REGIONS.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sort-control">
                  <label htmlFor="sort-receivers">Sort by</label>
                  <select
                    id="sort-receivers"
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SortKey)}
                  >
                    {SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {directory.state === "loading" && directory.receivers.length === 0 ? (
              <Notice tone="info" title="Loading the list of public receivers..." />
            ) : ranked.length === 0 ? (
              <Notice tone="warning" title="No receiver to offer right now">
                {canServe === 0 ? (
                  <p>
                    None of the {directory.receivers.length.toLocaleString()} listed receivers
                    can serve {formatFrequencyKHz(frequencyKHz)}. That is unusual - try another
                    frequency or transmission, or try again later.
                  </p>
                ) : (
                  <p>
                    {canServe} receivers can serve {formatFrequencyKHz(frequencyKHz)}, but
                    none of them publishes a location in {region?.label}. Try without the
                    region, or choose something else.
                  </p>
                )}
              </Notice>
            ) : (
              <>
                <ReceiverList
                  ranked={ranked}
                  statuses={statuses}
                  attempted={attempted}
                  buildUrl={buildUrl}
                  onListen={handleListen}
                  dataSource={{
                    kind: directory.origin === "snapshot" ? "snapshot" : "live",
                    asOf: directory.asOf,
                  }}
                />
                <p className="muted small">
                  {describeEligibleCount({
                    listed: directory.receivers.length,
                    compatible: canServe,
                    shown: ranked.length,
                    frequencyKHz,
                    origin: directory.origin === "snapshot" ? "snapshot" : "live",
                    asOf: directory.asOf,
                  })}
                </p>
                <p className="muted small" aria-live="polite">
                  {describeShowingCount({
                    showing: ranked.length,
                    available: rankedAll.length,
                    filtered: preferQuiet || region !== null,
                  })}
                </p>
                {rankedAll.length > ranked.length ? (
                  <button
                    type="button"
                    className="btn btn-more"
                    onClick={() =>
                      setVisible({ frequency: frequencyKHz, count: visibleCount + PAGE_SIZE })
                    }
                  >
                    Show {Math.min(PAGE_SIZE, rankedAll.length - ranked.length)} more receivers
                  </button>
                ) : null}
                <p className="muted small">{COMPATIBLE_EXPLANATION}</p>
                <p className="muted small">{FIGURES_PROVENANCE}</p>
                <p className="listen-note">
                  <strong>Listen</strong> opens the receiver&apos;s own page in another tab,
                  already tuned. Browsers only let a page make sound after you have interacted
                  with it, so if that page shows a <span aria-hidden="true">&#9654;</span> button
                  or the words &ldquo;Click to start KiwiSDR&rdquo;, click it once and the sound
                  starts.
                </p>
              </>
            )}
          </section>
        )}
      </main>

      <footer className="site-footer">
        <p>
          EasyKiwi only picks a receiver and opens it. The audio, the waterfall and the controls
          belong to the KiwiSDR receiver, run by volunteers around the world - please treat them
          kindly.
        </p>
        <p className="muted small">
          Receiver list from the public KiwiSDR directory. Availability shown is what the
          directory and the receiver itself reported; it can change at any moment.
        </p>
      </footer>
    </div>
  );
}
