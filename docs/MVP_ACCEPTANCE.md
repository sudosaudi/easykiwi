# MVP acceptance

What has actually been verified about EasyKiwi's listening journey, what has not, and
how you can check the rest yourself in about five minutes.

Everything below was measured on this machine on **8 November 2026**, against the real
public receiver directory and real receivers. The commands that produced each result
are named, so you can repeat them.

---

## 1. The six outcomes, and where each one stands

These are separate things, and they are listed separately on purpose. "The URL is
correct" is not "the audio works", and "the audio transport connects" is not "a person
can hear a broadcast".

| # | Outcome | Status | Evidence |
| --- | --- | --- | --- |
| **A** | The receiver list can be retrieved | **Verified, with a resilience fix** | `npm run verify:live` reads the live list (849 usable receivers, 0 unusable, generated 2026-11-04). The first version of this app had a single source and failed outright in one visitor's browser; see section 3. |
| **B** | Suitable receivers are selected | **Verified** | 240 unit tests, including the frequency coverage, the hard filters, region matching and the ordering; plus `npm run verify:live`, which selects 3 candidates for the 20 m band and opens one. |
| **C** | The tuning URL is constructed correctly | **Verified** | Every preset is round-tripped through a faithful copy of the upstream parser (`src/core/kiwiUrl.ts`, `tests/kiwiUrl.test.ts`), and the live script opens the address it builds. |
| **D** | A real receiver loads the intended frequency and mode | **Verified** | `npm run verify:live` and `npm run verify:audio`: the receiver's own page reports `14200.00 kHz`, mode `usb`, zoom `10` after opening our URL. Also verified at 10.000 MHz AM (WWV) and at 14.900 MHz USB. |
| **E** | The receiver's audio transport connects | **Verified at the protocol level** | `npm run verify:audio`: the WebSocket to the receiver's audio stream completes the handshake with **101 Switching Protocols**, **435 frames** arrive, the page reports its audio as running, and its sample counter grows (25,920 → 97,920 samples). |
| **F** | Actual radio audio is audible to a person | **NOT verified here** | A headless browser has no loudspeaker. See section 4 for the manual procedure. |

### What E does and does not prove

E proves that the receiver is sending audio to the browser and that the browser's audio
pipeline is running and consuming it. It does **not** prove that a broadcast is present in
those samples: a receiver's own noise floor is never digital silence, so "samples
arrived" and "there is a signal on this frequency" are different statements. The
measurement is reported as transport evidence, never as reception evidence.

---

## 2. Why F is not verified here, precisely

1. **No audio device.** The verification runs in headless Chrome, which has no
   loudspeaker and no sound card. Nothing in it can establish what a person would hear.
2. **Autoplay behaves differently in headless Chrome.** The receiver shows a
   full-screen "Click to start KiwiSDR" overlay whenever the page's audio context is
   suspended, and a normal browser suspends it until you interact with the page. Headless
   Chrome does not enforce that in the same way, so the overlay is **not** shown there.
   Its absence in headless Chrome is therefore not evidence about a normal browser, and
   it is not treated as such.
3. **Propagation is out of our hands.** Whether a particular broadcast is audible at your
   location at your time depends on the ionosphere, the transmitter and the receiver
   site. That is why the manual procedure below uses the WWV time signal, which
   transmits continuously, and why "I cannot hear WWV" is not by itself proof of an
   application fault.

---

## 3. What was changed after the first report

The first version of this application read the receiver list from one address only:
`https://cdn.aethersdr.com/kiwi.json`. A visitor whose browser cannot reach that
address - because of a content blocker, a privacy browser, or a filtered network - got
an error page and no receivers at all. That was reported from real use.

The fix, all of it inside the existing architecture:

| Change | Where |
| --- | --- |
| The list is read from a **chain of sources**: the AetherSDR copy, then the KiwiSDR project's own copy, then the copy that ships with the app | `src/core/directory.ts` |
| The secondary source gets a shorter timeout (5 s) so an unreachable endpoint does not hold the page up | `src/core/directory.ts` |
| A **saved copy of the list ships with the app** (`public/receivers.snapshot.json`, 868 receivers, 352 kB) and is used when no live source answers | `src/core/snapshot.ts`, `scripts/refresh-snapshot.ts` |
| The saved copy is **only ever written from a download that was validated**; a failed, empty or malformed download leaves the existing file exactly as it was | `src/core/snapshot.ts` (pure, unit-tested) |
| The saved copy is **visibly different** from live data: a banner says so and shows the date it was made, and the per-receiver wording says "the copy of the directory saved with this app" | `src/App.tsx`, `src/core/status.ts` |
| When everything fails, the message **names the addresses that were tried, why they failed, and what to do about it** | `src/core/loadDirectory.ts` |
| The receiver list can be refreshed with `npm run refresh:snapshot` | `scripts/refresh-snapshot.ts` |

The order the application uses is: live list → the copy in this browser → the copy that
ships with the app. Whichever copy is shown is labelled, and the shipped copy is never
presented as live receiver status.

---

## 4. The manual acceptance test (about five minutes)

