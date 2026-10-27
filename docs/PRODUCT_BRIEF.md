# Product brief - EasyKiwi

## The problem

Shortwave radio is a wonderful thing to listen to and a hostile thing to start with. A
newcomer is asked to understand frequency notation, sidebands, propagation, receivers,
waterfalls and URL parameters before they hear anything at all. Most people give up
before the first signal.

Meanwhile, hundreds of public **KiwiSDR** receivers around the world are already
listening to the whole shortwave band, and anyone can open one in a browser and hear it.
The receivers are free, they are run by volunteers, and they are almost entirely
unfindable for somebody who does not know what they are looking for.

## The audience

Someone who:

- has never tuned a radio, or has given up on it;
- is curious about what the world sounds like on shortwave;
- has a browser and a pair of headphones, and nothing else;
- does not want to read a manual, create an account, or configure anything.

They are not an amateur radio operator. They do not know what "USB" means, and they
should not have to before they hear a voice.

## The promise

**Choose something you would like to hear. EasyKiwi finds a public receiver that can
hear it and opens that receiver already tuned.**

Everything else is secondary. The measure of success is how few seconds it takes a
stranger to go from "what can I listen to?" to hearing a signal.

## The primary journey

1. The visitor lands on one question: **"What would you like to listen to?"**
2. They pick one of a small number of listening choices, or describe what they want in
   their own words.
3. The choice is explained in ordinary language: what they will probably hear, why that
   mode is used, and one practical tip.
4. EasyKiwi searches the public receiver directory for receivers that can cover the
   frequency, and shows a short list.
5. Each receiver carries an honest statement of its state: *confirmed available*,
   *reported online*, *not confirmed* - never more than the data supports.
6. The visitor presses **Listen**. The real KiwiSDR page opens in a new tab, already
   tuned to the right frequency and mode, with the spectrum view open.
7. They listen on the receiver's own site.

## What EasyKiwi is

- A discovery tool, a receiver selector, a launcher, and a short guide.

## What EasyKiwi is not

- It does not stream audio, draw a waterfall, record anything, or proxy a signal.
- It does not have accounts, cloud sync, a database, or a settings page.
- It does not transmit.
- It does not use an AI service to understand anything.
- It does not replace the receiver's own interface, which is where the listening happens.

## MVP scope

**In:**

1. A clear, responsive starting screen that answers "what would you like to listen to?".
2. Six verified listening choices, each explained in plain words.
3. A short natural-language parser for simple requests ("20 metres", "14.2 MHz",
   "a quiet receiver"), which refuses anything it cannot support.
4. Retrieval of the public receiver directory, with normalisation of its messy records.
5. Filtering to receivers that can cover the requested frequency.
6. A short, comparable list of receivers with honest, data-backed reasons.
7. Correct KiwiSDR URL construction, verified against the deployed front-end and against
   real receivers.
8. Opening the chosen receiver in a new tab.
9. Distinct loading, empty, stale and failure states, and a failure that never destroys
   a good cached list.
10. Automated tests for the business logic, plus a browser test that walks the whole
    journey.
11. Documentation for installation, operation, testing and limitations.

**Out (deliberately, for now):**

- an interactive receiver map;
- favourites and listening history;
- a broadcast-schedule pipeline and an "on now" panel;
- complex region detection and a region picker;
- sophisticated ranking controls;
- continuous live-status polling;
- solar terminator and propagation modelling;
- shareable links and deep state;
- custom audio or waterfall interfaces;
- AI API integrations.

## Rules the product must not break

1. **Never invent.** No frequency, mode, schedule, receiver characteristic or signal
   condition is stated unless it came from the data or from a published standard.
2. **Never over-claim.** A receiver that is only *listed* is not presented as
   *available*. Where status cannot be confirmed, say that.
3. **Never fail silently.** "Nothing matched" and "we could not reach the directory" are
   different messages, and the interface must show which one happened.
4. **Never waste the visitor's time.** No account, no configuration, no jargon before
   the first listen.

## Definition of success

- A stranger can finish the journey without instructions.
- The URL we open really does tune a receiver - checked against real receivers, not just
  against our own code.
- Every state the interface can be in has been seen and tested, including the ones where
  something is broken.
- A new developer (or a new agent) can read the repository and continue the work.
- The product is small enough to understand in one sitting.
