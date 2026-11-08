# EasyKiwi

**Find a radio to listen to. It opens already tuned.**

EasyKiwi helps people discover public [KiwiSDR](https://kiwisdr.com/) receivers and open a
chosen one already tuned to the intended frequency and operating mode.

You listen through the receiver's own website. EasyKiwi does not create a radio stream, and
it does not have an audio player of its own.

---

## Table of contents

- [What it does, and why](#what-it-does-and-why)
- [Features](#features)
- [Screenshots](#screenshots)
- [Technology](#technology)
- [Requirements and installation](#requirements-and-installation)
- [Commands](#commands)
- [Architecture](#architecture)
- [Receiver-directory data flow](#receiver-directory-data-flow)
- [Receiver selection and counts](#receiver-selection-and-counts)
- [KiwiSDR tuning behaviour](#kiwisdr-tuning-behaviour)
- [Testing and verification](#testing-and-verification)
- [Limitations and troubleshooting](#limitations-and-troubleshooting)
- [Credits](#credits)
- [The guide](#the-guide)

---

## What it does, and why

Shortwave radio is wonderful to listen to and hostile to start with. Before you hear a
single voice you are expected to understand frequency notation, sidebands, propagation,
receivers, waterfalls and URL parameters. Most people give up first.

Meanwhile, hundreds of public KiwiSDR receivers around the world are already listening to
the whole shortwave band, and anyone can open one in a browser and hear it. Those
receivers are free and run by volunteers - but for somebody who does not know what they
are looking for, they are almost impossible to find.

EasyKiwi closes that gap. It does two things:

1. **Chooses a suitable receiver** for a frequency you picked, from the public KiwiSDR
   directory, and tells you honestly what is known about it.
2. **Opens the real KiwiSDR interface** with the right tuning parameters, in a new tab.

Everything else - the audio, the waterfall, the controls - belongs to the receiver.

The goal is narrow on purpose: the shortest possible path from *"what can I listen to?"* to
hearing a signal.

---

## Features

Everything below is implemented in the current code. Planned work is listed separately in
[docs/AFTER_THE_MVP.md](docs/AFTER_THE_MVP.md) and is **not** part of this list.

### For listeners

- **Six beginner-friendly listening choices**, grouped as *Amateur radio*, *Shortwave and
  time signals* and *Digital modes*. Each carries a plain-language explanation of what
  you will probably hear, why that mode is used, and one practical tip. See
  [src/core/presets.ts](src/core/presets.ts).
- **A Numbers & Mystery collection** - five broadcasts that do not sound like anything
  else on shortwave, in one place: The Buzzer (UVB-76) at 4625 kHz USB, V32 in Persian at
  7910 kHz USB, and the scheduled E11, V13 and M12. Each card says what the station is,
  what you will probably hear, when it next transmits, and offers a **Tune In** button
  that opens a receiver on exactly the frequency and mode the source published. Every
  station also has a details page that keeps *what is established*, *what the source
  reports* and *what is only theory* in separate lists, with links to the research. See
  [docs/NUMBERS_AND_MYSTERY.md](docs/NUMBERS_AND_MYSTERY.md).
- **Natural-language search** - a small deterministic parser, with no AI service and no
  network call. It understands band names (`20 metres`, `40m`), a frequency written in a
  recognised format (`14.2 MHz`, `14200 kHz`), a few named choices (`shortwave
  broadcasts`, `time signal`, `morse code`, `FT8`), a region (`40m from Europe`), a
  preference (`a quiet receiver`), and it asks you which mode you want when you give a
  frequency without one. **It never invents a frequency**: a request it cannot interpret
  is refused with an explanation and the choices are offered instead. See
  [src/core/parse.ts](src/core/parse.ts).
- **Accurate counts.** The page distinguishes the receivers *listed* in the directory, the
  receivers that *can serve* your frequency, and how many are *showing* right now.
- **Honest receiver status.** Every receiver says what is actually known about it -
  *Confirmed available*, *No free slots right now*, *Offline just now*, *Reported online*,
  *In the directory*, or *Status not confirmed*. A receiver that is merely listed is never
  presented as available.
- **Progressive results.** Ten receivers are shown at first, with a button that reveals
  the next ten for as long as there are more, so the page stays short while the choice
  stays open.
- **Orderings you can change.** *Best matches* (the default), *Most free slots*,
  *Strongest reported signal*, *Fewest listeners*.
- **A region filter.** The receiver list has a **Region** control beside **Sort by**. It
  only keeps receivers whose published location names a place in that region. Region
  matching is whole-word and longest-match, with operator aliases and subnational names,
  so "Romania" is not treated as the Middle East, "Indiana" is not treated as India, and
  "New South Wales" is not treated as Wales.
- **Dark mode.** The interface follows the operating system's light/dark preference; the
  colours are CSS custom properties, so dark mode restyles no components.
- **A clickable logo** that returns you to the start of the journey from anywhere.
- **A responsive, keyboard-friendly interface** whose page title and focus move with the
  route, so the change is announced to screen readers. It works on a phone as well as a
  desktop.

### For the application itself

- **A resilient directory client** with two live sources and a bundled fallback snapshot
  (see [Receiver-directory data flow](#receiver-directory-data-flow)).
- **A local cache** that is never overwritten by a failed or malformed download.
- **Correct KiwiSDR URL construction**, derived from the front-end's own parser rather
  than guessed, and verified against real receivers.
- **Distinct states** for loading, loaded, empty, stale, snapshot-in-use, and failure. A
  directory that cannot be reached is never shown as "no receivers found".

### Known limitations of the features above

- The natural-language parser is deliberately small. It understands the examples listed
  in `src/core/parse.ts` and refuses everything else.
- Free slots, signal levels, listener counts and uptime are **directory figures**, not a
  live measurement of the receiver. They are labelled as such in the interface.
- Selecting a receiver does not guarantee that a transmission is present on that
  frequency at that moment. That depends on propagation and on the station.
- There is no general broadcast schedule for ordinary broadcasters, no favourites, no
  history, no map, and no accounts. The Numbers & Mystery collection does carry a saved
  schedule, but only for its five stations - see
  [docs/NUMBERS_AND_MYSTERY.md](docs/NUMBERS_AND_MYSTERY.md).

---

## Screenshots

The pictures in this repository were produced by `npm run screenshots`, which builds the
application, serves it, and drives a real browser against the live public directory.

**The starting screen**

![The starting screen](docs/screenshots/desktop-choices.png)

**Receivers for a chosen frequency**

![The receiver list](docs/screenshots/desktop-receivers.png)

**On a phone**

![The receiver list on a phone](docs/screenshots/mobile-receivers.png)

**The Numbers & Mystery collection**

![The Numbers & Mystery collection](docs/screenshots/desktop-numbers.png)

**One station in full**

![The details of V32](docs/screenshots/desktop-station-v32.png)

**Dark mode, starting screen**

![The starting screen in dark mode](docs/screenshots/desktop-dark-choices.png)

**Dark mode, Numbers & Mystery**

![The Numbers & Mystery collection in dark mode](docs/screenshots/desktop-dark-numbers.png)

---

## Technology

| | |
| --- | --- |
| Build tool | [Vite](https://vite.dev) 8.3.5 |
| UI | [React](https://react.dev) 19.3.1, plain CSS (no CSS framework) |
| Language | TypeScript 5.9.3, `strict` |
| Unit tests | [Vitest](https://vitest.dev) 5.0.5 |
| Browser tests | A small Chrome DevTools Protocol harness (no Playwright/Puppeteer dependency) |
| Linting | ESLint 10.13.0 with `typescript-eslint` and `eslint-plugin-react-hooks` |
| Scripts | `tsx` 4.23.15 for the verification and maintenance scripts |

**Runtime dependencies: `react` and `react-dom`. Nothing else.**

### Why this stack

- **No backend.** Both the receiver directory and each receiver's status page send
  `access-control-allow-origin: *`, so the browser can read them directly. There is
  nothing for a server to do.
- **Static output.** `npm run build` produces a folder of static files that can be
  served by anything.
- **Small dependency surface.** No CSS framework, no state library, no component library,
  no router, no HTTP client, no date library, no browser-automation framework.

### What this application does not use

| | |
| --- | --- |
| Backend server | none |
| Database | none |
| Accounts or authentication | none |
| API keys or secrets | none |
| Paid services | none |
| AI services | none - the search parser is a deterministic rule set |
| Telemetry or tracking | none |

---

## Requirements and installation

- **Node.js 22.12 or newer.** Vite 8 requires `^20.19.0 || >=22.12.0`; Vitest 5
  requires `^22.12.0 || ^24.0.0 || >=26.0.0`. The project is developed on Node 22.23.
- A modern browser.
- A network connection to reach the public receiver directory (a bundled snapshot is used
  when the live list cannot be reached).

```bash
# 1. Get the code
git clone <this repository>
cd easykiwi

# 2. Install the dependencies
npm install

# 3. Start the development server
npm run dev
```

The terminal prints the address to open - by default <http://localhost:5173/>.

To build and serve the production version:

```bash
npm run build     # type check, then build into dist/
npm run preview   # serve dist/ on http://localhost:4173/
```

---

## Commands

| Command | What it does | Needs |
| --- | --- | --- |
| `npm run dev` | Development server with hot reload on <http://localhost:5173/> | - |
| `npm run build` | Type check, then build the production site into `dist/` | - |
| `npm run preview` | Serve the production build on <http://localhost:4173/> | a build |
| `npm run lint` | ESLint over the whole project | - |
| `npm run typecheck` | TypeScript, no emit | - |
| `npm test` | Unit tests (Vitest), one run | - |
| `npm run test:watch` | Unit tests in watch mode | - |
| `npm run test:browser` | Browser journey test: builds if needed, serves the build, drives a real Chrome | a Chrome/Chromium |
| `npm run verify:live` | Integration check against the real directory and real receivers | network, a Chrome |
| `npm run verify:numbers` | Walks the whole Numbers & Mystery journey against real receivers | network, a Chrome |
| `npm run verify:audio` | Integration check of the audio transport and the tuning | network, a Chrome |
| `npm run refresh:snapshot` | Re-download the receiver list and rewrite the bundled snapshot | network |
| `npm run refresh:numbers` | Re-download the transmission schedule for the collection | network |
| `npm run screenshots` | Rebuild the pictures in `docs/screenshots/` | network, a Chrome |

**Routine and offline-capable:** `lint`, `typecheck`, `test`, `test:watch`, `build`. The
unit tests use fixed fixtures and never touch the network.

**Need a browser:** `test:browser`, `verify:live`, `verify:numbers`, `verify:audio`,
`screenshots`. They look for a browser in `CHROME_PATH` first, then in the Playwright
cache (`~/.cache/ms-playwright/chromium-*/`), then in the usual system locations.

**Need the network:** `verify:live`, `verify:numbers`, `verify:audio`,
`refresh:snapshot`, `refresh:numbers`, and the application itself when it fetches the
live directory. `test:browser` does **not** need the network for the receiver list - it
injects a fixture - but it does need a browser.

---

## Architecture

```
Browser
  |
  |  src/App.tsx                 the shell: the choice screen, the collection, the listening screen
  |    src/components/           presentation only (ChoiceList, SearchForm, ReceiverList, Notice, Explain,
  |                              NumbersHub, NumbersDetail)
  |    src/hooks/                useReceivers (directory), useLiveStatus (receiver status),
  |                              useSchedule (saved schedule), useNow (clock)
  |
  |  src/core/                   pure logic, no React, fully unit-tested
  |    presets.ts                the listening choices: frequency, mode, zoom, wording
  |    numbers.ts                the Numbers & Mystery stations: facts, sources, fact vs theory
  |    schedule.ts               the saved schedule, the calendar parser, next transmission, local time
  |    route.ts                  the addresses of the collection's pages
  |    normalize.ts              directory record -> Receiver (unknown stays unknown)
  |    select.ts                 eligibility filters, ranking, orderings
  |    counts.ts                 the wording of the three counts
  |    kiwiUrl.ts                the KiwiSDR tuning URL, and a copy of the upstream parser
  |    status.ts                 reading a receiver's status page, and the availability levels
  |    directory.ts              the source chain: two live sources
  |    loadDirectory.ts          live list, then the freshest saved copy (browser or bundled)
  |    snapshot.ts               building and validating the bundled snapshot
  |    cache.ts                  the copy kept in localStorage
  |    parse.ts                  the natural-language parser
  |    regions.ts                whole-word region matching, aliases and subnational names
  |    format.ts                 frequency and time formatting
  |
  +--> https://cdn.aethersdr.com/kiwi.json          (live directory)
  +--> https://files.kiwisdr.com/public/kiwi.json   (secondary)
  +--> /receivers.snapshot.json                      (bundled fallback)
  +--> /numbers.schedule.json                        (saved transmission schedule)
  +--> http://<receiver>/status                      (optional status check)
```

| Directory | Role |
| --- | --- |
| `src/core/` | All the radio and receiver logic. Pure functions, no React, no network of its own except in `directory.ts`. |
| `src/components/` | Presentation. Receives data as props and calls back; holds no radio knowledge. |
| `src/hooks/` | The pieces of state that talk to the outside world: the directory, the live status, and the saved transmission schedule. |
| `tests/` | Unit tests, JSON fixtures, and the browser journey test. |
| `scripts/` | Maintenance and verification tools: `verify-live`, `verify-numbers`, `verify-audio`, `refresh-snapshot`, `refresh-numbers`, `screenshot`, and the small CDP helper they share. |
| `docs/` | The product brief, technical decisions, the acceptance record, the legacy audit, the review of later features, and the Numbers & Mystery feature note. |
| `public/` | Static files served as-is. Holds the bundled receiver snapshot and the saved transmission schedule. |

The data flow for one visit:

```
1. useReceivers()          read the copy in localStorage, if there is one
2. directory.ts            try the live sources in order
3. loadDirectory.ts        on success: cache it and show it
                            on failure: fall back to the browser copy, then the bundled snapshot
4. select.ts               filter to the receivers that can serve the frequency, then rank them
5. App.tsx                 show the first ten, and reveal more on request
6. useLiveStatus()         optionally ask the visible receivers for their status
7. kiwiUrl.ts              build the address that opens each receiver already tuned
```

---

## Receiver-directory data flow

EasyKiwi reads the public list of receivers from a chain of sources, so that a single
unreachable address cannot leave the visitor with nothing.

### The chain, in order

| Order | Source | Timeout | Notes |
| --- | --- | --- | --- |
| 1 | `https://cdn.aethersdr.com/kiwi.json` | 15 s | The document the KiwiSDR project publishes, served by the AetherSDR CDN with a 30 minute cache header |
| 2 | `https://files.kiwisdr.com/public/kiwi.json` | 5 s | The same document from the project's own site. The shorter timeout means an unreachable endpoint does not hold the page up |
| 3 | `public/receivers.snapshot.json` | - | A copy that ships with the application, served from the same origin as the page |

### When the network fails

1. If neither live source answers, the copy saved in **this browser** (`localStorage`,
   key `easykiwi.receivers.v1`) is used if it is newer than the bundled snapshot.
2. Otherwise the **bundled snapshot** is used.
3. If neither is available, the page explains what was tried and why each attempt
   failed, and offers a retry.

### The bundled snapshot

- It lives at [`public/receivers.snapshot.json`](public/receivers.snapshot.json) and holds
  a trimmed copy of the list - only the fields the application uses.
- It records **when it was generated** (`generatedAt`), the address it came from
  (`source`), and when that upstream document was generated (`sourceFetchedAt`).
- It is **only ever written from a download that was retrieved and validated**. A failed,
  empty or malformed download leaves the existing file exactly as it was; the refresh
  script exits with an error instead.
- Refresh it with `npm run refresh:snapshot`. The script downloads the live list,
  validates it, writes to a temporary file and renames it into place, so an interrupted
  run cannot leave a half-written snapshot.
- **When the snapshot is on screen the interface says so**: a banner explains that the live
  list could not be reached and shows the date the copy was made, and each receiver's
  wording says "the copy of the directory saved with this app" rather than "the public
  directory".
- If the snapshot file is missing or invalid, the application falls back to the error
  state described above - it never pretends to have a list.

### A directory listing is not proof of anything

Being in the list means a receiver was published there. It does **not** mean the
receiver is running, that it has a free slot, or that it is reachable from your network.
EasyKiwi never says otherwise: the counts and the status labels are worded so that a
listing is never presented as availability.

---

## Receiver selection and counts

### The three numbers on the page

| Number | Meaning |
| --- | --- |
| **listed** | The records in the dataset on screen - the live directory, the copy saved in your browser, or the bundled snapshot. It says nothing about whether those receivers are running. |
| **can serve** | The listed receivers whose advertised bands include the frequency **and** that the directory lists as running, with a connected antenna, a free slot and no operator flag. |
| **showing** | How many of those are on screen: ten to begin with, more as you reveal them. |

The counts are always consistent: *showing* ≤ *can serve* ≤ *listed*.

### Eligibility

A receiver is offered only when all of these hold:

- its published tuning range covers the requested frequency;
- its antenna is not reported as disconnected;
- its dial scale is not offset (a shifted scale would land on the wrong signal);
- the operator has not flagged it;
- the directory lists it with a free slot, and as active rather than offline.

Receivers whose metadata is missing are not silently dropped: a receiver with no
published tuning range is still offered, and says so ("tuning range not published").

### Ranking

The default order is **free slots**, then **signal strength**, then **how many people
are listening**, then **how long the receiver has been up**.

Three other orderings are offered, each falling back to the default order when two
receivers tie, so the list is always deterministic:

| Ordering | First means |
| --- | --- |
| Best matches | The default order above |
| Most free slots | The most directory-reported free slots |
| Strongest reported signal | The highest directory-reported signal-to-noise ratio |
| Fewest listeners | The fewest directory-reported listeners |

A receiver that does not publish a figure sorts **last** in the ordering that needs it.
An unknown value is not a measurement of zero, and it never wins a comparison it cannot
take part in.

### The figures on a receiver row

| Figure | What it is |
| --- | --- |
| `143 free slots listed` | `users_max - users` from the directory listing |
| `no other listeners listed` | The directory lists zero users on that receiver |
| `strong signal (43 dB)` | The signal-to-noise ratio the directory publishes |
| `up for 5 days` | The uptime the directory publishes |
| `tuning range not published` | The receiver does not publish its frequency range |

These are directory figures. The listing is regenerated about once an hour, and the
interface says so beneath the list. Only **Confirmed available** means EasyKiwi reached
the receiver itself during this visit.

---

## KiwiSDR tuning behaviour

The KiwiSDR front-end reads a `f` parameter with this grammar:

```
?f=<frequencyKHz>[<passband>][<mode>]z[<zoom>]
```

EasyKiwi builds, for example:

```
http://host:8073/?f=14200usbz10&sp
```

| Part | Meaning |
| --- | --- |
| `14200` | The dial frequency in kHz |
| `usb` | The mode: `am`, `sam`, `lsb`, `usb`, `cw`, `nbfm`, `iq` |
| `z10` | The absolute zoom level. The visible span is `bandwidth / 2^zoom`, so with the usual 30 MHz bandwidth that is about 29 kHz across the screen |
| `sp` | Open the RF spectrum view as well as the waterfall |
| `ext=ft8` | Open a KiwiSDR extension (only used by the FT8 choice) |

The grammar was read out of the front-end that every receiver serves, and
`src/core/kiwiUrl.ts` contains a faithful re-implementation of its parser so the tests
can prove that every address EasyKiwi builds is read back exactly as intended.

**Deliberate omissions.** EasyKiwi does not send `keys=yyy`: that replays the shortcut
which hides the receiver's toolbars, and one of those toolbars carries the frequency
display. It does not send undocumented parameters either.

**Zoom is kept at 11 or below** because a receiver ignores a zoom above its own limit,
and every preset is inside that limit.

**Compatibility limitations.** The FT8 choice asks for the `ft8` extension, which only
some receivers have installed. A receiver without it still opens and still tunes - the
decoder panel simply is not there. Receivers that cannot reach the requested frequency
are filtered out before they are offered.

Listening happens entirely on the receiver's own website. EasyKiwi opens it and gets out
of the way.

---

## Testing and verification

Five kinds of check, and they prove different things.

### 1. Unit tests - `npm test`

240 tests in 12 files, using fixed fixtures and never touching the network. They cover
directory normalisation, frequency compatibility, the eligibility filters, ranking and
the orderings, the count wording, URL construction against a copy of the upstream parser,
the status parser and the availability levels, the cache rules, the snapshot rules, the
natural-language parser, the Numbers & Mystery stations and schedule, and the addresses
of the collection's pages.

### 2. Browser journey test - `npm run test:browser`

Builds the application if needed, serves it, and drives a real Chrome over the DevTools
Protocol. 95 checks cover the whole journey (choose, review, open a tuned receiver), the
states that are easy to get wrong (a request we did not understand, a frequency with no
mode, the directory down, the directory down with a saved copy, no copy at all), the
paging of additional receivers, the orderings, the region control, search precedence,
page title and focus changes, a phone-sized and a tablet-sized screen,
accessibility, and a clean console.

The Numbers & Mystery collection has its own block of checks: the collection is on the
home page, all five station cards are there, the details open, the facts and the theories
are kept apart, and Tune In produces the right address for The Buzzer, V32, and the
scheduled E11, V13 and M12 transmissions. One of those checks uses a directory in which
nothing can reach the shortwave band, to prove that "no receiver to offer" is stated
plainly.

The receiver list and the schedule are injected as fixtures, so the test never depends
on what the upstream services are doing at the time.

### 3. Live integration - `npm run verify:live`

Reads the real directory, reads a real receiver's status page, opens a real receiver with
a URL built by the application's own code, and reads back the frequency, mode and zoom
the page actually settled on. It now does the same for all five Numbers & Mystery
stations. Each receiver navigation is timeout-bounded, and a slow receiver fails only its
own attempt: the script reports it and moves on to the next candidate.

### 4. The Numbers & Mystery journey - `npm run verify:numbers`

Walks the whole collection journey in a real browser against the **real** list of public
receivers: load the home page, find the collection, open it, see all five stations, open
V32's details, press Tune In, and then **open the address the application built and read
the frequency back off the receiver's own page**. Then back to the collection, and the
same for The Buzzer at 4625 kHz USB and for a scheduled transmission. Screenshots are
written to `docs/screenshots/`.

### 5. Audio transport - `npm run verify:audio`

Opens a real receiver in a real browser and reports the WebSocket handshake to the
receiver's audio stream, how many frames arrived, whether the page's audio pipeline
reports itself running, and whether its sample counter keeps growing.

### What these checks do **not** prove

**None of them prove that a person can hear a radio transmission.**

- A headless browser has no loudspeaker.
- A receiver's audio frames contain the receiver's own noise floor as much as a
  broadcast, so "frames arrived" is not "a signal is present".
- Headless Chrome handles browser autoplay rules differently from a normal browser, so
  whether the receiver's start overlay appears there tells you nothing about what a
  normal browser will do.

That last step is closed by a human listener, using the procedure in
[docs/MVP_ACCEPTANCE.md](docs/MVP_ACCEPTANCE.md).

---

## Limitations and troubleshooting

The full troubleshooting guide is in **[GUIDE.md](GUIDE.md)**. In brief:

| Symptom | Most likely cause |
| --- | --- |
| The page shows no receivers, and mentions the directory | Your network, a content blocker, or a privacy browser is stopping the list. The error names the addresses that were tried. |
| The page shows a "saved copy" warning | The live list could not be reached, so the bundled snapshot is on screen. Its date is shown. |
| A receiver opens but you hear nothing | Most often the receiver's own ▶ / "Click to start KiwiSDR" button, which a browser requires you to press once in a new tab. Then the tab's mute, the receiver's volume, the receiver being busy, and whether the signal is actually there. |
| A receiver opens at the wrong frequency or mode | An application fault. The address is in the browser's address bar; please report it. |
| You cannot hear a particular broadcast | Propagation. Try a different receiver, a different time, or the WWV time signal, which transmits continuously. |

Other limitations worth knowing:

- The bundled snapshot goes out of date. It is a fallback, not a live feed; refresh it
  with `npm run refresh:snapshot`.
- The saved transmission schedule for the Numbers & Mystery collection also goes out of
  date - it is refreshed by `npm run refresh:numbers`, not automatically, and it reaches
  21 days ahead. Beyond that the collection says no transmission is scheduled, rather
  than guessing.
- The directory is regenerated about hourly, so the figures it carries can be out of
  date by the time you press Listen.
- Some receivers are simply unreachable from some networks.
- The collection knows **when** a transmission starts, not how long it lasts, so it
  never says that a station is on the air right now.
- The interface is in English; the receivers broadcast in many languages.

---

## Credits

- **[KiwiSDR](https://kiwisdr.com/)** - the receiver software and the public receiver
  directory that this application is built around, by the KiwiSDR team and the many
  contributors to it. Please read the
  [KiwiSDR community notes](https://kiwisdr.com/) before using a receiver heavily: the
  machines are shared with the public and belong to volunteers.
- **[AetherSDR](https://github.com/jontio/AetherSDR)** - serves the copy of the public
  receiver directory that EasyKiwi reads first.
- The **receiver operators** whose published locations, antennas and status appear in the
  directory and in the bundled snapshot. Their names and callsigns are theirs.
- **NIST** - the published WWV time signal schedule, linked from the WWV choice.
- **[Priyom](https://priyom.org/)** - the station profiles and the public transmission
  calendar behind the Numbers & Mystery collection. Their work is the reference for
  everything in it, and the collection links back to it. Priyom is an independent
  project; EasyKiwi is not affiliated with it.
- The Wikipedia articles linked from each listening choice, for further reading.

EasyKiwi is an independent project. It is not affiliated with, endorsed by, or operated
by the KiwiSDR project.

**Licence:** this repository does not currently contain a licence file. Until one is
added, the code is not licensed for redistribution. Add a licence before publishing the
code publicly.

---

## The guide

**[GUIDE.md](GUIDE.md)** is the practical manual: how to use EasyKiwi as a listener, how
to understand frequencies, modes and the figures on a receiver row, how to troubleshoot
when something does not work, and how to run, test and maintain the project.
