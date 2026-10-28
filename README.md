# EasyKiwi

**Listen to shortwave without the complexity.**

EasyKiwi helps somebody who has never tuned a radio find something worth listening to.
You pick a listening choice - or describe what you want in your own words - and EasyKiwi
finds a public **KiwiSDR** receiver that can hear it, then opens that receiver **already
tuned** to the right frequency, mode and zoom.

EasyKiwi does **not** stream audio, does not draw a waterfall, and does not re-implement
the receiver. It does two things:

1. Chooses a suitable public receiver and tells you, honestly, what is known about it.
2. Opens the real KiwiSDR interface with the right URL.

The listening happens on the receiver's own website, on hardware run by volunteers around
the world.

![The starting screen](docs/screenshots/desktop-choices.png)

![The receivers, on a phone](docs/screenshots/mobile-receivers.png)

---

## Requirements

- **Node.js 20 or newer** (developed on 22.23).
- A modern browser.
- A network connection to the public receiver directory when you use the live list.

No environment variables, no API keys, no accounts, no database, no paid services.

## Install and run

```bash
npm install
npm run dev
```

Then open <http://localhost:5173>.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload on <http://localhost:5173> |
| `npm run build` | Type check, then build the production site into `dist/` |
| `npm run preview` | Serve the production build on <http://localhost:4173> |
| `npm test` | Unit tests (Vitest) |
| `npm run test:watch` | Unit tests in watch mode |
| `npm run test:browser` | The browser journey test (drives a real Chrome) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm run verify:live` | Live check against the real directory and real receivers |
| `npm run verify:audio` | Live check of the audio transport and the tuning (see the note below) |
| `npm run refresh:snapshot` | Refresh the copy of the receiver list that ships with the app |
| `npm run screenshots` | Write the pictures in `docs/screenshots/` |

### The browser test

`npm run test:browser` builds the site if needed, serves it, and drives a real headless
Chrome over the DevTools Protocol. It walks the whole journey - land, choose, see the
receivers, press Listen, check the address that was opened - and then the states that
are easy to get wrong: a request we did not understand, a frequency with no mode, a
directory that is down, and a directory that is down when a saved copy exists.

It needs a Chrome on the machine. It looks for `CHROME_PATH` first, then for a Chromium
installed by Playwright, then for a system Chrome.

### The live checks

`npm run verify:live` and `npm run verify:audio` are separate from the test suite on
purpose. They read the real public directory, read a real receiver's status page, open a
real receiver with a URL we generated, and read back the frequency, mode and zoom the
page actually settled on. `verify:audio` also reports the audio transport: the
WebSocket handshake, how many frames arrived, whether the page's audio pipeline is
running and whether its sample counter keeps growing.

They need a network connection and take a while, because receivers are slow.

**These are transport and tuning measurements, not proof of reception.** A headless
browser has no loudspeaker, and the samples a receiver sends include its own noise
floor, so "the transport works" is not "a broadcast is audible". That last step is
confirmed by a listener, using the procedure in
[docs/MVP_ACCEPTANCE.md](docs/MVP_ACCEPTANCE.md).

### The saved copy of the receiver list

The application reads the receiver list from more than one place, because one place is
not enough:

1. `https://cdn.aethersdr.com/kiwi.json` - the list the KiwiSDR project publishes.
2. `https://files.kiwisdr.com/public/kiwi.json` - the same list from the project's own
   site, tried if the first one does not answer.
3. `public/receivers.snapshot.json` - a copy that ships with the application, used when
   neither live source can be reached (a content blocker, a privacy browser, a filtered
   network).

The shipped copy is only ever written from a download that was validated, and it is
always shown with the date it was made, never as live data. Refresh it with:

```bash
npm run refresh:snapshot
```

## The data we use

| What | Where it comes from | How it is used |
| --- | --- | --- |
| The list of public receivers | `https://cdn.aethersdr.com/kiwi.json`, then `https://files.kiwisdr.com/public/kiwi.json`, then the copy in `public/receivers.snapshot.json` | Which receivers exist, what frequency range each covers, how many slots it has, and so on |
| A receiver's own state | `http://<receiver>/status`, the plain-text status page every KiwiSDR serves | Only for receivers whose operator published an external-API allowance (`ext_api` greater than zero), and only for the few on screen |

