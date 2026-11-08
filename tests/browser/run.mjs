#!/usr/bin/env node
/**
 * The browser test.
 *
 * It drives a real Chrome over the DevTools Protocol against the built
 * application and walks the journey a visitor takes:
 *
 *   land on the page -> pick a listening choice -> see the receivers ->
 *   press Listen -> the correct tuned address opens in a new tab
 *
 * It also checks the states that are easy to get wrong: an answer we did not
 * understand, a frequency with no mode, a directory that is down, and a
 * directory that is down but where we have a saved copy.
 *
 * The receiver list is a fixed fixture, injected into the browser, so the
 * test never depends on what the upstream directory is doing at the time.
 *
 *   npm run test:browser
 */

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { launchChrome, sleep } from "../../scripts/lib/cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:4173";
const PREVIEW_PORT = 4173;

const FIXTURE = JSON.parse(readFileSync(resolve(HERE, "../fixtures/directory.json"), "utf8"));

/** The status document a real receiver publishes. */
/** A larger list, so the paging can be checked. */
const MANY_FIXTURE = JSON.parse(
  readFileSync(resolve(HERE, "../fixtures/directory-many.json"), "utf8"),
);

/** The copy of the list that ships with the application. */
const SNAPSHOT = {
  schema: 1,
  generatedAt: "2026-10-20T06:00:00.000Z",
  source: "https://files.kiwisdr.com/public/",
  sourceFetchedAt: "2026-10-20T05:00:00.000Z",
  receiverCount: FIXTURE.receivers.length,
  receivers: FIXTURE.receivers,
};

/**
 * The saved transmission schedule.
 *
 * It is built when the test runs, so the times are always in the future and
 * the test never depends on what the real calendar says today.
 */
function buildScheduleFixture() {
  const at = (hours) => new Date(Date.now() + hours * 3_600_000).toISOString();
  return {
    schema: 1,
    generatedAt: new Date().toISOString(),
    lastVerifiedAt: new Date().toISOString(),
    source: {
      name: "Priyom.org public transmission calendar",
      url: "https://calendar2.priyom.org/events",
      page: "https://priyom.org/number-stations/station-schedule",
    },
    window: { from: at(-1), to: at(48) },
    transmissions: [
      {
        station: "V32",
        startUtc: at(2),
        frequencyKHz: 7910,
        modes: ["usb"],
        target: null,
        note: null,
      },
      {
        station: "E11",
        startUtc: at(3),
        frequencyKHz: 8680,
        modes: ["usb"],
        target: null,
        note: null,
      },
      {
        station: "V13",
        startUtc: at(4),
        frequencyKHz: 15388,
        modes: ["usb", "am"],
        target: "East Asia",
        note: null,
      },
      {
        station: "M12",
        startUtc: at(5),
        frequencyKHz: 12135,
        modes: ["cw"],
        target: null,
        note: null,
      },
      {
        station: "E11",
        startUtc: at(26),
        frequencyKHz: 4505,
        modes: ["usb"],
        target: null,
        note: null,
      },
    ],
  };
}

/** A directory in which no receiver can reach the shortwave band. */
const VHF_ONLY_DIRECTORY = {
  schema: 1,
  source: "https://files.kiwisdr.com/public/",
  fetched_at: "2026-10-27T21:00:28.000Z",
  receiver_count: 1,
  receivers: [
    {
      id: "vhf0001",
      name: "VHF Only Receiver",
      loc: "Sydney | Australia",
      users: 0,
      users_max: 4,
      snr: [45, 44],
      antenna: "Discone",
      ant_connected: true,
      bands: [100000000, 144000000],
      url: "http://test-vhf.example:8073",
      status: "active",
      ext_api: 4,
      uptime: 500000,
      freq_offset: 0,
    },
  ],
};

const STATUS_DOCUMENT = [
  "status=active",
  "offline=no",
  "name=Testville Amateur Radio Club",
  "users=0",
  "users_max=8",
  "ext_api=4",
  "snr=41,37",
  "ant_connected=1",
  "uptime=900000",
  "",
].join("\n");

const results = [];

function check(name, pass, detail = "") {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  - ${detail}` : ""}`);
}