This is the part that closes outcome F. It needs a desktop browser, a phone (optional
but worth doing), and headphones.

### 4.1 Start the application

```bash
git clone <this repository>
cd easykiwi
npm install          # only the first time
npm run dev
```

The terminal prints the address to open. On this machine that was
`http://localhost:5173/`.

> **The network address changes with your network.** The development server also prints a
> "Network" address (for example `http://192.168.x.x:5173/`), but that address belongs
> to the computer's current network configuration - it changes when you join a different
> network, and `localhost` only ever means "the computer you are sitting at". To use
> your phone, start the server with `npm run dev -- --host 0.0.0.0` and open the
> "Network" address the terminal prints.

### 4.2 Choose something to listen to

1. The page opens on **"What would you like to listen to?"** with a list of choices.
2. Pick **"WWV time signal (10 MHz)"**.
   - It shows **10.000 MHz** and **AM** on screen.
   - WWV transmits a steady tone continuously and announces the time on the minute, so
     it is the easiest thing in the world to confirm with your ears.
   - If you would rather listen to people talking, pick **"20 m amateur band"** instead -
     but that band is quiet in daylight, and whether you hear voices depends on
     propagation, not on the application.
3. The page lists a few receivers. Each row says what is known about it.

### 4.3 Open a receiver

1. Press **Listen** on the first row.
2. A new tab opens on the receiver's own page.
3. **Check the frequency it shows.** It must read `10.000` MHz and the mode must be
   `AM`. If it does not, the application is at fault - note the address in the bar and
   report it.
4. **Look for a ▶ button, or the words "Click to start KiwiSDR".**
   - Browsers only allow a page to make sound after you have interacted with it, and a
   page opened in a new tab has not been interacted with. When you see the ▶ button,
     **click it once** and the sound starts. This is the single most common reason for
     "it opened but there is no sound".
   - If there is no ▶ button, the page is already allowed to play.
5. **Wait up to a minute** for the tone, and listen for the spoken time announcement on
   the minute.
6. Turn the volume up on the receiver's own page if it is quiet - the volume slider is in
   the top bar of the KiwiSDR interface.

### 4.4 On a phone

1. Start the server with `npm run dev -- --host 0.0.0.0`.
2. Open the "Network" address it prints, in the phone's browser.
3. Do the same steps. The receiver's own page asks for a **tap** to start on a phone.

### 4.5 What to record

| What | Where |
| --- | --- |
| The date and time of the test | - |
| The browser and its version | - |
| The choice you picked (WWV / 20 m) | - |
| The receiver's name and its address | the receiver's own page, and the app's row |
| The frequency and mode the receiver showed | the receiver's page, top left |
| Whether a ▶ / "Click to start" button appeared | yes / no |
| Whether you heard anything, and what | e.g. "steady tone, time announced at 14:03" |
| If nothing: which of the checks below you tried | - |

### 4.6 If the receiver opened but you heard nothing

Work down this list - it is ordered by how often each cause turns out to be the reason:

1. **Is it tuned?** The receiver's page must show `10.000` and `AM`.
2. **Is there a ▶ button?** Click it. A new tab always needs one click.
3. **Is the tab muted?** Check the tab's speaker icon, and the volume slider in the
   receiver's own top bar.
4. **Is the receiver actually running?** The app's row says *Confirmed available*,
   *Reported online*, or *Status not confirmed*. "Not confirmed" means we could not
   check - try the next receiver.
5. **Try another receiver.** Two or three of the five rows are usually busy, asleep or
   unreachable from your network.
6. **Try a different frequency.** If you picked 20 m and the band is closed for the
   day, move to WWV, which is always on. If WWV is also silent everywhere, the problem
   is not the band.

### 4.7 A receiver problem, or an application problem?

| Symptom | Most likely | How to tell |
| --- | --- | --- |
| The app shows no receivers at all, or an error about the receiver list | your network or a content blocker | the error message now names the addresses it tried; try a different network, or allow `cdn.aethersdr.com` in your blocker |
| The app lists receivers, but every one fails to open | the receivers are unreachable from your network | try the address of a receiver directly in your browser - if that fails too, it is not the app |
| The receiver opens but shows the wrong frequency | **an application fault** | the app builds the address; note it and report it |
| The receiver opens, is tuned correctly, but is silent | usually the ▶ button, the volume, or a dead receiver | follow 4.6 |
| The receiver opens, is tuned correctly, and you hear a tone | **the application works** | - |

---

## 5. The status of the whole thing

**CONDITIONALLY VERIFIED.**

- Outcomes **A to E** are verified, with evidence and repeatable commands.
- Outcome **F** - a person hearing radio - has **not** been verified in this
  environment, for the reasons given in section 2: there is no audio device, and
  headless Chrome does not reproduce a normal browser's autoplay behaviour.
- The manual procedure in section 4 is short, and it is the only remaining step.
  If it succeeds, the status becomes **VERIFIED**.

One honest caveat about the evidence for E: the samples a receiver delivers include its
own noise floor, so the measurements prove the transport works and the pipeline is
running, not that a broadcast was in the audio at that moment. Only a listener can
settle that, which is exactly why the procedure above exists.

