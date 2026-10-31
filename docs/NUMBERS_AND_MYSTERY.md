# Numbers & Mystery

The collection of five odd broadcasts, how the schedule is obtained, and what the
application is careful about.

---

## 1. What the collection is

Five stations that do not sound like anything else on shortwave, shown together in one
place rather than scattered through the general listening choices.

| Station | Enigma ID | Classification | Voice / type | Frequency |
| --- | --- | --- | --- | --- |
| The Buzzer (UVB-76) | S28 | Military marker signal | Male and female, live | **4625 kHz, USB** - always |
| V32 (Persian numbers station) | V32 | Numbers station | Male, Persian | **7910 kHz, USB** - always |
| E11 (Oblique) | E11 | Numbers station | Female, English | Scheduled - changes with the season |
| V13 (New Star) | V13 | Numbers station | Female, Mandarin Chinese | Scheduled - moves through the band |
| M12 (Morse numbers station) | M12 | Morse-code numbers station | None - Morse code | Scheduled - changes monthly |

**Two of them have a permanent frequency. Three do not.** That difference drives the
whole design of the feature, and it is never blurred:

- The Buzzer and V32 are on the same frequency every day. Their **Tune In** button goes
  straight to that frequency.
- E11, V13 and M12 have **no permanent frequency at all**. The published schedule is
  the only way to know where to listen. Their **Tune In** button is attached to a
  specific scheduled transmission, and uses that transmission's own frequency and mode.
  When no transmission is scheduled, the button is disabled and the card says so.

