/**
 * Refresh the copy of the receiver list that ships with the application.
 *
 *   npm run refresh:snapshot
 *
 * The copy lives in `public/receivers.snapshot.json` and is used when the live
 * list cannot be reached - a content blocker, a privacy browser, a filtered
 * network. It is only ever written from a directory that was downloaded and
 * validated: a failed, empty or malformed download leaves the existing copy
 * exactly as it was.
 */

import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { fetchDirectory } from "../src/core/directory";
import { buildSnapshot, SNAPSHOT_FILE } from "../src/core/snapshot";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const TARGET = resolve(ROOT, "public", SNAPSHOT_FILE);

async function main(): Promise<void> {
  console.log("Refreshing the saved copy of the receiver list...\n");

  let download;
  try {
    download = await fetchDirectory();
  } catch (error) {
    console.error(
      "FAIL  the live list could not be downloaded, so the saved copy was left untouched.",
    );
    console.error(
      error instanceof Error ? `      ${error.message}` : "      unknown error",
    );
    process.exitCode = 1;
    return;
  }

  const snapshot = buildSnapshot(download.payload, download.receivedAt);
  if (!snapshot) {
    console.error(
      "FAIL  the downloaded list was empty or unusable, so the saved copy was left untouched.",
    );
    process.exitCode = 1;
    return;
  }

  mkdirSync(dirname(TARGET), { recursive: true });

  // Write to a temporary file first, so an interrupted run can never leave a
  // half-written snapshot behind.
  const temporary = `${TARGET}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(snapshot)}\n`, "utf8");
  renameSync(temporary, TARGET);

  const kilobytes = (JSON.stringify(snapshot).length / 1024).toFixed(0);
  console.log(`PASS  wrote public/${SNAPSHOT_FILE}`);
  console.log(`      ${snapshot.receiverCount} receivers, ${kilobytes} kB`);
  console.log(`      generated ${snapshot.generatedAt}`);
  console.log(`      taken from ${snapshot.source}`);
  console.log(
    `\nThe saved copy is a fallback only. The application always tries the live list first.`,
  );
}

await main();
