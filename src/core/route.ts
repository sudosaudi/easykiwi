/**
 * Where in the application the visitor is.
 *
 * EasyKiwi is a static page with no server, so the only place a link can
 * point is the fragment of the address: "#numbers", "#station/v32". That
 * means a page can be shared or bookmarked, and the browser's back button
 * works - without pulling in a router.
 *
 * The ordinary journey - pick a preset, see the receivers - stays where it
 * was, in the application's own state. Only the Numbers & Mystery
 * collection has addresses of its own, because it has pages that a visitor
 * may want to come back to.
 */

import { MODES, type Mode } from "./types";

export type Route =
  | { view: "home" }
  | { view: "numbers" }
  | { view: "station"; stationId: string }
  | { view: "listen"; stationId: string; frequencyKHz: number; mode: Mode };

/** The fragment for the Numbers & Mystery collection. */
export const NUMBERS_HASH = "#numbers";

/** Read the current route from an address fragment. */
export function parseRoute(hash: string): Route {
  const clean = hash.replace(/^#/, "").replace(/^\/+/, "").replace(/\/+$/, "");
  if (clean === "") return { view: "home" };

  const parts = clean.split("/").filter((part) => part !== "");

  if (parts[0] === "numbers" && parts.length === 1) {
    return { view: "numbers" };
  }

  if (parts[0] === "station" && parts.length === 2) {
    return { view: "station", stationId: parts[1] ?? "" };
  }

  if (parts[0] === "listen" && parts.length === 4) {
    const frequencyKHz = Number.parseFloat(parts[2] ?? "");
    const mode = (parts[3] ?? "").toLowerCase() as Mode;
    if (Number.isFinite(frequencyKHz) && frequencyKHz > 0 && MODES.includes(mode)) {
      return {
        view: "listen",
        stationId: parts[1] ?? "",
        frequencyKHz,
        mode,
      };
    }
    return { view: "home" };
  }

  return { view: "home" };
}

/** The fragment that a route is written to. */
export function routeHash(route: Route): string {
  switch (route.view) {
    case "home":
      return "";
    case "numbers":
      return NUMBERS_HASH;
    case "station":
      return `#station/${route.stationId}`;
    case "listen":
      return `#listen/${route.stationId}/${route.frequencyKHz}/${route.mode}`;
  }
}