Nothing is ever invented. There is no "default frequency" for a station that does not
have one, and no "on air now" badge anywhere - see [section 5](#5-what-the-application-refuses-to-say).

---

## 2. Where the facts come from

### The station profiles

Everything static about the five stations - their frequencies, voices, modes, message
formats, histories and locations - is copied from the station profiles published by
[Priyom](https://priyom.org), and from the reference articles those pages link to.

| Station | Priyom profile |
| --- | --- |
| The Buzzer | <https://priyom.org/military-stations/russia/the-buzzer> |
| V32 | <https://priyom.org/number-stations/other/v32> |
| E11 | <https://priyom.org/number-stations/english/e11> |
| V13 | <https://priyom.org/number-stations/other/v13> |
| M12 | <https://priyom.org/number-stations/morse/m12> |

They live in [`src/core/numbers.ts`](../src/core/numbers.ts).

### The schedule

The schedule comes from Priyom's public calendar:

```
https://calendar2.priyom.org/events?timeMin=...&timeMax=...&maxResults=300
```

Each entry looks like this:

```json
{ "summary": "V13 15388kHz USB/AM [Target: East Asia]",
  "start": { "dateTime": "2026-10-25T00:00:00.000Z" } }
```

---

## 3. Why the schedule is a file, not a live fetch

**The calendar sends `access-control-allow-origin: https://priyom.org`.** A browser
served from any other origin cannot read it. There is no way around that from
JavaScript, and no server is wanted.

So the schedule is kept as a data file that ships with the application:

```
public/numbers.schedule.json
```

It is served from the same origin as the page, so the browser reads it with an ordinary
same-origin request. There is no backend, no API key and no proxy.

This is the same pattern as the bundled receiver snapshot
(`public/receivers.snapshot.json`), and it has the same benefits:

- the feature works with no network at all;
- nothing about it can break at 3 a.m. because a third party is down;
- the data can be reviewed in a diff before it is committed.

### Refreshing it

```bash
npm run refresh:numbers
```

The script ([`scripts/refresh-numbers.ts`](../scripts/refresh-numbers.ts)):

1. walks the calendar **one day at a time** for the next 21 days;
2. **splits any window that comes back full**. The calendar caps a single request at
   300 entries, and two days of schedule already reaches that, so a window that
   returns the maximum is halved and asked again - otherwise entries would be silently
   cut off;
3. keeps only entries for the five stations;
4. **drops any entry that names no frequency**. The calendar sometimes carries "M12
   Search [Last used: 16325kHz]" - that is the station *looking* for a frequency, not
   one to listen on;
5. writes the file through a temporary file and a rename, so an interrupted run cannot
   leave a half-written file;
6. **writes nothing at all** if the download failed or produced nothing usable.

### What the file records

```json
{
  "schema": 1,
  "generatedAt": "2026-10-31T11:14:40.239Z",
  "lastVerifiedAt": "2026-10-31T11:14:40.239Z",
  "source": {
    "name": "Priyom.org public transmission calendar",
    "url": "https://calendar2.priyom.org/events",
    "page": "https://priyom.org/number-stations/station-schedule"
  },
  "window": { "from": "...", "to": "..." },
  "transmissions": [
    { "station": "E11", "startUtc": "2026-10-31T14:30:00.000Z",
      "frequencyKHz": 14972, "modes": ["usb"], "target": null, "note": null }
  ]
}
```

- `source` - where the data came from, and the page a visitor can check it by hand.
- `lastVerifiedAt` - a real date, shown in the interface.
- `window` - the range the file covers, shown in the interface.
- `frequencyKHz`, `modes`, `target`, `note` - per transmission. `modes` is a list
  because one transmission can be received more than one way: V13 is published as
  `USB/AM`, and the visitor chooses.

**Fixed frequencies are not in this file.** The Buzzer's 4625 kHz and V32's 7910 kHz
live in the station profile, because they do not change. The file only holds what the
calendar says, which is only ever about scheduled transmissions.

---

## 4. How the times are shown

The schedule is published in UTC. The interface shows **the visitor's own local time**,
with the UTC time underneath it, and names the time zone:

```
Oct 31, 2026, 9:00 PM (Asia/Riyadh)
18:00 UTC
```

The conversion is done by the browser's own `toLocaleString`, so it is correct in every
time zone, with no date library and no configuration. A countdown ("in 3 hours 12 min")
is shown next to it, refreshed once a minute.

---

## 5. What the application refuses to say

### No "on air now" badge

The calendar gives a **start time** and no end time. Only some stations have a
documented duration (Priyom says a full V32 transmission lasts two hours, for example),
and not enough of them do for a general "transmitting now" indicator to be honest.

So the interface says **"Next transmission: ... "** and stops there. It never claims a
station is on the air.

### No default frequency for a scheduled station

E11, V13 and M12 have no permanent frequency. Their cards say so in as many words, and
the **Tune In** button is disabled when there is no transmission to tune to. The
frequency is always the one the source published for a specific transmission.

### Established fact, source claims, and theory are kept apart

Every station's detail page has three separate lists:

- **What is established** - observable facts: the frequency, the mode, the times, the
  message format, the call-sign history.
- **What Priyom reports** - the source's own claims, attributed as such, such as where
  a station is transmitted from or who is thought to operate it.
- **Theory, not fact** - ideas about the purpose or the operator, with the warning that
  nobody has ever proved them.

The unit tests check that no sentence appears in two of those lists at once.

### A station being "active" is not a station being on the air

Priyom's profiles carry a status field. A station marked *Active* means the profile is
current. It says nothing about what is happening on the frequency at this moment, and
the application never presents it as if it did.

---

## 6. How Tune In works

Tune In uses exactly the same machinery as every other choice in EasyKiwi:

1. `selectReceivers()` in [`src/core/select.ts`](../src/core/select.ts) filters and
   ranks the public receivers for the frequency;
2. `buildTuningUrl()` in [`src/core/kiwiUrl.ts`](../src/core/kiwiUrl.ts) builds the
   address, using the grammar read out of the KiwiSDR front-end itself;
3. the receiver's own website opens in a new tab, already tuned.

The address it builds, for example:

```
http://host:8073/?f=7910usbz11&sp
```

is `f=` the frequency in kHz, the mode, and the zoom level. Zoom is kept at 11 or below,
because a receiver ignores a zoom above its own limit.

**If no receiver can serve the frequency, the application says so plainly** rather than
offering a receiver that would open on silence. The browser test covers this case with
a directory in which nothing reaches the shortwave band.

---

## 7. Where the feature lives in the code

| File | What it holds |
| --- | --- |
| [`src/core/numbers.ts`](../src/core/numbers.ts) | The five stations: facts, sources, established / reported / theories |
| [`src/core/schedule.ts`](../src/core/schedule.ts) | The schedule file's shape, the calendar parser, next-transmission selection, local-time formatting |
| [`src/core/route.ts`](../src/core/route.ts) | The addresses: `#numbers`, `#station/v32`, `#listen/v32/7910/usb` |
| [`src/components/NumbersHub.tsx`](../src/components/NumbersHub.tsx) | The collection page and the station cards |
| [`src/components/NumbersDetail.tsx`](../src/components/NumbersDetail.tsx) | One station in full |
| [`src/hooks/useSchedule.ts`](../src/hooks/useSchedule.ts) | Reads the schedule file |
| [`src/hooks/useNow.ts`](../src/hooks/useNow.ts) | The clock, read the way React allows |
| [`public/numbers.schedule.json`](../public/numbers.schedule.json) | The saved schedule |
| [`scripts/refresh-numbers.ts`](../scripts/refresh-numbers.ts) | Refreshes it |
| [`tests/numbers.test.ts`](../tests/numbers.test.ts) | The unit tests |
| [`scripts/verify-numbers.mjs`](../scripts/verify-numbers.mjs) | The full journey, against real receivers |

### Why the collection has addresses of its own

The collection has pages a visitor may want to come back to or share, so it uses the
fragment of the address - `#numbers`, `#station/v32`. That needs no router and no
server: the fragment is never sent to a server, and it works from a static folder.

The ordinary journey - pick a preset, see the receivers - is unchanged and still lives
in the application's own state.

---

## 8. What has been verified, and what has not

| Claim | How it was checked |
| --- | --- |
| All five stations are on the collection page | Browser test, and the journey script |
| Each card has a Tune In and a Details | Browser test |
| V32 opens a receiver at 7910 kHz USB | The receiver's **own page** read back `7910.00` and `usb` |
| The Buzzer opens a receiver at 4625 kHz USB | The receiver's own page read back `4625.00` and `usb` |
| A scheduled transmission opens at its own frequency and mode | The receiver's own page read back `14972.00` and `usb` |
| No receiver available is stated plainly | Browser test with a shortwave-blind directory |
| The schedule times are shown in the visitor's time zone | Unit test with two fixed time zones |
| The saved schedule is well formed | Unit test reading the real file |

**What has not been verified:** that a person hears these stations. Headless Chrome has
no loudspeaker, and the receiver's start overlay behaves differently under automation
than in a normal browser. The same human listening test as the rest of the project
applies - see [`MVP_ACCEPTANCE.md`](MVP_ACCEPTANCE.md).

### Still to do

- The saved schedule is refreshed by a script, not automatically. Somebody has to run
  `npm run refresh:numbers`. A scheduled job would be the obvious next step, and it
  needs no change to the application.
- The schedule reaches 21 days ahead. Beyond that the interface says that no
  transmission is scheduled, rather than guessing.
- The collection is five stations wide. It is not a general number-station database,
  and it is not trying to be.