We never probe a receiver that has not published an allowance, never poll in a loop,
and never contact a host that is not in the public directory. Opening a receiver in a
browser tab is always fine - that is the interface the operator published it for.

More detail, including the exact fields we trust, is in
[docs/TECHNICAL_DECISIONS.md](docs/TECHNICAL_DECISIONS.md).

## How the tuning works

The KiwiSDR front-end reads a `f` parameter:

```
?f=<frequencyKHz>[<passband>][<mode>]z[<zoom>]
```

so EasyKiwi builds, for example:

```
http://host:8073/?f=14200usbz10&sp
```

- `14200` - the dial frequency in kHz;
- `usb` - the mode;
- `z10` - the zoom level. The visible span is `bandwidth / 2^zoom`, so with the usual
  30 MHz bandwidth that is about 29 kHz across the screen;
- `sp` - open the RF spectrum view, which is the clearest picture for a beginner.

The grammar was read out of the front-end that every receiver serves, not guessed, and
`npm run verify:live` proves it against real receivers.

## How the receivers are chosen

A receiver is offered when it can actually serve the request:

- its published tuning range covers the frequency;
- its antenna is not reported as disconnected;
- its dial scale is not offset (a shifted scale would land on the wrong signal);
- the operator has not flagged it;
- it had a free slot according to the last directory update.

The order is four plain rules - free slots, then signal strength, then how many people
are already listening, then how long it has been up - and the interface only shows
reasons the data actually supports.

**Every eligible receiver is ranked; the list is then shown a group at a time.** Ten
appear at first, and a button reveals the next ten for as long as there are more. The
first group is always the top of the ranking - the list is never cut down before it is
sorted - and the receivers you reveal keep the order they were ranked in.

You can also change the order yourself:

| Ordering | What it puts first |
| --- | --- |
| Best matches | The default: free slots, then signal strength, then listeners, then uptime |
| Most free slots | The receivers with the most directory-reported free slots |
| Strongest reported signal | The receivers with the highest directory-reported signal-to-noise ratio |
| Fewest listeners | The receivers the directory reports as having nobody else on them |

A receiver that does not publish one of those figures sorts **last** in that ordering.
An unknown figure is not a measurement of zero, and it never wins a comparison it
cannot take part in.

**Three different numbers are on screen, and they mean different things:**

| Number | What it is |
| --- | --- |
| listed | the records in the list on screen - the live directory, the copy saved in your browser, or the copy that ships with the app. It says nothing about whether those receivers are running |
| can serve | the listed receivers whose advertised bands include the frequency and that the directory lists as running, with a connected antenna, a free slot and no operator flag |
| showing | how many of those are on screen at that moment - ten to begin with, and more as you reveal them |

The free slots, signal levels and uptime on each row are figures from the directory
listing, which is regenerated about once an hour - they are not a live check, and the
interface says so.

Availability is reported at the level we can really back up: *confirmed available*
(we reached it and it has room), *reported online* (the directory says so), or *not
confirmed* (we were not allowed to check, or the check failed).

## The listening choices

Six choices, each one something that is always there:

| Choice | Frequency | Mode | Why |
| --- | --- | --- | --- |
| 20 m amateur band | 14.200 MHz | USB | The best all-round band: clear voices, day and night |
| 40 m amateur band | 7.200 MHz | LSB | Often busy, especially in the evening, with deep slow voices |
| WWV time signal | 10.000 MHz | AM | A time signal that runs continuously, all year |
| Shortwave broadcasts | 6.000 MHz | AM | The band itself - we do not name a broadcaster, because they move with the season |
| Morse code on 20 m | 14.020 MHz | CW | The oldest digital mode still in daily use |
| FT8 on 20 m | 14.074 MHz | USB | Very short digital bursts, on receivers that have the extension |

## Adding or changing a listening choice

Listening choices live in [`src/core/presets.ts`](src/core/presets.ts). Add an entry to
the `PRESETS` array:

```ts
{
  id: "10m",
  title: "10 m amateur band",
  summary: "The summer band - incredible long-distance skipping, but only in daylight.",
  category: "amateur",
  frequencyKHz: 28400,
  mode: "usb",
  zoom: 10,
  bandLabel: "28.000 - 29.700 MHz",
  bandMinKHz: 28000,
  bandMaxKHz: 29700,
  whatYouHear: "Either almost silent or wildly busy with distant stations.",
  whyThisMode: "10 m is the highest amateur band, so it only works when the sun is up.",
  goodToKnow: "Try it around midday in summer, and come back to 20 m after dark.",
  learnMore: { label: "10 m band (Wikipedia)", href: "https://en.wikipedia.org/wiki/10-meter_band" },
}
```

Rules to keep:

- the frequency must be one you can defend - an amateur band from the band plan, or a
  published service. Do not invent a broadcaster's frequency;
- the mode must match the convention: LSB below 10 MHz, USB above it, AM for broadcast
  and time signals, CW for morse;
- the zoom must be 11 or below, because a receiver ignores a zoom above its own limit;
- keep the wording in ordinary words, and say what the listener will probably hear;
- if you add an `extension`, remember that only some receivers have it.

Then run `npm test` - the tests check that every preset produces an address the
front-end reads back correctly.

To add a new *kind* of choice (a new category, say), add it to `PresetCategory` and to
`CATEGORY_INFO` in the same file.

## Project layout

```
src/
  core/            the radio and receiver logic, all of it pure and testable
    types.ts       the shapes we use
    normalize.ts   directory record -> Receiver
    presets.ts     the listening choices
    select.ts      which receivers to offer, and in what order
    kiwiUrl.ts     building the address, and the upstream parser we test against
    status.ts      reading a receiver's own status, and the availability levels
    cache.ts       the saved copy of the directory
    directory.ts   downloading the directory
    parse.ts       the deterministic natural-language parser
    regions.ts     simple, literal region matching
  components/      the interface
  hooks/           loading the directory, and reading live status
tests/             unit tests, fixtures, and the browser journey test
scripts/           the live check, screenshots, and a small CDP helper
docs/              the product brief, technical decisions, legacy audit, screenshots
```

## Known limitations

- **The directory is a snapshot.** It is regenerated roughly hourly, so the number of
  free slots shown can be out of date by the time you press Listen. That is why the
  interface says "Reported online" rather than "available" when we have not checked a
  receiver ourselves.
- **Some receivers publish no policy for status checks.** Those are shown as
  "Reported online" or "Status not confirmed" and are never probed.
- **A few receivers are unreachable from some networks.** The list may contain a
  receiver that will not open for you. Nothing we can do about that from here.
- **The natural-language parser is small on purpose.** It understands band names, a
  frequency in a recognised format, a handful of named choices, a region word and a
  request for a quiet receiver. Anything else is refused rather than guessed, and the
  visitor is offered the choices instead.
- **There is no schedule.** We do not tell you which broadcaster is on the air, because
  that needs a seasonal data set that has to be kept true.
- **The choice does not survive a reload.** There is no link to share and no history.
  Both are deliberately later.
- **Only English.** The interface is in English; the receivers themselves are in
  whatever languages they broadcast in.
- **The audio itself is not verified by the automated checks.** They show that the
  receiver's audio transport connects and that the tuning is right. Whether a person
  hears a broadcast is confirmed by listening - see
  [docs/MVP_ACCEPTANCE.md](docs/MVP_ACCEPTANCE.md).
- **The shipped copy of the receiver list goes out of date.** It is a fallback, not a
  live feed; it is refreshed with `npm run refresh:snapshot`.

## Documentation

- [docs/MVP_ACCEPTANCE.md](docs/MVP_ACCEPTANCE.md) - what has been verified about the
  listening journey, what has not, and the five-minute manual test you can run to
  check the rest.
- [docs/PRODUCT_BRIEF.md](docs/PRODUCT_BRIEF.md) - the problem, the audience, the
  journey, the scope and the rules the product must not break.
- [docs/TECHNICAL_DECISIONS.md](docs/TECHNICAL_DECISIONS.md) - the stack and why, the
  fields we trust, the URL grammar, the rules for talking to receivers.
- [docs/LEGACY_AUDIT.md](docs/LEGACY_AUDIT.md) - what the previous project was, what it
  did well, and what this rebuild changed.

## Credits

EasyKiwi is built on the work of the [KiwiSDR](https://kiwisdr.com) project and the
volunteers who run the receivers. Please treat their machines kindly: they are shared
with the public, and a KiwiSDR receiver should never be hammered.
