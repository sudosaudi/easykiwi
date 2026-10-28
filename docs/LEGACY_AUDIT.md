# Legacy audit

What the old EasyKiwi project is, what it does well, what went wrong with it, and what
this rebuild took from it.

The old project lives in a separate directory on the author's machine (`easykiwi`,
a sibling of this repository's working copy). It was treated as read-only throughout this
rebuild: no file in it was created, changed, moved or deleted, and this project does
not import from it or depend on it at run time. Its `git status` was unchanged from the
day the rebuild started (three modified files and two untracked files that were already
there).

---

## 1. What is actually there

| | |
| --- | --- |
| Location | a separate directory, `easykiwi`, outside this repository |
| Stack | Next.js 16.4.3, React 19.3, Tailwind v4, TypeScript 5, Vitest 5 |
| Git | 26 commits, branch `feature/redesign-v2`, 78 tracked files |
| Size | ~9,650 lines across `lib/`, `components/`, `hooks/` and `tests/` |
| Largest files | `lib/schedule.ts` 934, `components/EasyKiwiApp.tsx` 782, `lib/regions.ts` 596, `lib/bands.ts` 553, `components/FrequencyExplorer.tsx` 572 |

The product it describes is the right product: pick something to hear, find a public
KiwiSDR receiver, open it already tuned, and explain it in plain words. The problems are
in the size of the solution, not in the idea.

## 2. What it does well, and what this rebuild kept

| Kept | Why |
| --- | --- |
| The URL grammar was taken from the upstream source, not guessed | The old `tests/kiwi-parser.ts` is a verbatim copy of the front-end parser, and the old `buildKiwiUrl` follows it. This rebuild re-derived the same grammar from the **deployed** front-end (see `TECHNICAL_DECISIONS.md`) and keeps an equivalent round-trip test (`src/core/kiwiUrl.ts`). |
| A dependency-free browser test that drives Chrome over the DevTools Protocol | The old harness is clever and works. This rebuild uses the same technique in a much smaller harness (`tests/browser/run.mjs`, `scripts/lib/cdp.mjs`) with no Playwright or Puppeteer dependency. |
| Strict separation of data access, normalisation, filtering, URL building and rendering | Good instinct, kept - but with far fewer modules. |
| Honest wording as a design rule | The old code is careful never to claim a station is "live" or a receiver is "confirmed". This rebuild keeps that rule and extends it to the status levels. |
| A cache that is never overwritten by a bad response | The old `lib/kiwi.ts` keeps the last good copy when the upstream fetch fails. Kept, with an explicit test. |

## 3. What was over-complicated

The old project tried to be a complete shortwave companion. For a tool whose job is
"pick a receiver and open it", that was too much surface, and much of it is the kind of
thing that makes a beginner's first minute harder rather than easier.

- **18 presets** across four categories, including advanced ones (HFDL, WSPR 40 m,
  10 m and 17 m bands) that a beginner has no reason to try.
- **A full broadcast-schedule pipeline**: `lib/schedule.ts` (934 lines) parses the EiBi
  CSV dialect (weekday lists, ranges that wrap past Sunday, "Last7", irregular and test
  rows), evaluates it per minute in UTC, plus a download script, a committed 9,564-row
  snapshot, season handling and an "on now" panel.
- **A frequency explorer**: a draggable dial with zoom chips, tick maths, scheduled
  markers, community DX labels, a 24-hour activity strip and "try next" hops.
- **More supporting features than the core needs**: Leaflet map, favourites, recents,
  share links, solar terminator, region detection, 24-hour band busyness, a mobile bottom
  sheet with a focus trap, a "pick something for me" starter, band-activity charts.

None of this is *wrong*, but every one of them is a place where a fact can be slightly
out of date and the interface then says something the product cannot back up.

## 4. What was wrong, risky or unverified

1. **The natural-language parser silently substituted a default.** `lib/ai.ts` resolved
   "make me a sandwich" to the 20 m band. The old README presented that as a feature
   ("falls back to 20 m and says so"). For a product aimed at beginners, quietly turning
   an unrecognised sentence into a tuning choice is exactly the behaviour we do not want.
   *This rebuild refuses: an unrecognised request says it did not understand and offers
   the choices.*

