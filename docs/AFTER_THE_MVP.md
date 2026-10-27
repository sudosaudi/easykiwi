# After the MVP

The brief asks for a review of the candidate features once the MVP is complete and
validated, rather than an implementation of them. This is that review.

The MVP is done and verified: 121 unit tests, 24 browser-journey checks, and a live
script that opens real receivers and reads back what they tuned to. Nothing below has
been built, on purpose.

The test applied to every candidate is the same one: **does it make the central journey
better - a stranger going from "what can I listen to?" to hearing a signal?** A feature
that does not shorten or clarify that path has to earn its place on other grounds.

---

## A. Making the central journey better

| Candidate | The problem it solves | What it needs | Cost | Verdict |
| --- | --- | --- | --- | --- |
| **More listening choices** (60 m, 160 m, 15 m, 17 m, 10 m, 19 m, 31 m, WWV on 15 MHz, more time signals) | A visitor whose interest is not covered by the six current choices has nothing to click | Only a frequency, a mode and honest wording. No new data source - the amateur band plan and the published time-signal allocations are enough | Very low: each choice is one entry in `src/core/presets.ts` plus a sentence of explanation | **Do it, a few at a time.** This is the cheapest real value on the list. The 60 m and 160 m bands are the obvious next two: they are always active, they need no external data, and they are bands people ask about. Keep the frequency, mode and wording honest, and keep the list short enough to scan. |
| **A "what's on the 20 m band right now" idea, without a schedule** | The visitor's first listen is often silence, and silence is not a good first experience | Nothing new - but it needs the *schedule* to say anything true about who is transmitting | The expensive one: a seasonal data pipeline that has to be kept correct, exactly as the old project tried and did not sustain | **Not yet.** A half-truth here is worse than no answer. If it is ever built, it belongs to its own project with its own owner and its own refresh job, not to this one. |
| **A short "why you may hear nothing" note on each band** | Silence after pressing Listen is the most common disappointment for a beginner | Only wording we can stand behind (band conditions are not ours to predict) | Low | **Yes, and soon.** A single sentence under each choice - "this band is quiet in daylight, busy after dark" - costs nothing and answers the question before it is asked. The wording must stay general, never a promise about a particular station. |
| **Remembering the last choice in the browser** | A returning visitor has to choose again | One key in `localStorage` | Very low | **Yes.** It is two lines in the existing cache module, and it is the first step towards a shareable link. Keep it as one value, not a history. |
| **A shareable link for the current choice** ("listen to 14.2 MHz now") | A visitor wants to send a friend to exactly what they are hearing | The choice in the URL, and the app reading it on load | Low, once the state is in one place | **Yes, but after the state is tidy.** The state currently lives in three pieces of React state; it needs one object before it can go in a query string. |

## B. Making the receiver choice better

| Candidate | The problem it solves | What it needs | Cost | Verdict |
| --- | --- | --- | --- | --- |
| **Letting the visitor sort the list** (by signal, by free slots, by how long it has been up) | Somebody who knows what they want has to trust our order | Nothing new - the reasons are already computed | Low | **Yes, if it earns its place.** One plain list of options, no sliders, no scoring. It must not turn into the opaque ranking the old project had. |
| **Letting the visitor hide receivers they do not like** (favourites, history) | A visitor who keeps using the same receiver re-reads the list every time | `localStorage` | Low | **Later, and only if people use it.** Favourites and history are two features in one; the MVP has neither, and the brief deliberately leaves them out. |
| **A region filter as a real control** | A visitor who wants a receiver in their own country has to type a region in the search box | The literal place-name matching that already exists | Low | **Yes.** The matcher is already there and tested; exposing it as a control is a small change and answers a common question. Keep the wording honest: "receivers whose published location mentions a country in Europe". |
| **A receiver map** | Some people want to see where the receivers are | A map library, and coordinates we do not otherwise use | Medium to high, and it competes with the main action for attention | **No, not now.** A map is the most common way to make a picker feel like a toy. If it is ever added, it belongs beside the list, not instead of it. |
| **Live status for every receiver in the list, refreshed on a timer** | The list of free slots is up to an hour old | Polling many receivers repeatedly, against operators who publish no such allowance | High, and it is the kind of load the operators asked us not to create | **No.** Reading the status of the few receivers on screen, once, is the right amount. |

## C. Things that were considered and rejected outright

- **Transmitting, or any account of ours** - out of scope, and it changes what the
  project is.
- **An AI service to understand the request** - a deterministic parser is free, private,
  instant and testable. There is no request an AI would handle better here, and an AI
  service would add a key, a cost and a way to be confidently wrong.
- **Our own audio stream, waterfall or recording** - this is a launcher, not a receiver.
- **A database, accounts or cloud sync** - nothing here needs to outlive the visit.
- **A community DX label database** - the old project fetched one. It is a nice idea
  with a maintenance cost, and it says nothing about what is transmitting *now*.
- **Propagation and solar-geometry modelling** - impressive, and it would need its own
  validation to be worth anything. The band notes in section A get most of the benefit
  for none of the risk.

## D. The order I would do them in

1. The "why you may hear nothing" note on each band - it fixes the most common
   disappointment and costs a sentence.
2. A few more listening choices (60 m, 160 m, 15 m), keeping the list scannable.
3. Remember the last choice; then a shareable link, once the state is in one object.
4. A region control and a sort control, both plain and small.
5. Only then, and only with evidence that people want it: favourites, or a map.

Each of these is small, testable and reversible, and none of them requires a new data
source that somebody has to keep true.
