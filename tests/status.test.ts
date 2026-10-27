import { describe, expect, it } from "vitest";

import { normalizeReceiver } from "@/core/normalize";
import {
  apiPermitted,
  availabilityOf,
  parseStatusText,
  toLiveStatus,
} from "@/core/status";

const receiver = normalizeReceiver({
  url: "http://example.test:8073",
  users: 1,
  users_max: 4,
  ext_api: 4,
  status: "active",
  bands: [0, 30_000_000],
})!;

describe("parseStatusText", () => {
  it("reads the key=value document", () => {
    const fields = parseStatusText(
      ["status=active", "offline=no", "users=1", "users_max=4", "snr=44,41"].join("\n"),
    );
    expect(fields.status).toBe("active");
    expect(fields.users).toBe("1");
    expect(fields.snr).toBe("44,41");
  });

  it("ignores lines that are not fields", () => {
    const fields = parseStatusText("nonsense\n=novalue\nname=Somewhere\n");
    expect(fields.nonsense).toBeUndefined();
    expect(fields[""]).toBeUndefined();
    expect(fields.name).toBe("Somewhere");
  });
});

describe("toLiveStatus", () => {
  it("reads the values the interface shows", () => {
    const status = toLiveStatus("x", {
      status: "active",
      offline: "no",
      users: "2",
      users_max: "4",
      snr: "38,33",
      ant_connected: "1",
      uptime: "651247",
      ext_api: "4",
    });

    expect(status.online).toBe(true);
    expect(status.users).toBe(2);
    expect(status.usersMax).toBe(4);
    expect(status.freeSlots).toBe(2);
    expect(status.snrDb).toBe(38);
    expect(status.antennaConnected).toBe(true);
    expect(status.uptimeSeconds).toBe(651247);
    expect(status.extApi).toBe(4);
  });

  it("marks a receiver that says it is offline", () => {
    expect(toLiveStatus("x", { status: "active", offline: "yes" }).online).toBe(false);
    expect(toLiveStatus("x", { status: "offline" }).online).toBe(false);
  });

  it("does not guess when the receiver said nothing", () => {
    const status = toLiveStatus("x", {});
    expect(status.online).toBeNull();
    expect(status.users).toBeNull();
    expect(status.snrDb).toBeNull();
  });
});

describe("apiPermitted", () => {
  it("allows a receiver that published an allowance", () => {
    expect(apiPermitted(receiver)).toBe(true);
  });

  it("refuses a receiver that asked for web only", () => {
    expect(apiPermitted({ ...receiver, extApi: 0 })).toBe(false);
  });

  it("refuses a receiver that published no policy at all", () => {
    expect(apiPermitted({ ...receiver, extApi: null })).toBe(false);
  });
});

describe("availabilityOf", () => {
  it("says confirmed when we reached it and it has room", () => {
    const view = availabilityOf(receiver, toLiveStatus("x", { status: "active", users: "1", users_max: "4" }), true);
    expect(view.level).toBe("confirmed");
    expect(view.label).toMatch(/confirmed/i);
  });

  it("says so when it is full", () => {
    const view = availabilityOf(receiver, toLiveStatus("x", { status: "active", users: "4", users_max: "4" }), true);
    expect(view.level).toBe("busy");
  });

  it("says so when it is offline", () => {
    const view = availabilityOf(receiver, toLiveStatus("x", { status: "offline" }), true);
    expect(view.level).toBe("offline");
  });

  it("does not claim more than the directory says", () => {
    const view = availabilityOf(receiver, null, false);
    expect(view.level).toBe("reported-online");
    expect(view.detail).toMatch(/did not check/i);
  });

  it("says the status could not be confirmed when the check failed", () => {
    const view = availabilityOf(receiver, null, true);
    expect(view.level).toBe("unverified");
    expect(view.detail).toMatch(/could not/i);
  });

  it("only claims a listing when the directory said nothing else", () => {
    const quiet = { ...receiver, directoryState: "unknown" as const };
    const view = availabilityOf(quiet, null, false);
    expect(view.level).toBe("listed");
  });
});
