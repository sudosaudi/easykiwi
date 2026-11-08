# EasyKiwi - the practical guide

How to use EasyKiwi, how to understand what it shows you, what to do when something does
not work, and how to look after the project.

- **[Part 1](#part-1-using-easykiwi)** - for listeners. No technical knowledge needed.
- **[Part 2](#part-2-running-and-maintaining-easykiwi)** - for whoever maintains it.

The [README](README.md) is the entry point: it describes what the project is, what it
does, and how to install it. This guide is the manual you keep open afterwards.

---

# Part 1: Using EasyKiwi

## 1.1 The whole journey, step by step

### 1. Open EasyKiwi

You land on one question: **"What would you like to listen to?"** Underneath it are six
listening choices, and a box where you can describe what you want in your own words.
EasyKiwi also follows your operating system's light/dark preference.

### 2. Choose a listening preset, or describe what you want

**Choosing a preset** is the simplest route. Each one says what you will probably hear.

| Choice | Frequency | Mode | What it is |
| --- | --- | --- | --- |
| 20 m amateur band | 14.200 MHz | USB | People talking, often in many languages |
| 40 m amateur band | 7.200 MHz | LSB | Often busy in the evening; deep, slow voices |
| WWV time signal (10 MHz) | 10.000 MHz | AM | A US government time signal; a tone and a spoken announcement every minute, all year |
| Shortwave broadcasts (AM) | 6.000 MHz | AM | News, music and talk from stations around the world |
| Morse code on 20 m | 14.020 MHz | CW | Slow tapping - call signs and locations |
| FT8 on 20 m | 14.074 MHz | USB | Very short digital bursts; some receivers decode them into text |

**Describing what you want** works for simple requests:

| What you type | What happens |
| --- | --- |
| `20 metres`, `40m` | The matching amateur band |
| `shortwave broadcasts` | The AM shortwave band |
| `14.2 MHz`, `14200 kHz` | That exact frequency (you are asked which mode) |
| `time signal`, `morse code`, `FT8` | The matching choice |
| `40m from Europe` | The 40 m band, with receivers in Europe preferred |
| `a quiet receiver` | A band you can listen to on a receiver nobody else is using |

If the request cannot be understood, EasyKiwi says so and offers the choices. **It never
invents a frequency for you.**

### 3. Read the frequency and mode information

Under the choice you will see the frequency (for example `14.200 MHz`), the mode (`USB`),
and the band it belongs to. Open **"What you will hear"** for the longer explanation:
what the signal usually is, why that mode is used, and one practical tip.

### 4. Review the matching receivers

EasyKiwi shows the receivers from the public directory whose advertised bands cover your
frequency. Each row gives you:

- the receiver's name and the place its operator publishes;
- **what is known about it right now** - see [1.4](#14-what-the-status-labels-mean);
- the figures the directory publishes for it - see [1.3](#13-the-figures-on-a-receiver-row);
- a **Listen** button.

### 5. Reveal more receivers if you want to

Ten are shown at first. Under the list there is a button - **"Show 10 more receivers"** -
and the count beside it tells you where you are: *"Showing 10 of 789 suitable
receivers."* Keep pressing it until the list holds everyone who could serve your
frequency; the button disappears when there is nothing left to show.

You can also change the order with the **Sort by** control next to the heading - see
[1.5](#15-changing-the-order). The **Region** control beside it narrows the list to
receivers whose published location names a place in that region. It matches whole words
and the longest place name, so it does not mistake Romania for the Middle East, Indiana
for India, or New South Wales for Wales. If a region has no receivers for the chosen
frequency, EasyKiwi says so plainly instead of quietly widening the search.

### 6. Choose a receiver and press Listen

**Listen** opens that receiver's own website in a new tab, already tuned. EasyKiwi's
page stays open behind it, so you can come back and try another receiver.

### 7. Check that the receiver opened correctly

On the receiver's own page, look at the frequency and mode it shows. They should match
what EasyKiwi showed: for example `14.200` and `USB`.

If they do not match, that is a fault in EasyKiwi. The address is in your browser's
address bar - please report it.

### 8. Start the sound if the receiver asks you to

Some receivers show a large ▶ button, or the words **"Click to start KiwiSDR"**, across
the page. **Click it once.** Browsers only allow a page to make sound after you have
interacted with it, and a page opened in a new tab has not been interacted with yet.

You can also use the receiver's own volume control, in its top bar.

### 9. Listen

You are listening through somebody else's receiver and antenna, on their equipment, at
their site. That is what the whole project is built on: hundreds of volunteers let
anybody listen through their machines.

**Receiving a particular transmission is never guaranteed.** It depends on the
transmitter's power, the ionosphere at that moment, and the receiver's own location. A
silent band is usually propagation, not a broken application.

### 10. Come back for something else

Switch back to the EasyKiwi tab, press **"Choose something else"**, or click the **🥝
EasyKiwi** logo at the top to go back to the start.

---

## 1.2 The Numbers & Mystery collection

On the start screen, under the search box, there is a panel called **Numbers &
Mystery**. It is a collection of five shortwave broadcasts that do not sound like
anything else, all in one place.

| Station | What it is | Where to listen |
| --- | --- | --- |
| **The Buzzer (UVB-76)** | A military marker signal. A low hum, on air almost without a break since 1976, with an occasional spoken message in Russian | 4625 kHz, USB - always the same |
| **V32** | A numbers station. A man reads groups of five digits in Persian | 7910 kHz, USB - always the same |
| **E11 (Oblique)** | A numbers station. A woman reads five-digit groups in English | The published schedule - the frequency changes with the season |
| **V13 (New Star)** | A numbers station. A woman reads four-digit groups in Mandarin, and moves between frequencies through the day | The published schedule |
| **M12** | A numbers station that sends in Morse code instead of speech | The published schedule |

### Using it

1. Press **Open Numbers & Mystery**, or follow the **Numbers & Mystery** link in the
   header.
2. Read the cards. Each one says what the station is, what you will probably hear, and
   when it next transmits.
3. Press **Tune In**. EasyKiwi finds a receiver that can reach that frequency and opens
   it already tuned, exactly as it does for every other choice.
4. Press **Details** on a card to read more: the facts that are established, what the
   research source reports, what is only theory, and links to read further.

The header link and the browser's back button both work, and a card's page has its own
address (`#station/v32`), so you can come back to it later or send someone to it.

### The two kinds of station

**The Buzzer and V32 always use the same frequency.** Their **Tune In** button goes
straight there, whenever you like. The Buzzer transmits continuously, so there is
nothing to wait for.

**E11, V13 and M12 have no permanent frequency at all.** Their frequency changes with
the schedule, so each card lists the transmissions that are coming up, and **Tune In**
uses the frequency and mode of the one you have selected. If nothing is scheduled, the
button is greyed out and the card says so.

### Times are in your own time zone

The schedule is published in UTC. EasyKiwi shows the time in **your** local time, with
the UTC time underneath it and the name of your time zone, so there is never any doubt
about which is which.

### What it will not tell you

- **It never says a station is on the air right now.** The schedule gives a start time,
  not a duration, so "transmitting now" would be a guess.
- **It never invents a frequency.** A station without a permanent frequency does not get
  a made-up default.
- **It does not confuse a station's status with its schedule.** A station whose profile
  says *Active* means the profile is current - not that anything is on the air.
- **It does not claim to know the operator.** Each station's page keeps *what is
  established*, *what the source reports* and *what is only theory* in three separate
  lists, and says plainly that nobody has proved the theories.

The research behind all of it is [Priyom](https://priyom.org/), and every card links
to it.

### If the schedule is out of date

The schedule is saved with the application and refreshed by a script, not fetched live -
the source only allows its own website to read it. If the times on the cards look old,
the saved copy needs refreshing. See
[2.4](#24-refreshing-the-saved-transmission-schedule).

---

## 1.3 The figures on a receiver row

| You see | What it actually means |
| --- | --- |
| `143 free slots listed` | The directory said this receiver allows 143 more people. It is a snapshot of about an hour ago, not a live count. |
| `no other listeners listed` | The directory said nobody else was connected. |
| `strong signal (43 dB)` | The signal-to-noise ratio the directory published. Higher is better; "fair" and "weak" are also shown. |
| `up for 5 days` | How long the receiver had been running according to the directory. |
| `tuning range not published` | This receiver does not publish which frequencies it covers, so EasyKiwi cannot be certain it covers yours. |

None of these are measurements EasyKiwi made. They come from the public directory, which
is regenerated roughly once an hour.

---

## 1.4 What the status labels mean

| Label | Meaning |
| --- | --- |
| **Confirmed available** | EasyKiwi reached this receiver during this visit and it had a free slot. |
| **No free slots right now** | EasyKiwi reached it and every slot was taken. |
| **Offline just now** | EasyKiwi reached it and it said it was offline. |
| **Reported online** | The directory says it is active. EasyKiwi did not check it itself, because the operator does not allow status checks. |
| **In the directory** | It is listed, and the directory says nothing more about it. |
| **Status not confirmed** | EasyKiwi was not allowed to check, or the check failed. It cannot promise the receiver is free. |

EasyKiwi only reads a receiver's status page when the operator has published an
external-API allowance, and only for the receivers on screen. It never polls in a loop.

---

## 1.5 Changing the order

The **Sort by** control offers four orderings:

| Ordering | Puts first |
| --- | --- |
| **Best matches** | The default: free slots, then signal strength, then listeners, then uptime |
| **Most free slots** | The receivers with the most free slots |
| **Strongest reported signal** | The highest reported signal-to-noise ratio |
| **Fewest listeners** | The receivers with the fewest reported listeners |

A receiver that does not publish one of those figures sorts last in the ordering that
needs it - an unknown value is never treated as a measurement of zero.

**A higher-ranked receiver is not a guarantee of better reception.** The figures come
from an hourly directory listing, and they describe the receiver's site, not what you
will hear right now. If a receiver sounds poor, try the next one.

---

## 1.6 Frequencies and modes, in plain words

### kHz and MHz

Radio frequencies are written in kilohertz (kHz) or megahertz (MHz). One megahertz is a
thousand kilohertz. The shortwave bands sit between about 3 MHz and 30 MHz. EasyKiwi
shows frequencies in MHz with three decimals, so `14.200 MHz` is 14,200 kHz.

### Amateur bands

Amateur radio operators - "hams" - are licensed to use particular bands. The band name
is the length of the wavelength in metres: the **20 m band** runs from 14.000 to 14.350
MHz, the **40 m band** from 7.000 to 7.300 MHz. The amateur bands are where you will
hear ordinary people talking to each other.

### AM

**Amplitude modulation.** The old-fashioned broadcast method: whole programmes, with the
deep slightly muffled sound you may remember from a radio set. Shortwave broadcasters use
it so that ordinary, cheap radios can receive them. Stations sit about 9 kHz apart.

### USB and LSB

Two ways of sending *voice* when there is no room for a whole broadcast channel: one
side of the carrier is kept and the other discarded. Which side is used is a convention:
**LSB below 10 MHz, USB above it**. That is why the 40 m band uses LSB and the 20 m band
uses USB. It is not a quality difference.

### CW

**Continuous wave**, better known as morse code: letters and numbers sent as a pattern of
short and long tones. It is the oldest digital mode still in daily use. It survives
interference remarkably well because it uses such a narrow channel.

### FT8

A digital mode that fits a whole message into a couple of seconds, sent every 15
seconds. On the waterfall you see thin vertical lines; each is a station sending its call
sign and grid square. Only receivers with the FT8 extension installed can decode them
into text - on other receivers the audio still works, there is just no decoder panel.

### Frequency coverage

Each receiver publishes the range it can tune (for example 0-30 MHz, or 10-32 MHz). A
receiver whose range does not include your frequency is not offered at all.

### Receiver location

The place the operator publishes. It tells you roughly where the signal is coming from -
nearby receivers get stronger signals from local stations, distant ones are better for
long-distance reception.

### Free slots, signal-to-noise ratio, listeners, uptime

See [1.3](#13-the-figures-on-a-receiver-row). All four come from the public directory's
hourly listing.

---

## 1.7 Troubleshooting your listening

### The application shows a saved-copy warning

You will see something like *"This is a saved copy of the receiver list"*, together with
the date it was made.

**What it means:** EasyKiwi could not reach the live directory, so it is using the copy
that ships with the application (or a copy it saved in your browser earlier). The
receivers, and the free slots they had, are as they were on that date.

**What it does not mean:** that those receivers are running now, or that they have free
slots now. A saved copy is a photograph, not a live feed.

**What to check:**

- Are you behind a content blocker, a privacy browser, or a corporate network? These
  commonly stop the list from loading. Allowing `cdn.aethersdr.com` usually fixes it.
- Try a different network, for example a phone hotspot.
- If the page offers **Try again**, press it.

### No receivers match

There are two different situations, and EasyKiwi tells them apart:

- **"No receiver to offer right now"** - the list loaded, but nothing in it can serve
  your frequency. Check the preset you chose; a different band will usually have
  receivers. If you asked for a specific region, try without it - EasyKiwi says so when
  that is what happened.
- **A message about the receiver directory** - the list could not be loaded at all. See
  the section above.

EasyKiwi does not relax its eligibility rules to fill the list. A receiver that cannot
reach your frequency, is full, or has a disconnected antenna is not something it will
offer you.

### The receiver opens at the wrong frequency or mode

Check two things:

1. **What EasyKiwi showed you** - the frequency and mode chips under the heading.
2. **What the receiver's page shows** - its own frequency display, top left.

If they differ, the application built the wrong address. That is a fault worth
reporting: the address in your browser's address bar is the evidence. The URL is built in
[`src/core/kiwiUrl.ts`](src/core/kiwiUrl.ts) and covered by
[`tests/kiwiUrl.test.ts`](tests/kiwiUrl.test.ts).

Two behaviours that are **not** faults:

- A receiver that shows a slightly different frequency because it applies a small
  calibration offset to its own dial. EasyKiwi filters out receivers with a published
  offset for exactly this reason.
- A receiver that opens but takes a moment to draw its spectrum. The tuning is applied
  when the page loads.

### The receiver opens but there is no sound

Work down this list, in this order:

1. **Confirm the frequency and mode** on the receiver's page. If they are wrong, that is
   the previous section.
2. **Look for a ▶ button or "Click to start KiwiSDR".** A browser will not let a page make
   sound until you interact with it, and a page opened in a new tab has had no
   interaction. This is the most common cause by far.
3. **Click the receiver's own playback control.** Some receivers have a play button in
   the top bar as well.
4. **Check the browser tab is not muted.** A tab with a crossed-out speaker icon makes no
   sound no matter what the page does.
5. **Check the receiver's audio controls** - the volume slider and mute button in the
   receiver's own top bar.
6. **Try another receiver.** Some are busy, restarting, or unreachable from your
   network. Press **Show 10 more receivers** and pick a different one.
7. **Consider whether the signal is actually there.** An empty frequency sounds exactly
   like silence. The WWV time signal transmits continuously, all year, so it is the
   best test of "is my sound working?".
8. **Consider browser or network restrictions.** A strict privacy browser may block the
   receiver's own scripts, and a network may block the receiver's address.

You should not try to work around a browser's autoplay protection. Clicking the button
the page shows you is the intended way in.

### The site cannot load the directory

EasyKiwi tries two addresses in order:

1. `https://cdn.aethersdr.com/kiwi.json` - 15 seconds.
2. `https://files.kiwisdr.com/public/kiwi.json` - 5 seconds.

If neither answers, it falls back to the copy in your browser, and then to the copy that
ships with the application. The error message lists what was tried and why each attempt
failed.

**Common causes** (none of them proven for your case until you check):

- a content blocker or privacy browser;
- a network that filters or proxies requests;
- the directory service itself being unavailable.

**Recovery steps:**

- allow `cdn.aethersdr.com` and `files.kiwisdr.com` in your blocker or privacy
  settings;
- try another network;
- press **Try again**;
- open a receiver directly from [kiwisdr.com](https://kiwisdr.com/) and use EasyKiwi
  later.

---

# Part 2: Running and maintaining EasyKiwi

## 2.1 Running it locally

```bash
git clone <this repository>
cd easykiwi
npm install
npm run dev
```

The development server prints two addresses:

```
  Local:   http://localhost:5173/
  Network: http://192.168.x.x:5173/
```

- **Local** means the computer you are sitting at. It only works there.
- **Network** means the address of this computer on the current network. It changes when
  you join a different network, and it is often hidden behind a firewall.

The Network address is only printed when the server is started with the host flag:

```bash
npm run dev -- --host 0.0.0.0
```

To listen on a phone: start the server that way, and open the Network address on the
phone. The phone and the computer must be on the same network, and the computer's
firewall must allow the connection - otherwise the phone will show a connection error.

**The development server is not a deployment.** It serves the source with hot reload and
is meant for development. For something closer to production, use:

```bash
npm run build
npm run preview
```

which serves the built site from `dist/`.

---

## 2.2 Maintaining the application

### Adding or editing a listening preset

Presets live in one file: [`src/core/presets.ts`](src/core/presets.ts). Add an entry to
the `PRESETS` array:

```ts
{
  id: "10m",
  title: "10 m amateur band",
  summary: "The summer band - often open to long distances, but only in daylight.",
  category: "amateur",
  frequencyKHz: 28400,
  mode: "usb",
  zoom: 10,
  bandLabel: "28.000 - 29.700 MHz",
  bandMinKHz: 28000,
  bandMaxKHz: 29700,
  whatYouHear: "Either almost silent or busy with distant stations.",
  whyThisMode: "10 m is the highest amateur band, so it uses the upper sideband.",
  goodToKnow: "Try it around midday in summer, and come back to 20 m after dark.",
  learnMore: { label: "10 m band (Wikipedia)", href: "https://en.wikipedia.org/wiki/10-meter_band" },
}
```

Rules that keep the presets honest:

- the frequency must be one you can defend - an amateur band from the band plan, or a
  published service. **Do not name a broadcaster** unless you can keep the claim true;
  broadcasters move with the seasons;
- the mode must follow the convention: LSB below 10 MHz, USB above it, AM for broadcasts
  and time signals, CW for morse;
- the zoom must be 11 or below, because a receiver ignores a zoom above its own limit;
- keep the wording in ordinary words, and say what the listener will probably hear;
- if you add an `extension`, remember that only some receivers have it.

To add a new *category*, add it to `PresetCategory` and to `CATEGORY_INFO` in the same
file. The categories and their order are set in `presetsByCategory()`.

The tests in [`tests/presets.test.ts`](tests/presets.test.ts) check that every preset is
usable and produces an address the receiver's front-end reads back correctly.

### Changing which receivers are offered

| Question | Where |
| --- | --- |
| Which receivers are eligible? | `exclusionReason()` in [`src/core/select.ts`](src/core/select.ts) |
| How is the range checked? | `coverageOf()` in the same file |
| What order are they in? | `compareRanked()` and the `COMPARATORS` table in the same file |
| Which orderings are offered? | `SORT_OPTIONS` in the same file |
| How many are shown at once? | `PAGE_SIZE` in [`src/App.tsx`](src/App.tsx) |

Two rules when you change this area:

- **Do not turn an unknown value into a good one.** A receiver that does not publish a
  figure sorts last in the ordering that needs it.
- **Do not lower an eligibility rule just to show more receivers.** A receiver that
  cannot reach the frequency, or has no free slot, will not give the listener a working
  session.

### Understanding the counts

The wording of the three numbers lives in
[`src/core/counts.ts`](src/core/counts.ts):

| Function | Produces |
| --- | --- |
| `describeDatasetCount()` | the header line: how many receivers the list on screen holds |
| `describeEligibleCount()` | how many of them could serve the frequency |
| `describeShowingCount()` | how many are on screen out of how many there are |

The numbers themselves come from `countUsableReceivers()` and `selectReceivers()` in
[`src/core/select.ts`](src/core/select.ts). If you change either, update the counts and
the tests in [`tests/counts.test.ts`](tests/counts.test.ts).

### Changing user-facing text

| Text | Where |
| --- | --- |
| The introduction on the start screen | `src/components/ChoiceList.tsx` |
| The explanation of a choice | `src/core/presets.ts` (`whatYouHear`, `whyThisMode`, `goodToKnow`) |
| The counts | `src/core/counts.ts` |
| The status labels | `src/core/status.ts` (`availabilityOf()`) |
| The figures on a receiver row | `src/core/select.ts` (`reasonsFor()`) |
| The explanation of the browser's start button | `src/App.tsx` (the `.listen-note` paragraph) |

**Keep the tone honest.** Say "the directory lists 143 free slots", not "there are 143
free slots". Say "you will probably hear", not "you will hear".

### Refreshing the bundled snapshot

See [2.3](#23-refreshing-the-saved-snapshot). The transmission schedule for the collection
has its own section - [2.4](#24-refreshing-the-saved-transmission-schedule).

### Running the checks after a change

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:browser
```

The unit tests are fast and offline. The browser test needs a Chrome; it builds the site
if needed and takes about a minute.

### Running the live checks

```bash
npm run verify:live    # the real directory, a real status page, a real receiver
npm run verify:audio   # the audio transport and the tuning
```

Both need a network connection and a Chrome, and both take a while because receivers are
slow. Run them when the change touches the directory handling, the URL construction, or
anything that talks to a receiver.

### Updating the documentation

| Document | Update it when |
| --- | --- |
| `README.md` | The features, commands, stack, or architecture change |
| `GUIDE.md` (this file) | The user-facing behaviour or the maintenance tasks change |
| `docs/PRODUCT_BRIEF.md` | The scope or the rules of the product change |
| `docs/TECHNICAL_DECISIONS.md` | A technical decision is made or reversed |
| `docs/MVP_ACCEPTANCE.md` | The verification status changes |
| `docs/AFTER_THE_MVP.md` | The review of later features is revisited |
| `docs/NUMBERS_AND_MYSTERY.md` | The collection's stations, schedule or wording change |

---

## 2.3 Refreshing the saved snapshot

```bash
npm run refresh:snapshot
```

What it does:

1. Downloads the live directory, trying the live sources in order
   (`src/core/directory.ts`).
2. Normalises it and builds a trimmed snapshot with `buildSnapshot()` in
   [`src/core/snapshot.ts`](src/core/snapshot.ts).
3. Writes `public/receivers.snapshot.json` through a temporary file and a rename, so an
   interrupted run cannot leave a half-written file.

The safeguards, all of them in `buildSnapshot()`:

- a download that is not a JSON object, or has no receivers at all, is refused;
- records that cannot be used as receivers are dropped;
- if the result would contain **no usable receivers**, the function returns `null` and
  **nothing is written**;
- if the download fails outright, the script prints the error and exits non-zero
  **without touching the existing file**.

The file records when it was made:

```json
{
  "schema": 1,
  "generatedAt": "2026-10-28T06:00:00.000Z",
  "source": "https://files.kiwisdr.com/public/",
  "sourceFetchedAt": "2026-10-28T05:00:28.000Z",
  "receiverCount": 868,
  "receivers": [ ... ]
}
```

After a refresh:

```bash
npm test              # the snapshot rules are covered by tests/directory.test.ts
npm run build         # the snapshot is copied into dist/
git diff --stat       # see how much changed
```

Look at the `generatedAt` date and the size. A snapshot that suddenly shrank to a handful
of receivers, or whose date did not move, means the refresh did not do what you expected.

**Never let a refresh replace a good snapshot with empty or unverified data.** The
script is written so that it cannot; if you change it, keep that property.

---

## 2.4 Refreshing the saved transmission schedule

```bash
npm run refresh:numbers
```

The Numbers & Mystery collection needs to know when each station transmits, and on
which frequency. That comes from Priyom's public calendar:

```
https://calendar2.priyom.org/events?timeMin=...&timeMax=...&maxResults=300
```

That calendar sends `access-control-allow-origin: https://priyom.org`, so **a browser
cannot read it from our address**. There is no server and no proxy, so the schedule is
kept as a file that ships with the application:

```
public/numbers.schedule.json
```

The browser reads that file from the same origin as the page. It is only fetched when
the Numbers & Mystery collection is opened, so the start of the journey does not pay for
it. It is the same pattern as the bundled receiver snapshot, and it has the same benefit:
the collection keeps working when the source is unreachable.

What the script ([`scripts/refresh-numbers.ts`](scripts/refresh-numbers.ts)) does:

1. walks the calendar **one day at a time** for the next 21 days;
2. **splits any window that comes back full**. The calendar caps one request at 300
   entries and two days of schedule already reaches that, so a full window is halved and
   asked again - otherwise entries would be silently lost;
3. keeps only the five stations in the collection;
4. **drops any entry that names no frequency**. The calendar sometimes carries "M12
   Search [Last used: 16325kHz]" - the station looking for a frequency, not one to
   listen on;
5. writes the file through a temporary file and a rename;
6. **writes nothing** if the download failed or produced nothing usable.

The file records where the data came from and when it was last checked:

```json
{
  "schema": 1,
  "generatedAt": "2026-11-08T20:57:47.628Z",
  "lastVerifiedAt": "2026-11-08T20:57:47.628Z",
  "source": { "name": "...", "url": "https://calendar2.priyom.org/events", "page": "..." },
  "window": { "from": "...", "to": "..." },
  "transmissions": [ ... ]
}
```

After a refresh:

```bash
npm test           # the schedule rules are covered by tests/numbers.test.ts
npm run build      # the schedule is copied into dist/
git diff --stat    # see how much changed
```

Look at `lastVerifiedAt` and the number of transmissions. A file whose date did not
move, or that suddenly holds nothing, means the refresh did not do what you expected.

**Never let a refresh replace a good schedule with empty or unverified data.** The
script is written so that it cannot; if you change it, keep that property.

The schedule is **not** refreshed automatically. Somebody has to run the script. A
scheduled job would be the obvious next step and would need no change to the
application.

---

## 2.5 Developer workflow

1. **Inspect the relevant code first.** The source is the authority; this guide and the
   README describe it, they do not replace it.
2. **Make one focused change.** A bug fix, a new preset, a wording change - not a
   rewrite.
3. **Run the unit tests** (`npm test`) as often as you like; they take under a second.
4. **Run the wider checks** when you are done: `npm run lint`, `npm run typecheck`,
   `npm run build`, `npm run test:browser`.
5. **Run the live checks** when the change depends on external services:
   `npm run verify:live`, `npm run verify:numbers`, `npm run verify:audio`.
6. **Update the documentation** if the behaviour or the wording changed.
7. **Review the diff:**
   ```bash
   git status
   git diff
   ```
8. **Commit with a descriptive message:**
   ```bash
   git add -A
   git commit -m "Describe what changed and why"
   ```

Where you are:

```bash
git branch --show-current   # the branch you are on
git status                  # what has changed
git log --oneline -10       # the recent history
```

Do not use destructive Git commands. Do not `reset --hard`, do not force-push, and do not
rewrite history to tidy it up - the history is the record of how the project reached its
current state.

---

## 2.6 Continuing this project as an AI agent

If you are an AI agent picking this project up, please read this first.

- **The source code is the authority.** The README and this guide are explanatory
  documents written at a point in time. If they disagree with the code, the code is
  right - and the documentation should be corrected.
- **A separate, older EasyKiwi project exists** elsewhere on the author's machine. It is
  a legacy reference only. It is not part of this repository, nothing here imports from
  it, and it must not be modified.
- **Keep changes focused.** Fix what you were asked to fix. Do not rewrite components
  because you would write them differently.
- **Do not remove existing behaviour casually.** The tests in `tests/` and
  `tests/browser/run.mjs` encode decisions that were made deliberately - the status
  wording, the count definitions, the eligibility rules, the URL format. If you believe
  one of them is wrong, change it deliberately, explain why, and update the tests and
  the documentation in the same change.
- **Never fabricate receiver availability or reception.** A receiver that is listed is
  not a receiver that is online. A WebSocket that connected is not a broadcast you can
  hear. If a thing cannot be verified, say so in the interface and in the documentation.
- **Keep external-service failures honest.** The directory chain, the browser cache and
  the bundled snapshot exist so that a failing service degrades into something truthful.
  A change that turns "we could not reach the directory" into "no receivers found" is a
  regression.
- **Know which check proves what.** The unit tests prove logic. The browser test proves
  the interface. `verify:live` proves the real directory and real receivers work.
  `verify:audio` proves the transport and the tuning. Only a person with headphones can
  prove that a transmission is audible.
- **Update the documentation when behaviour changes.** A change that is not documented
  will be undone by the next person who reads only the documentation.

---

## 2.7 Where things are

| I want to... | Look in |
| --- | --- |
| Change a listening choice | `src/core/presets.ts` |
| Change a station in the Numbers & Mystery collection | `src/core/numbers.ts` |
| Change how the transmission schedule is read or shown | `src/core/schedule.ts` |
| Change the saved schedule rules | `scripts/refresh-numbers.ts` |
| Change which receivers qualify | `src/core/select.ts` (`exclusionReason`) |
| Change the order of the results | `src/core/select.ts` (`COMPARATORS`, `SORT_OPTIONS`) |
| Change the numbers or their wording | `src/core/counts.ts` |
| Change the tuning URL | `src/core/kiwiUrl.ts` |
| Change where the list is fetched from | `src/core/directory.ts`, `src/core/loadDirectory.ts` |
| Change the bundled snapshot rules | `src/core/snapshot.ts`, `scripts/refresh-snapshot.ts` |
| Change what the search understands | `src/core/parse.ts` |
| Change the status labels | `src/core/status.ts` (`availabilityOf`) |
| Change the interface | `src/components/`, `src/App.tsx`, `src/styles.css` |
| Add a test | `tests/*.test.ts`, `tests/browser/run.mjs` |
| Understand a decision | `docs/TECHNICAL_DECISIONS.md` |
| See what was verified | `docs/MVP_ACCEPTANCE.md` |