---

## 6. The checks that were run, and what they said

Every command below was executed on this machine; the results are the ones recorded in
the final report.

| Command | Result |
| --- | --- |
| `npm run lint` | clean |
| `npm run typecheck` | clean |
| `npm test` | 240 passed (12 files) |
| `npm run build` | built; 297.38 kB of JavaScript (92.40 kB gzipped) |
| `npm run test:browser` | 95 of 95 checks passed - the journey, the fallback states, the phone and tablet sizes, accessibility, region filtering, page title/focus changes, and the Numbers & Mystery collection |
| `npm run verify:live` | passed - directory (849 usable receivers), status page, a receiver opened and tuned, and all five Numbers & Mystery stations opened and tuned |
| `npm run verify:numbers` | 20 of 20 checks passed - the whole collection journey against real receivers |
| `npm run verify:audio` | passed - handshake 101, 435 frames, audio running, sample counter growing |
| `npm run refresh:snapshot` | wrote `public/receivers.snapshot.json`: 868 receivers, 352 kB |
| `npm run refresh:numbers` | wrote `public/numbers.schedule.json`: 975 transmissions, 120 kB, verified 2026-11-08 |

---

## 7. The Numbers & Mystery collection

Added after the first acceptance run. It has its own verification record, because the
collection has one extra risk the ordinary choices do not: it has to know **when** a
station transmits and **on which frequency**, and that comes from a third party.

### 7.1 What was checked

| Claim | How | Result |
| --- | --- | --- |
| The collection is on the home page | `npm run verify:numbers`, browser test | **Verified** - a panel titled *Numbers & Mystery* with the five stations listed, and a button that opens it |
| All five stations are on the collection page | `npm run verify:numbers` | **Verified** - The Buzzer, V32, E11, V13 and M12, each on its own card, each measured to be visible |
| Each card offers a Tune In and a Details | browser test | **Verified** - 5 of 5 |
| The details page keeps fact and theory apart | `npm run verify:numbers` | **Verified** - separate *What is established*, *What Priyom reports* and *Theory, not fact* lists, with source links |
| **V32 opens a receiver at 7910 kHz USB** | `npm run verify:numbers` | **Verified** - the address the application built was opened, and the receiver's own page reported `7910.00` kHz and mode `usb` |
| **The Buzzer opens a receiver at 4625 kHz USB** | `npm run verify:numbers` | **Verified** - the receiver's own page reported `4625.00` kHz and mode `usb` |
| **A scheduled transmission opens at its own frequency and mode** | `npm run verify:numbers` | **Verified** - E11's next scheduled transmission (8 102 kHz USB, scheduled 2026-11-09T03:15:00Z) was opened and the receiver's own page reported `8102.00` kHz and mode `usb` |
| The same five stations open against real receivers outside the browser test | `npm run verify:live` | **Verified** - all five, including M12 at 11 156 kHz in `cw` |
| The schedule is shown in the visitor's own time zone | unit test | **Verified** - the same instant renders as `2:00 AM` under `TZ=UTC` and `5:00 AM` under `TZ=Asia/Riyadh` |
| The saved schedule is well formed and honest | unit test reading the real file | **Verified** - every entry has a frequency and at least one mode; the file names its source and its verification date |
| "No receiver to offer" is stated plainly | browser test with a shortwave-blind directory | **Verified** - *"None of the 1 listed receivers can serve 4.625 MHz."* |
| A station with no frequency of its own is never given a default | unit test | **Verified** - E11, V13 and M12 have no fixed frequency, and their Tune In button is attached to a scheduled transmission |
| Region filtering uses whole-word, longest-match and aliases | unit test + browser test | **Verified** - Romania is not counted as the Middle East, Indiana is not counted as India, New South Wales is not counted as Wales, and the Region control narrows the receiver list or states plainly when a region has none |
| Route changes are announced | browser test | **Verified** - opening the collection sets the title to `Numbers & Mystery — EasyKiwi` and moves focus to the new page heading |
| Dark mode is available | `npm run screenshots` | **Verified visually** - desktop-dark-choices.png and desktop-dark-numbers.png render the same interface through the system dark preference |

### 7.2 What was deliberately not built

- **No "on air now" badge.** The source gives a start time and no duration, so the
  interface says when the next transmission is and stops there. Claiming a station is
  transmitting would be a guess.
- **No invented default frequency** for a station that has none.
- **No live fetch of the schedule.** The source only allows its own website to read it,
  so the schedule is a file that ships with the application and is refreshed by a
  script. It is fetched only when the collection is opened, not on the home page.
  See [NUMBERS_AND_MYSTERY.md](NUMBERS_AND_MYSTERY.md).

### 7.3 What is still not verified

**Nobody has yet listened to any of the five.** Everything above proves that the
address is right and that the receiver is tuned to the published frequency and mode. It
does not prove that a person hears a number station - for the reasons in section 2.

The same manual procedure in section 4 applies, with one difference: The Buzzer is the
best subject for it, because it transmits continuously, so a listener does not have to
catch a scheduled moment.