2. **`keys=yyy` was sent by default.** The old `buildKiwiUrl` added it unless explicitly
   turned off. In the front-end, `y` is `toggle_or_set_hide_bars()`, which hides the top
   and band toolbars - and the top toolbar is where the receiver shows the frequency it
   is tuned to. The old default hid the very thing a beginner needs to look at.
   *This rebuild never sends it.*

3. **The presets named broadcasters at frequencies that move with the season.** The old
   preset list named BBC World Service on 9.410 MHz, NHK World on 11.695 MHz and Voice of
   Turkey on 6.150 MHz. The old README itself says "Shortwave stations change schedule
   with the seasons, so a frequency that works today may be quiet next month".
   *This rebuild names no broadcaster. The AM preset points at the band and explains how
   to sweep it.*

4. **The committed schedule data was out of season.** `data/schedule.json` is season A26,
   valid to 2026-10-25, and at the time of this audit the next season file
   (`sked-b26.csv`) is not published (the upstream returns 404). The old app would have
   been showing last season's plan while claiming to know what is on now.
   *This rebuild has no schedule data at all.*

5. **The ranking was an opaque score.** `scoreReceiver` mixed region, free slots, SNR,
   current user count, antenna type, uptime, distance and darkness into one number, with
   weights that were never justified. The interface then showed "reasons" derived from
   that score.
   *This rebuild uses four understandable, individually explainable ordering rules, and
   shows only the reasons the raw data supports.*

6. **Unknown was treated as a good value.** The old normaliser defaulted a missing
   `bands` to "0 - 30 MHz" and a missing `ant_connected` to "connected". A receiver whose
   coverage we do not know was therefore shown as if it were known to cover everything.
   *This rebuild keeps "unknown" as `null` and says so.*

7. **Nothing was ever checked against a real receiver.** The old unit tests round-trip
   URLs through a *copy* of the parser, which is good, but no test ever opened a real
   receiver. The old browser harness left the receiver catalog flowing to the real
   upstream, so the suite was not fully deterministic either.
   *This rebuild has a live script (`npm run verify:live`) that opens real receivers and
   reads back the frequency, mode and zoom the page ended up on.*

8. **The browser harness had a hard-coded browser path**
   (a fixed `~/.cache/ms-playwright/chromium-<build>/...` path). It works on the machine
   it was written on, but it is not portable.

9. **The old project depended on hosts that are not reachable from this machine.**
   `api.kiwisdr.org` and `www.kiwisdr.org` do not resolve here, and
   `files.kiwisdr.com/public/kiwi.json` answers 403. The list the old app used,
   `https://cdn.aethersdr.com/kiwi.json`, does work, and is what this rebuild uses.

## 5. What information was missing

- No record of what the KiwiSDR project permits a third party to do beyond the
  `ext_api` allowance, and no stated policy for how often a receiver may be polled.
  *This rebuild states its own policy in `TECHNICAL_DECISIONS.md`: never probe a
  receiver that has not published an allowance, and check at most the handful of
  receivers on screen, once.*
- No way to tell which upstream fields are authoritative. This rebuild verified the
  fields against the live document and the live status pages.
- No verification that a generated URL really tunes a receiver (point 7).

---

## 6. Summary of what this rebuild took from the old project

| Old thing | Decision | Why |
| --- | --- | --- |
| URL grammar and the round-trip test | Re-derived and rewritten | The grammar was verified against the deployed front-end; the old copy of the parser was close but the old code sent `keys=yyy` by default |
| DevTools Protocol browser test | Rewritten, much smaller | The technique is good; the old harness was 820 lines and partly dependent on the live upstream |
| Core module split (data / logic / UI) | Kept, smaller | Clear and cheap |
| 18 presets, schedule pipeline, dial explorer, map, favourites, share, solar, region detection, bottom sheet | Dropped | Out of scope for the first useful version; several of them made claims the data could not back up |
| Opaque ranking score | Dropped | Four explainable rules instead |
| Silent fallback in the parser | Dropped | Unknown input must stay unknown |
| "Always show the broadcast schedule" | Dropped | Needs a seasonal data pipeline to stay true |

Nothing was copied verbatim. The new code was written from scratch, and the two ideas
that survived - the upstream URL grammar and the dependency-free browser test - were
verified independently before being used.