async function main() {
  // ------------------------------------------------------------ build + serve
  // Always build from the current source. A previous build must never be
  // mistaken for proof that the bundle contains the latest changes.
  console.log("Building the current source...");
  await run("npx", ["vite", "build"], ROOT);

  const preview = spawn(
    "npx",
    ["vite", "preview", "--port", String(PREVIEW_PORT), "--strictPort", "--host", "127.0.0.1"],
    { cwd: ROOT, stdio: "ignore" },
  );
  await waitForServer(BASE);

  const { process: chrome, cdp } = await launchChrome({ port: 9446 });

  /**
   * Load the application as a new document.
   *
   * A query string is used so the address is always different from the one
   * before, which is what makes the browser fetch the document again
   * rather than only change the fragment.
   */
  async function freshLoad(fragment = "") {
    await cdp.send("Page.navigate", { url: `${BASE}/?t=${Date.now()}${fragment}` });
  }

  // ------------------------------------------------------------- interception
  // "ok"  - the directory answers with the fixture
  // "fail" - the directory is down
  let directoryMode = "ok";
  let snapshotMode = "ok";
  let directoryPayload = FIXTURE;
  /** Every status page we asked for, so we can prove we did not ask twice. */
  const statusRequests = [];
  await cdp.send("Fetch.enable", {
    patterns: [
      { urlPattern: "*cdn.aethersdr.com/kiwi.json*", requestStage: "Request" },
      { urlPattern: "*files.kiwisdr.com/public/kiwi.json*", requestStage: "Request" },
      { urlPattern: "*receivers.snapshot.json*", requestStage: "Request" },
      { urlPattern: "*numbers.schedule.json*", requestStage: "Request" },
      { urlPattern: "*://test-*.example:8073/status*", requestStage: "Request" },
      { urlPattern: "*://many-*.example:8073/status*", requestStage: "Request" },
    ],
  });
  cdp.on("Fetch.requestPaused", async (params) => {
    const url = String(params.request?.url ?? "");
    if (process.env.EASYKIWI_DEBUG) console.log(`  [intercept] ${url}`);
    let body;
    let status = 200;

    if (url.includes("/status")) {
      statusRequests.push(url);
      body = STATUS_DOCUMENT;
    } else if (url.includes("receivers.snapshot.json")) {
      if (snapshotMode === "missing") {
        status = 404;
        body = JSON.stringify({ error: "No saved copy." });
      } else {
        body = JSON.stringify(SNAPSHOT);
      }
    } else if (url.includes("numbers.schedule.json")) {
      body = JSON.stringify(buildScheduleFixture());
    } else if (directoryMode === "fail") {
      status = 502;
      body = JSON.stringify({ error: "The directory is unavailable." });
    } else {
      body = JSON.stringify(directoryPayload);
    }

    try {
      await cdp.send("Fetch.fulfillRequest", {
        requestId: params.requestId,
        responseCode: status,
        responseHeaders: [
          { name: "Content-Type", value: "application/json; charset=utf-8" },
          { name: "Access-Control-Allow-Origin", value: "*" },
        ],
        body: Buffer.from(body).toString("base64"),
      });
    } catch {
      /* the request may have raced a navigation - nothing to do */
    }
  });

  try {
    // --------------------------------------------------------------- landing
    await cdp.send("Page.navigate", { url: BASE });
    await waitFor(cdp, `document.querySelector('#hero-heading') !== null`, 30_000);

    const hero = await cdp.eval(
      `document.querySelector('#hero-heading')?.textContent?.trim() ?? ''`,
    );
    check("the page asks what you would like to listen to", hero === "What would you like to listen to?", hero);

    const cards = await cdp.eval(`document.querySelectorAll('.card').length`);
    check("the listening choices are offered", cards >= 5, `${cards} choices`);

    // The logo and name are the way back to the start.
    const brand = await cdp.eval(`(() => {
      const link = document.querySelector('header a.brand');
      if (!link) return JSON.stringify({ tag: null });
      return JSON.stringify({
        tag: link.tagName,
        href: link.getAttribute('href'),
        name: (link.getAttribute('aria-label') || link.textContent || '').replace(/\\s+/g,' ').trim(),
        text: (link.textContent || '').replace(/\\s+/g,' ').trim(),
      });
    })()`);
    const brandData = JSON.parse(brand);
    check(
      "the logo and name are a link to the home route",
      brandData.tag === "A" && brandData.href === "./",
      `${brandData.tag} href=${brandData.href}`,
    );
    check(
      "the home link has an accessible name that says what it does",
      /easykiwi/i.test(brandData.name ?? "") && /easykiwi/i.test(brandData.text ?? ""),
      brandData.name,
    );

    // The focus ring has to be visible when the link is reached by keyboard.
    // A programmatic focus() does not trigger :focus-visible, so the link is
    // reached with a real Tab key.
    await cdp.eval(`(() => {
      if (document.activeElement && document.activeElement !== document.body) {
        document.activeElement.blur();
      }
      return true;
    })()`);
    await cdp.send("Input.dispatchKeyEvent", {
      type: "rawKeyDown",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
    });
    await cdp.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
    });
    await sleep(250);

    const brandFocus = await cdp.eval(`(() => {
      const link = document.querySelector('header a.brand');
      if (!link) return 'NO LINK';
      const style = getComputedStyle(link);
      return JSON.stringify({
        focused: document.activeElement === link,
        active: document.activeElement ? document.activeElement.className : null,
        outlineWidth: style.outlineWidth,
        outlineStyle: style.outlineStyle,
      });
    })()`);
    const brandFocusData = JSON.parse(brandFocus === "NO LINK" ? "{}" : brandFocus);
    check(
      "the home link is reached by Tab and shows a visible focus ring",
      brandFocusData.focused === true &&
        brandFocusData.outlineStyle !== "none" &&
        Number.parseFloat(brandFocusData.outlineWidth) >= 2,
      JSON.stringify(brandFocusData),
    );

    // The search field starts empty; the examples sit beneath it, labelled.
    const searchState = await cdp.eval(`(() => {
      const input = document.getElementById('search-input');
      const group = document.querySelector('.search-examples');
      return JSON.stringify({
        value: input ? input.value : null,
        placeholder: input ? input.placeholder : null,
        label: document.querySelector('label[for=search-input]')?.textContent?.trim() ?? null,
        groupLabel: group ? group.getAttribute('aria-label') : null,
        groupText: group ? group.textContent.replace(/\\s+/g,' ').trim() : null,
        examples: [...document.querySelectorAll('.search-examples button')].map((b) => b.textContent.trim()),
      });
    })()`);
    const searchData = JSON.parse(searchState);
    check("the search field starts empty", searchData.value === "", JSON.stringify(searchData.value));
    check(
      "the search field has a label and a short placeholder",
      typeof searchData.label === "string" && searchData.label.length > 3 &&
        searchData.placeholder.length < 45,
      `${searchData.label} / ${searchData.placeholder}`,
    );
    check(
      "the example searches are a labelled group, separate from the field",
      searchData.groupLabel === "Example searches" && searchData.examples.length >= 3,
      `${searchData.groupLabel}: ${searchData.examples.join(", ")}`,
    );

    const lead = await cdp.eval(
      `document.querySelector('.hero-lead')?.textContent?.replace(/\\s+/g,' ').trim() ?? ''`,
    );
    check(
      "the page says what EasyKiwi does",
      /already tuned/i.test(lead) && /advertised bands cover/i.test(lead),
      lead.slice(0, 90),
    );

    // ------------------------------------------------------- pick a choice
    await cdp.eval(`
      (() => {
        const card = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('20 m amateur band'));
        if (!card) return 'NO CARD';
        const button = [...card.querySelectorAll('button')].find((b) => b.textContent.includes('Find a receiver'));
        if (!button) return 'NO BUTTON';
        button.click();
        return 'clicked';
      })()
    `);
    await waitFor(cdp, `document.querySelector('#selection-heading') !== null`, 15_000);

    const selection = await cdp.eval(
      `document.querySelector('#selection-heading')?.textContent?.trim() ?? ''`,
    );
    check("choosing a choice shows what was chosen", selection.includes("20 m"), selection);

    const chips = await cdp.eval(
      `document.querySelector('section[aria-labelledby="selection-heading"] .chip-row')?.textContent?.replace(/\\s+/g,' ').trim() ?? ''`,
    );
    check(
      "the frequency and mode are shown",
      chips.includes("14.200 MHz") && chips.includes("USB"),
      chips.slice(0, 80),
    );

    // ------------------------------------------------------- the receivers
    await waitFor(cdp, `document.querySelectorAll('.receiver').length > 0`, 15_000);
    const rows = await cdp.eval(`document.querySelectorAll('.receiver').length`);
    check("receivers are listed", rows >= 1, `${rows} receivers`);

    const names = await cdp.eval(
      `[...document.querySelectorAll('.receiver-name')].map((n) => n.textContent.trim()).join(' | ')`,
    );
    check(
      "only receivers that can serve the request are listed",
      names.includes("Testville Amateur Radio Club") &&
        !names.includes("Busy Receiver") &&
        !names.includes("Flagged Receiver") &&
        !names.includes("Broken Antenna") &&
        !names.includes("VHF Only Receiver"),
      names,
    );

    const statuses = await cdp.eval(
      `[...document.querySelectorAll('.status')].map((n) => n.textContent.trim()).join(' | ')`,
    );
    check(
      "the status of each receiver is stated honestly",
      statuses.includes("Confirmed available") && statuses.includes("Reported online"),
      statuses,
    );

    // ---------------------------------------------------------- press Listen
    await cdp.eval(`
      window.__opened = [];
      window.open = (url) => { window.__opened.push(url); return null; };
      true
    `);
    await cdp.eval(`
      (() => {
        const row = document.querySelector('.receiver');
        const button = row ? row.querySelector('button') : null;
        if (!button) return 'NO BUTTON';
        button.click();
        return 'clicked';
      })()
    `);
    await sleep(700);

    const opened = JSON.parse(await cdp.eval(`JSON.stringify(window.__opened ?? [])`));
    const url = opened[0] ?? "";
    check(
      "Listen opens the receiver already tuned",
      /^http:\/\/test-one\.example:8073\/\?f=14200usbz10(&sp)?$/.test(url),
      url,
    );

    // ----------------------------------------- the logo returns to the start
    await cdp.eval(`
      (() => {
        const link = document.querySelector('header a.brand');
        if (link) link.click();
        return true;
      })()
    `);
    await waitFor(cdp, `document.querySelector('#hero-heading') !== null`, 20_000);
    const backHome = await cdp.eval(`(() => {
      return JSON.stringify({
        hero: document.querySelector('#hero-heading')?.textContent?.trim() ?? null,
        selection: document.querySelector('#selection-heading') === null,
        path: location.pathname,
      });
    })()`);
    const backHomeData = JSON.parse(backHome);
    check(
      "the logo brings the visitor back to the start of the journey",
      backHomeData.hero !== null && backHomeData.selection === true,
      JSON.stringify(backHomeData),
    );

    // ------------------------------------------- an empty search does nothing
    await cdp.eval(`
      (() => {
        const input = document.querySelector('#search-input');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, '   ');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.closest('form').requestSubmit();
        return true;
      })()
    `);
    await sleep(700);
    const emptySearch = await cdp.eval(
      `document.querySelector('.notice-warning .notice-title')?.textContent?.trim() ?? ''`,
    );
    check(
      "an empty search is not treated as a request we did not understand",
      !emptySearch.includes("did not understand"),
      emptySearch || "(no warning shown)",
    );

    // ------------------------------------------------------ search: nonsense
    await cdp.eval(`
      (() => {
        const input = document.querySelector('#search-input');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'make me a sandwich');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.closest('form').requestSubmit();
        return true;
      })()
    `);
    await sleep(800);

    const nonsense = await cdp.eval(
      `document.querySelector('.notice-warning .notice-title')?.textContent?.trim() ?? ''`,
    );
    check(
      "a request we do not understand is not turned into a choice",
      nonsense.includes("did not understand"),
      nonsense,
    );

    const noSelection = await cdp.eval(`document.querySelector('#selection-heading') === null`);
    check("no receiver list is shown for a request we did not understand", noSelection === true);

    // ------------------------------------------------------ search: a band
    await cdp.eval(`
      (() => {
        const input = document.querySelector('#search-input');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, '20 metres');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.closest('form').requestSubmit();
        return true;
      })()
    `);
    await sleep(900);
    const afterBand = await cdp.eval(
      `document.querySelector('#selection-heading')?.textContent?.trim() ?? ''`,
    );
    check("a band written in words is understood", afterBand.includes("20 m"), afterBand);

    // ------------------------------------------ search: a frequency, no mode
    await cdp.eval(`
      (() => {
        const input = document.querySelector('#search-input');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, '5.9 MHz');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.closest('form').requestSubmit();
        return true;
      })()
    `);
    await sleep(900);
    const modePrompt = await cdp.eval(
      `document.querySelector('.notice-info .notice-title')?.textContent?.trim() ?? ''`,
    );
    check("a frequency without a mode asks which mode to use", modePrompt.includes("mode"), modePrompt);

    await cdp.eval(`
      (() => {
        const button = [...document.querySelectorAll('.chip-button')].find((b) => b.textContent.trim() === 'AM');
        if (!button) return 'NO BUTTON';
        button.click();
        return 'clicked';
      })()
    `);
    await sleep(900);
    const afterMode = await cdp.eval(
      `document.querySelector('section[aria-labelledby="selection-heading"] .chip-row')?.textContent?.replace(/\\s+/g,' ').trim() ?? ''`,
    );
    check(
      "the chosen mode is used",
      afterMode.includes("5.900 MHz") && afterMode.includes("AM"),
      afterMode.slice(0, 80),
    );

    // ------------------------------------------------ a request for quiet
    await cdp.eval(`
      (() => {
        const input = document.querySelector('#search-input');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'a quiet receiver');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.closest('form').requestSubmit();
        return true;
      })()
    `);
    await sleep(900);
    const quietChips = await cdp.eval(
      `document.querySelector('section[aria-labelledby="selection-heading"] .chip-row')?.textContent?.replace(/\\s+/g,' ').trim() ?? ''`,
    );
    check(
      "a request for a quiet receiver is understood and shown",
      quietChips.includes("quiet receivers"),
      quietChips.slice(0, 90),
    );

    const quietNote = await cdp.eval(
      `document.querySelector('.notice-info .notice-body')?.textContent?.replace(/\\s+/g,' ').trim() ?? ''`,
    );
    check(
      "the visitor is told which band we chose for them",
      /did not name a band/i.test(quietNote),
      quietNote.slice(0, 90),
    );

    // -------------------------------------------------- the directory is down
    directoryMode = "fail";
    await cdp.send("Page.navigate", { url: BASE });
    await waitFor(cdp, `document.querySelector('.notice-error, .notice-warning') !== null`, 30_000);

    const outage = await cdp.eval(
      `document.querySelector('.notice-error .notice-title, .notice-warning .notice-title')?.textContent?.trim() ?? ''`,
    );
    check(
      "a directory that is down is never mistaken for an empty result",
      outage.includes("could not reach") || outage.includes("newer list") || outage.includes("saved copy"),
      outage,
    );

    // The copy in the browser must still be usable while the directory is down.
    await cdp.eval(`
      (() => {
        const card = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('20 m amateur band'));
        const button = card ? [...card.querySelectorAll('button')].find((b) => b.textContent.includes('Find a receiver')) : null;
        if (!button) return 'NO BUTTON';
        button.click();
        return 'clicked';
      })()
    `);
    await waitFor(cdp, `document.querySelectorAll('.receiver').length > 0`, 15_000);
    const outageRows = await cdp.eval(`document.querySelectorAll('.receiver').length`);
    check("the saved copy is still usable while the directory is down", outageRows >= 1, `${outageRows} rows`);

    // --------------------- the directory is down, and no copy in the browser
    await cdp.eval(`window.localStorage.clear(); true`);
    await cdp.send("Page.navigate", { url: BASE });
    await waitFor(cdp, `document.querySelector('.notice-warning') !== null`, 30_000);

    const savedCopy = await cdp.eval(
      `document.querySelector('.notice-warning .notice-title')?.textContent?.trim() ?? ''`,
    );
    check(
      "without a copy in the browser, the one shipped with the app is used",
      savedCopy.includes("saved copy"),
      savedCopy,
    );

    const savedCopyBody = await cdp.eval(
      `document.querySelector('.notice-warning .notice-body')?.textContent?.replace(/\\s+/g,' ').trim() ?? ''`,
    );
    check(
      "the saved copy is shown with the date it was made, and is not passed off as live",
      /2026/.test(savedCopyBody) && /could not be reached/i.test(savedCopyBody),
      savedCopyBody.slice(0, 120),
    );

    const savedCopyRows = await cdp.eval(`
      (() => {
        const card = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('20 m amateur band'));
        const button = card ? [...card.querySelectorAll('button')].find((b) => b.textContent.includes('Find a receiver')) : null;
        if (button) button.click();
        return true;
      })()
    `);
    void savedCopyRows;
    await waitFor(cdp, `document.querySelectorAll('.receiver').length > 0`, 15_000);
    const savedCopyReceiverCount = await cdp.eval(`document.querySelectorAll('.receiver').length`);
    check(
      "the shipped copy still gives the visitor real receiver choices",
      savedCopyReceiverCount >= 1,
      `${savedCopyReceiverCount} receivers`,
    );

    // ------------- the directory is down, and there is no copy at all
    snapshotMode = "missing";
    await cdp.eval(`window.localStorage.clear(); true`);
    await cdp.send("Page.navigate", { url: BASE });
    await waitFor(cdp, `document.querySelector('.notice-error') !== null`, 30_000);

    const noCache = await cdp.eval(
      `document.querySelector('.notice-error .notice-title')?.textContent?.trim() ?? ''`,
    );
    check("without any copy the failure is stated plainly", noCache.includes("could not reach"), noCache);

    const noCacheBody = await cdp.eval(
      `document.querySelector('.notice-error .notice-body')?.textContent?.replace(/\\s+/g,' ').trim() ?? ''`,
    );
    check(
      "the failure names what was tried and what to do about it",
      noCacheBody.includes("cdn.aethersdr.com") && noCacheBody.includes("content blocker"),
      noCacheBody.slice(0, 140),
    );

    const noCacheRows = await cdp.eval(`document.querySelectorAll('.receiver').length`);
    check("without any copy there are no receivers to show", noCacheRows === 0, `${noCacheRows} rows`);

    const retry = await cdp.eval(
      `[...document.querySelectorAll('button')].some((b) => b.textContent.includes('Try again'))`,
    );
    check("the visitor is offered another try", retry === true);

    snapshotMode = "ok";

    // -------------------------------------------------- more receivers
    // Start from a clean copy in the browser, so the list on screen is the
    // one the directory is serving now.
    directoryPayload = MANY_FIXTURE;
    directoryMode = "ok";
    await cdp.send("Page.navigate", { url: BASE });
    await waitFor(cdp, `document.querySelectorAll('.card').length > 0`, 30_000);
    await cdp.eval(`window.localStorage.clear(); true`);
    await cdp.send("Page.navigate", { url: BASE });
    await waitFor(cdp, `document.querySelectorAll('.card').length > 0`, 30_000);

    await cdp.eval(`
      (() => {
        const card = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('20 m amateur band'));
        const button = card ? [...card.querySelectorAll('button')].find((b) => b.textContent.includes('Find a receiver')) : null;
        if (button) button.click();
        return true;
      })()
    `);
    await waitFor(
      cdp,
      `[...document.querySelectorAll('p.muted.small')].some((p) => p.textContent.includes('Showing 10 of 14'))`,
      20_000,
    );

    const firstPage = await cdp.eval(`(() => {
      const rows = [...document.querySelectorAll('.receiver')];
      const more = [...document.querySelectorAll('button')].find((b) => /more receivers/.test(b.textContent));
      const counts = [...document.querySelectorAll('p.muted.small')].map((p) => p.textContent.replace(/\\s+/g, ' ').trim());
      return JSON.stringify({
        rows: rows.length,
        moreButton: more ? more.textContent.replace(/\\s+/g, ' ').trim() : null,
        counts,
        sortOptions: [...document.querySelectorAll('#sort-receivers option')].map((o) => o.textContent.trim()),
        firstName: rows[0] ? rows[0].querySelector('.receiver-name').textContent.trim() : null,
        firstNames: rows.slice(0, 3).map((r) => r.querySelector('.receiver-name').textContent.trim()),
      });
    })()`);
    const firstPageData = JSON.parse(firstPage);
    check("ten receivers are shown at first", firstPageData.rows === 10, `${firstPageData.rows} rows`);
    check(
      "the page says how many are shown out of how many there are",
      firstPageData.counts.some((line) => line.includes("Showing 10 of 14")),
      firstPageData.counts.find((line) => line.includes("Showing")) ?? "",
    );
    check(
      "a button offers the next group of receivers",
      firstPageData.moreButton === "Show 4 more receivers",
      firstPageData.moreButton,
    );
    check(
      "the orderings are offered, with the best match first",
      firstPageData.sortOptions[0] === "Best matches" && firstPageData.sortOptions.length === 4,
      firstPageData.sortOptions.join(", "),
    );

    // Reveal the rest. The receivers we already asked about must not be
    // asked a second time.
    const askedBefore = new Set(statusRequests);
    const statusMark = statusRequests.length;
    await cdp.eval(`
      (() => {
        const more = [...document.querySelectorAll('button')].find((b) => /more receivers/.test(b.textContent));
        if (more) more.click();
        return true;
      })()
    `);
    await waitFor(
      cdp,
      `[...document.querySelectorAll('p.muted.small')].some((p) => p.textContent.includes('Showing all 14'))`,
      15_000,
    );

    const allRows = await cdp.eval(`(() => {
      const rows = [...document.querySelectorAll('.receiver')];
      const more = [...document.querySelectorAll('button')].find((b) => /more receivers/.test(b.textContent));
      const counts = [...document.querySelectorAll('p.muted.small')].map((p) => p.textContent.replace(/\\s+/g, ' ').trim());
      return JSON.stringify({
        rows: rows.length,
        moreButton: more ? more.textContent.trim() : null,
        counts,
        names: rows.map((r) => r.querySelector('.receiver-name').textContent.trim()),
      });
    })()`);
    const allRowsData = JSON.parse(allRows);
    check("the next group is revealed", allRowsData.rows === 14, `${allRowsData.rows} rows`);
    check(
      "the count follows the results",
      allRowsData.counts.some((line) => line.includes("Showing all 14")),
      allRowsData.counts.find((line) => line.includes("Showing")) ?? "",
    );
    check(
      "the button is gone once everything is shown",
      allRowsData.moreButton === null,
      String(allRowsData.moreButton),
    );
    check(
      "the earlier receivers keep their place",
      allRowsData.names[0] === firstPageData.firstName,
      `${firstPageData.firstName} then ${allRowsData.names[0]}`,
    );

    // Revealing more receivers must not make us ask the same receiver again.
    const repeated = statusRequests
      .slice(statusMark)
      .filter((url) => askedBefore.has(url));
    check(
      "revealing more receivers does not ask a receiver for its status twice",
      repeated.length === 0,
      repeated.slice(0, 3).join(", ") ||
        `${statusRequests.length - statusMark} new status requests, none of them a repeat`,
    );

    // A receiver below the first group still opens its own address.
    await cdp.eval(`
      window.__opened = [];
      window.open = (url) => { window.__opened.push(url); return null; };
      true
    `);
    await cdp.eval(`
      (() => {
        const rows = [...document.querySelectorAll('.receiver')];
        const row = rows[11];
        if (!row) return 'NO ROW';
        const button = row.querySelector('button');
        if (!button) return 'NO BUTTON';
        button.click();
        return 'clicked';
      })()
    `);
    await sleep(500);
    const deepUrl = JSON.parse(await cdp.eval(`JSON.stringify(window.__opened ?? [])`))[0] ?? "";
    check(
      "a receiver further down the list opens its own address",
      deepUrl.startsWith("http://many-12.example:8073/?f=14200usbz10"),
      deepUrl,
    );

    // The orderings really reorder the list.
    await cdp.eval(`
      (() => {
        const select = document.getElementById('sort-receivers');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
        setter.call(select, 'users');
        select.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()
    `);
    await sleep(600);
    const resorted = await cdp.eval(
      `[...document.querySelectorAll('.receiver-name')].map((n) => n.textContent.trim()).slice(0, 3).join(' | ')`,
    );
    check(
      "choosing an ordering changes the order of the list",
      resorted !== firstPageData.firstNames.join(" | "),
      `${firstPageData.firstNames.join(" | ")} then ${resorted}`,
    );

    directoryPayload = FIXTURE;

    // ------------------------------------------------------------- mobile
    directoryMode = "ok";
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await cdp.send("Page.navigate", { url: BASE });
    await waitFor(cdp, `document.querySelectorAll('.card').length > 0`, 30_000);

    const overflow = await cdp.eval(
      `document.documentElement.scrollWidth - document.documentElement.clientWidth`,
    );
    check("there is no sideways scrolling on a phone", overflow <= 1, `${overflow}px`);

    const tapSize = await cdp.eval(
      `(() => {
        const button = document.querySelector('.card .btn');
        if (!button) return 0;
        const rect = button.getBoundingClientRect();
        return Math.round(rect.height);
      })()`,
    );
    check("the buttons are big enough to press", tapSize >= 40, `${tapSize}px tall`);

    // ---------------------------------------- the Numbers & Mystery collection
    await cdp.send("Page.navigate", { url: BASE });
    await waitFor(cdp, `document.querySelector('#collection-heading') !== null`, 30_000);

    const collectionEntry = JSON.parse(
      await cdp.eval(`(() => JSON.stringify({
        heading: document.querySelector('#collection-heading')?.textContent?.trim() ?? null,
        button: [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Open Numbers & Mystery')),
        nav: document.querySelector('.site-nav a')?.textContent?.trim() ?? null,
      }))()`),
    );
    check(
      "the start of the journey offers the Numbers & Mystery collection",
      collectionEntry.heading === "Numbers & Mystery" && collectionEntry.button === true,
      JSON.stringify(collectionEntry),
    );
    check(
      "the collection is also reachable from the header",
      collectionEntry.nav === "Numbers & Mystery",
      String(collectionEntry.nav),
    );

    await cdp.eval(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Open Numbers & Mystery'));
      if (!button) return 'NO BUTTON';
      button.click();
      return 'clicked';
    })()`);
    await waitFor(cdp, `document.querySelector('#numbers-heading') !== null`, 15_000);

    const collection = JSON.parse(
      await cdp.eval(`(() => JSON.stringify({
        heading: document.querySelector('#numbers-heading')?.textContent?.trim() ?? null,
        hash: location.hash,
        cards: [...document.querySelectorAll('.card-station')].map((card) => ({
          id: card.getAttribute('data-station'),
          title: card.querySelector('.card-title')?.textContent?.trim() ?? '',
          hasTune: [...card.querySelectorAll('.card-actions button')].some((b) => b.textContent.trim().startsWith('Tune In')),
          hasDetails: [...card.querySelectorAll('.card-actions button')].some((b) => b.textContent.trim().startsWith('Details')),
          frequency: card.querySelector('.station-frequency')?.textContent?.replace(/\\s+/g, ' ').trim() ?? '',
          next: card.querySelector('.station-next')?.textContent?.replace(/\\s+/g, ' ').trim() ?? '',
        })),
      }))()`),
    );

    check(
      "the collection opens as a page of its own",
      collection.heading === "Numbers & Mystery" && collection.hash === "#numbers",
      `${collection.heading} ${collection.hash}`,
    );
    check(
      "all five stations are in the collection",
      collection.cards.length === 5,
      collection.cards.map((card) => card.id).join(", "),
    );
    for (const id of ["buzzer", "v32", "e11", "v13", "m12"]) {
      check(
        `the ${id} station has a card of its own`,
        collection.cards.some((card) => card.id === id),
        collection.cards.map((card) => card.id).join(", "),
      );
    }
    check(
      "every station can be tuned in and read about",
      collection.cards.every((card) => card.hasTune && card.hasDetails),
      collection.cards.map((card) => `${card.id}:${card.hasTune}/${card.hasDetails}`).join(", "),
    );
    check(
      "the Buzzer is offered at its permanent frequency",
      (collection.cards.find((card) => card.id === "buzzer")?.frequency ?? "").includes("4.625 MHz"),
      collection.cards.find((card) => card.id === "buzzer")?.frequency ?? "",
    );
    check(
      "a scheduled station says when it next transmits",
      (collection.cards.find((card) => card.id === "e11")?.next ?? "").includes("Next transmission"),
      collection.cards.find((card) => card.id === "e11")?.next ?? "",
    );

    // ---------------------------------------------------- the details of V32
    await cdp.eval(`(() => {
      const card = document.querySelector('[data-station="v32"]');
      const button = [...card.querySelectorAll('.card-actions button')].find((b) => b.textContent.includes('Details'));
      if (!button) return 'NO BUTTON';
      button.click();
      return 'clicked';
    })()`);
    await waitFor(cdp, `document.querySelector('#station-heading') !== null`, 15_000);

    const detail = JSON.parse(
      await cdp.eval(`(() => JSON.stringify({
        heading: document.querySelector('#station-heading')?.textContent?.trim() ?? null,
        hash: location.hash,
        blocks: [...document.querySelectorAll('.detail-block h2')].map((h) => h.textContent.trim()),
        transmissions: document.querySelectorAll('.transmission').length,
        localTimes: [...document.querySelectorAll('.transmission-time')].map((t) => t.textContent.trim()),
        utcTimes: [...document.querySelectorAll('.transmission-utc')].map((t) => t.textContent.trim()),
        sources: [...document.querySelectorAll('.fact-list a')].map((a) => a.href),
      }))()`),
    );
    check(
      "the details of V32 open",
      (detail.heading ?? "").includes("V32") && detail.hash === "#station/v32",
      `${detail.heading} ${detail.hash}`,
    );
    check(
      "the details keep fact and theory apart",
      detail.blocks.includes("What is established") &&
        detail.blocks.includes("What Priyom reports") &&
        detail.blocks.includes("Theory, not fact"),
      detail.blocks.join(" | "),
    );
    check(
      "the schedule is shown in the visitor's own time, with UTC alongside",
      detail.transmissions > 0 &&
        detail.localTimes.every((time) => /\d{1,2}:\d{2}/.test(time)) &&
        detail.utcTimes.every((time) => time.endsWith("UTC")),
      `${detail.localTimes[0] ?? ""} / ${detail.utcTimes[0] ?? ""}`,
    );
    check(
      "the sources are given",
      detail.sources.some((href) => href.includes("priyom.org")),
      detail.sources.join(", "),
    );

    // -------------------------------------------------- Tune In, from V32
    await cdp.eval(`
      window.__opened = [];
      window.open = (url) => { window.__opened.push(url); return null; };
      true
    `);
    await cdp.eval(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('Tune In'));
      if (!button) return 'NO BUTTON';
      button.click();
      return 'clicked';
    })()`);
    await waitFor(cdp, `document.querySelector('#selection-heading') !== null`, 15_000);

    const v32Selection = JSON.parse(
      await cdp.eval(`(() => JSON.stringify({
        heading: document.querySelector('#selection-heading')?.textContent?.trim() ?? null,
        hash: location.hash,
        chips: [...document.querySelectorAll('section[aria-labelledby="selection-heading"] .chip-row .chip')].map((c) => c.textContent.trim()),
      }))()`),
    );
    check(
      "Tune In opens the receiver list for V32",
      (v32Selection.heading ?? "").includes("V32") && v32Selection.hash === "#listen/v32/7910/usb",
      `${v32Selection.heading} ${v32Selection.hash}`,
    );
    check(
      "the frequency and mode of V32 are shown",
      v32Selection.chips.includes("7.910 MHz") && v32Selection.chips.includes("USB"),
      v32Selection.chips.join(" | "),
    );

    await waitFor(cdp, `document.querySelectorAll('.receiver').length > 0`, 15_000);
    await cdp.eval(`(() => {
      const row = document.querySelector('.receiver');
      const button = row ? row.querySelector('button') : null;
      if (!button) return 'NO BUTTON';
      button.click();
      return 'clicked';
    })()`);
    await sleep(700);
    const openedV32 = JSON.parse(await cdp.eval(`JSON.stringify(window.__opened ?? [])`));
    check(
      "the receiver opens tuned to 7910 kHz USB",
      /^http:\/\/test-one\.example:8073\/\?f=7910usbz11(&sp)?$/.test(openedV32[0] ?? ""),
      openedV32[0] ?? "",
    );

    // ------------------------------------------------- back to the collection
    await cdp.eval(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Back to Numbers & Mystery'));
      if (!button) return 'NO BUTTON';
      button.click();
      return 'clicked';
    })()`);
    await waitFor(cdp, `document.querySelector('#numbers-heading') !== null`, 15_000);
    const backToCollection = JSON.parse(
      await cdp.eval(`(() => JSON.stringify({
        hash: location.hash,
        cards: document.querySelectorAll('.card-station').length,
      }))()`),
    );
    check(
      "the visitor can go back to the collection",
      backToCollection.hash === "#numbers" && backToCollection.cards === 5,
      JSON.stringify(backToCollection),
    );

    // ------------------------------------------- tune in to one of the cards
    /**
     * Press Tune In on a card, then press Listen on the first receiver,
     * and report the address that was opened.
     */
    async function tuneInThrough(stationId) {
      await cdp.eval(`(() => {
        const card = document.querySelector('[data-station="${stationId}"]');
        if (!card) return 'NO CARD';
        const button = [...card.querySelectorAll('.card-actions button')].find((b) => b.textContent.trim().startsWith('Tune In'));
        if (!button) return 'NO BUTTON';
        button.click();
        return 'clicked';
      })()`);
      await waitFor(cdp, `document.querySelector('#selection-heading') !== null`, 15_000);

      const state = JSON.parse(
        await cdp.eval(`(() => JSON.stringify({
          hash: location.hash,
          chips: [...document.querySelectorAll('section[aria-labelledby="selection-heading"] .chip-row .chip')].map((c) => c.textContent.trim()),
        }))()`),
      );

      await cdp.eval(`
        window.__opened = [];
        window.open = (url) => { window.__opened.push(url); return null; };
        true
      `);
      await waitFor(cdp, `document.querySelectorAll('.receiver').length > 0`, 15_000);
      await cdp.eval(`(() => {
        const row = document.querySelector('.receiver');
        const button = row ? row.querySelector('button') : null;
        if (!button) return 'NO BUTTON';
        button.click();
        return 'clicked';
      })()`);
      await sleep(700);
      const opened = JSON.parse(await cdp.eval(`JSON.stringify(window.__opened ?? [])`));

      // Back to the collection for the next station.
      await cdp.eval(`(() => {
        const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Back to Numbers & Mystery'));
        if (!button) return 'NO BUTTON';
        button.click();
        return 'clicked';
      })()`);
      await waitFor(cdp, `document.querySelector('#numbers-heading') !== null`, 15_000);

      return { ...state, opened: opened[0] ?? "" };
    }

    const buzzer = await tuneInThrough("buzzer");
    check(
      "The Buzzer opens the receiver list at 4625 kHz USB",
      buzzer.hash === "#listen/buzzer/4625/usb" &&
        buzzer.chips.includes("4.625 MHz") &&
        buzzer.chips.includes("USB"),
      `${buzzer.hash} ${buzzer.chips.join(" | ")}`,
    );
    check(
      "the receiver opens tuned to 4625 kHz USB",
      /^http:\/\/test-one\.example:8073\/\?f=4625usbz11(&sp)?$/.test(buzzer.opened),
      buzzer.opened,
    );

    const e11 = await tuneInThrough("e11");
    check(
      "E11 opens the receiver list at its scheduled frequency",
      e11.hash === "#listen/e11/8680/usb" && e11.chips.includes("8.680 MHz"),
      `${e11.hash} ${e11.chips.join(" | ")}`,
    );
    check(
      "the receiver opens tuned to the scheduled 8680 kHz USB",
      /^http:\/\/test-one\.example:8073\/\?f=8680usbz11(&sp)?$/.test(e11.opened),
      e11.opened,
    );

    const m12 = await tuneInThrough("m12");
    check(
      "M12 opens the receiver list at its scheduled frequency, in Morse code",
      m12.hash === "#listen/m12/12135/cw" &&
        m12.chips.includes("12.135 MHz") &&
        m12.chips.includes("CW"),
      `${m12.hash} ${m12.chips.join(" | ")}`,
    );
    check(
      "the receiver opens tuned to the scheduled 12135 kHz CW",
      /^http:\/\/test-one\.example:8073\/\?f=12135cwz11(&sp)?$/.test(m12.opened),
      m12.opened,
    );

    // V13 can be taken two ways, and the visitor chooses.
    await cdp.eval(`(() => {
      const select = document.getElementById('mode-v13');
      if (!select) return 'NO SELECT';
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
      setter.call(select, 'am');
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return 'changed';
    })()`);
    await sleep(600);
    const v13 = await tuneInThrough("v13");
    check(
      "V13 opens the receiver list at its scheduled frequency",
      v13.hash === "#listen/v13/15388/am" && v13.chips.includes("15.388 MHz"),
      `${v13.hash} ${v13.chips.join(" | ")}`,
    );
    check(
      "the receiver opens tuned to the scheduled 15388 kHz AM",
      /^http:\/\/test-one\.example:8073\/\?f=15388amz11(&sp)?$/.test(v13.opened),
      v13.opened,
    );

    // ------------------------------- when no receiver can serve the frequency
    directoryPayload = VHF_ONLY_DIRECTORY;
    await cdp.eval(`window.localStorage.clear(); true`);
    await cdp.send("Page.navigate", { url: BASE });
    await waitFor(cdp, `document.querySelector('#collection-heading') !== null`, 30_000);
    await cdp.eval(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Open Numbers & Mystery'));
      if (!button) return 'NO BUTTON';
      button.click();
      return 'clicked';
    })()`);
    await waitFor(cdp, `document.querySelector('#numbers-heading') !== null`, 15_000);
    await cdp.eval(`(() => {
      const card = document.querySelector('[data-station="buzzer"]');
      const button = [...card.querySelectorAll('.card-actions button')].find((b) => b.textContent.trim().startsWith('Tune In'));
      if (!button) return 'NO BUTTON';
      button.click();
      return 'clicked';
    })()`);
    await waitFor(cdp, `document.querySelector('#selection-heading') !== null`, 15_000);
    await waitFor(cdp, `document.querySelector('.notice-warning') !== null`, 15_000);
    const noReceiver = await cdp.eval(
      `document.querySelector('.notice')?.textContent?.replace(/\\s+/g, ' ').trim() ?? ''`,
    );
    check(
      "it says plainly when no receiver can serve the frequency",
      noReceiver.includes("No receiver to offer") && noReceiver.includes("can serve 4.625 MHz"),
      noReceiver.slice(0, 120),
    );

    directoryPayload = FIXTURE;
    await cdp.eval(`window.localStorage.clear(); true`);
    // Load the document afresh. Changing only the fragment of the address
    // does not fetch the document again, and the application would keep the
    // list of receivers it already had.
    await freshLoad();
    await waitFor(cdp, `document.querySelector('#collection-heading') !== null`, 30_000);

    // ------------------------------- a request of the visitor's own wins
    /**
     * Type a request into the search box and submit it.
     */
    async function search(text) {
      await cdp.eval(`(async () => {
        const input = document.getElementById('search-input');
        if (!input) return 'NO INPUT';
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, ${JSON.stringify(text)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.closest('form').requestSubmit();
        await new Promise((r) => setTimeout(r, 1200));
        return 'submitted';
      })()`);
    }

    /** What the selection screen is showing. */
    async function selectionState() {
      return JSON.parse(
        await cdp.eval(`(() => JSON.stringify({
          hash: location.hash,
          heading: document.querySelector('#selection-heading')?.textContent?.trim() ?? null,
          chips: [...document.querySelectorAll('section[aria-labelledby="selection-heading"] .chip-row .chip')].map((c) => c.textContent.trim()),
          receiverUrl: document.querySelector('.receiver [data-receiver-url]')?.getAttribute('data-receiver-url') ?? null,
        }))()`),
      );
    }

    // A search made while a station from the collection is open must replace
    // it. It used to be ignored, with no error and no change.
    await cdp.send("Page.navigate", { url: `${BASE}/#listen/v32/7910/usb` });
    await waitFor(cdp, `document.querySelector('#selection-heading') !== null`, 20_000);
    const beforeSearch = await selectionState();
    check(
      "a station from the collection can be opened by its address",
      beforeSearch.hash === "#listen/v32/7910/usb" &&
        (beforeSearch.heading ?? "").includes("V32"),
      `${beforeSearch.heading} ${beforeSearch.hash}`,
    );

    await search("40m");
    await waitFor(cdp, `document.querySelectorAll('.receiver').length > 0`, 20_000);
    const afterSearch = await selectionState();
    check(
      "a search replaces a station from the collection",
      (afterSearch.heading ?? "").includes("40 m") &&
        afterSearch.chips.includes("7.200 MHz") &&
        afterSearch.hash === "",
      `${afterSearch.heading} ${afterSearch.chips.slice(0, 2).join(" | ")} ${afterSearch.hash}`,
    );
    check(
      "the receiver now on screen is tuned to the new frequency",
      /[?&]f=7200lsb/.test(afterSearch.receiverUrl ?? ""),
      afterSearch.receiverUrl ?? "",
    );

    // A request that names a station of the collection goes straight to it.
    await freshLoad();
    await waitFor(cdp, `document.querySelector('#hero-heading') !== null`, 30_000);
    await search("the buzzer");
    const buzzerSearch = await selectionState();
    check(
      "a request for a station of the collection tunes straight to it",
      buzzerSearch.hash === "#listen/buzzer/4625/usb" &&
        buzzerSearch.chips.includes("4.625 MHz") &&
        buzzerSearch.chips.includes("USB"),
      `${buzzerSearch.hash} ${buzzerSearch.chips.slice(0, 2).join(" | ")}`,
    );
    check(
      "the receiver is tuned to the frequency the source published",
      /[?&]f=4625usbz/.test(buzzerSearch.receiverUrl ?? ""),
      buzzerSearch.receiverUrl ?? "",
    );

    // A band name has to lead to that band's own frequency.
    await freshLoad();
    await waitFor(cdp, `document.querySelector('#hero-heading') !== null`, 30_000);
    await search("15m");
    const fifteenMetres = await selectionState();
    check(
      "a band name leads to that band's own frequency",
      fifteenMetres.chips.includes("21.225 MHz") &&
        fifteenMetres.chips.includes("USB") &&
        /[?&]f=21225usbz/.test(fifteenMetres.receiverUrl ?? ""),
      `${fifteenMetres.heading} ${fifteenMetres.chips.slice(0, 2).join(" | ")} ${fifteenMetres.receiverUrl}`,
    );

    // ---------------------------------------- the way back to the start
    await cdp.send("Page.navigate", { url: `${BASE}/#numbers` });
    await waitFor(cdp, `document.querySelector('#numbers-heading') !== null`, 20_000);
    await cdp.eval(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Back to the start'));
      if (!button) return 'NO BUTTON';
      button.click();
      return 'clicked';
    })()`);
    await waitFor(cdp, `document.querySelector('#hero-heading') !== null`, 15_000);
    const backFromCollection = await cdp.eval(`(() => JSON.stringify({
      hash: location.hash,
      hero: document.querySelector('#hero-heading')?.textContent?.trim() ?? null,
      numbers: document.querySelector('#numbers-heading') === null,
    }))()`);
    check(
      "the collection has a way back to the start",
      backFromCollection.includes('"hero":"What would you like to listen to?"') &&
        backFromCollection.includes('"numbers":true'),
      backFromCollection,
    );

    // ------------------------------------------- the region control
    await freshLoad();
    await waitFor(cdp, `document.querySelector('#hero-heading') !== null`, 30_000);
    await cdp.eval(`(() => {
      const card = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('20 m amateur band'));
      const button = card ? [...card.querySelectorAll('button')].find((b) => b.textContent.includes('Find a receiver')) : null;
      if (button) button.click();
      return true;
    })()`);
    await waitFor(cdp, `document.querySelectorAll('.receiver').length > 0`, 20_000);

    const regionControl = await cdp.eval(`(() => JSON.stringify({
      exists: !!document.getElementById('region-receivers'),
      options: [...(document.getElementById('region-receivers')?.options ?? [])].map((o) => o.textContent.trim()),
      label: document.querySelector('label[for="region-receivers"]')?.textContent?.trim() ?? null,
    }))()`);
    const regionData = JSON.parse(regionControl);
    check(
      "there is a region control beside the orderings",
      regionData.exists === true &&
        regionData.label === "Region" &&
        regionData.options.includes("Europe") &&
        regionData.options.includes("Anywhere"),
      regionControl,
    );

    const beforeRegion = await cdp.eval(`document.querySelectorAll('.receiver').length`);
    await cdp.eval(`(() => {
      const select = document.getElementById('region-receivers');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
      setter.call(select, 'europe');
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await sleep(900);
    const afterRegion = await cdp.eval(`(() => JSON.stringify({
      rows: document.querySelectorAll('.receiver').length,
      names: [...document.querySelectorAll('.receiver-name')].map((n) => n.textContent.trim()).join(' | '),
      chip: [...document.querySelectorAll('section[aria-labelledby="selection-heading"] .chip-row .chip')].map((c) => c.textContent.trim()).join(' | '),
    }))()`);
    const regionAfter = JSON.parse(afterRegion);
    check(
      "choosing a region narrows the list to that region",
      regionAfter.rows < beforeRegion &&
        regionAfter.names.includes("Testville Amateur Radio Club") &&
        !regionAfter.names.includes("VHF Only Receiver"),
      `${beforeRegion} rows -> ${regionAfter.rows} rows: ${regionAfter.names}`,
    );
    check(
      "the region on screen is stated",
      regionAfter.chip.includes("Europe"),
      regionAfter.chip,
    );

    // A region nothing is in has to say so plainly.
    await cdp.eval(`(() => {
      const select = document.getElementById('region-receivers');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
      setter.call(select, 'asia');
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await waitFor(cdp, `document.querySelector('.notice-warning') !== null`, 15_000);
    const emptyRegion = await cdp.eval(
      `document.querySelector('.notice')?.textContent?.replace(/\\s+/g, ' ').trim() ?? ''`,
    );
    check(
      "a region with no receivers in it says so plainly",
      emptyRegion.includes("No receiver to offer") && emptyRegion.includes("Asia"),
      emptyRegion.slice(0, 140),
    );

    // --------------------------------- the page announces that it changed
    await cdp.eval(`(() => {
      const select = document.getElementById('region-receivers');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
      setter.call(select, '');
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await sleep(500);
    await cdp.eval(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Choose something else'));
      if (button) button.click();
      return true;
    })()`);
    await waitFor(cdp, `document.querySelector('#collection-heading') !== null`, 15_000);
    await cdp.eval(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Open Numbers & Mystery'));
      if (button) button.click();
      return true;
    })()`);
    await waitFor(cdp, `document.querySelector('#numbers-heading') !== null`, 15_000);
    const pageChanged = await cdp.eval(`(() => JSON.stringify({
      title: document.title,
      focused: document.activeElement?.id ?? null,
    }))()`);
    const changedData = JSON.parse(pageChanged);
    check(
      "the title of the page says where we are",
      changedData.title === "Numbers & Mystery — EasyKiwi",
      changedData.title,
    );
    check(
      "the heading of the new page takes the focus, so the change is announced",
      changedData.focused === "numbers-heading",
      `focus is on ${changedData.focused}`,
    );

    // ------------------------------------------------------- accessibility
    await cdp.send("Emulation.clearDeviceMetricsOverride");
    await freshLoad();
    await waitFor(cdp, `document.querySelectorAll('.card').length > 0`, 30_000);

    const structure = await cdp.eval(`(() => {
      const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
      const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
      const namelessButtons = [...document.querySelectorAll('button')].filter(
        (b) => !(b.textContent || '').trim() && !b.getAttribute('aria-label'),
      ).length;
      const headings = [...document.querySelectorAll('h1,h2,h3,h4')].map((h) => Number(h.tagName[1]));
      let skipped = 0;
      for (let i = 1; i < headings.length; i += 1) {
        if (headings[i] - headings[i - 1] > 1) skipped += 1;
      }
      return JSON.stringify({
        duplicates: [...new Set(duplicates)],
        namelessButtons,
        h1Count: document.querySelectorAll('h1').length,
        skippedLevels: skipped,
        firstHeading: headings[0] ?? null,
      });
    })()`);
    const structureData = JSON.parse(structure);
    check("there are no duplicate element ids", structureData.duplicates.length === 0, structureData.duplicates.join(", "));
    check("every button has a name", structureData.namelessButtons === 0, `${structureData.namelessButtons} nameless`);
    check("the page has one main heading", structureData.h1Count === 1, `${structureData.h1Count} h1`);
    check("the headings are in order", structureData.skippedLevels === 0, `${structureData.skippedLevels} skipped levels`);

    // The search box has to be reachable and usable from the keyboard.
    const keyboard = await cdp.eval(`(async () => {
      const input = document.getElementById('search-input');
      if (!input) return 'NO INPUT';
      input.focus();
      const focused = document.activeElement === input;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, '40m');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.closest('form').requestSubmit();
      await new Promise((r) => setTimeout(r, 900));
      const heading = document.querySelector('#selection-heading');
      return JSON.stringify({ focused, heading: heading ? heading.textContent.trim() : null });
    })()`);
    const keyboardData = JSON.parse(keyboard === "NO INPUT" ? "{}" : keyboard);
    check(
      "the search box can be used from the keyboard",
      keyboardData.focused === true && (keyboardData.heading ?? "").includes("40 m"),
      JSON.stringify(keyboardData),
    );

    // ------------------------------------------------------------- tablet
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 768,
      height: 1024,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await cdp.send("Page.navigate", { url: BASE });
    await waitFor(cdp, `document.querySelectorAll('.card').length > 0`, 30_000);
    const tabletOverflow = await cdp.eval(
      `document.documentElement.scrollWidth - document.documentElement.clientWidth`,
    );
    check("there is no sideways scrolling on a tablet", tabletOverflow <= 1, `${tabletOverflow}px`);

    // ---------------------------------------------------------- console log
    const errors = cdp.events
      .filter(
        (event) =>
          (event.method === "Runtime.consoleAPICalled" &&
            event.params.type === "error") ||
          (event.method === "Log.entryAdded" && event.params.entry.level === "error"),
      )
      .map((event) =>
        event.method === "Log.entryAdded"
          ? String(event.params.entry.text)
          : (event.params.args ?? [])
              .map((arg) => arg.value ?? arg.description)
              .join(" "),
      )
      .filter((text) => !/Failed to load resource/i.test(text));

    check("nothing was logged as an error", errors.length === 0, errors.slice(0, 2).join(" | "));
  } finally {
    chrome.kill("SIGKILL");
    preview.kill("SIGKILL");
  }

  const failed = results.filter((result) => !result.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length === 0 ? 0 : 1);
}

function run(command, args, cwd) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, { cwd, stdio: "inherit" });
    child.on("error", rejectPromise);
    child.on("exit", (code) =>
      code === 0 ? resolvePromise() : rejectPromise(new Error(`${command} exited with ${code}`)),
    );
  });
}

async function waitForServer(url) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  throw new Error(`The preview server never answered at ${url}`);
}

/** Wait until an expression in the page is true. */
async function waitFor(cdp, expression, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await cdp.eval(`Boolean(${expression})`)) return true;
    } catch {
      /* the page may be navigating */
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for: ${expression}`);
}

main().catch((error) => {
  console.error("BROWSER TEST ERROR:", error);
  process.exit(2);
});
