import { describe, expect, it } from "vitest";

import {
  buildTuningParam,
  buildTuningUrl,
  clampZoom,
  MAX_ZOOM,
  parseTuningParam,
  SAFE_MAX_ZOOM,
} from "@/core/kiwiUrl";
import { PRESETS } from "@/core/presets";

const receiver = { url: "http://example.test:8073" };

describe("buildTuningParam", () => {
  it("writes frequency, mode and zoom in the upstream order", () => {
    expect(buildTuningParam({ frequencyKHz: 14200, mode: "usb", zoom: 10 })).toBe("14200usbz10");
  });

  it("rounds the frequency to two decimals", () => {
    expect(buildTuningParam({ frequencyKHz: 14200.456, mode: "am", zoom: 9 })).toBe("14200.46amz9");
  });

  it("refuses a mode that contains the zoom marker", () => {
    expect(() =>
      buildTuningParam({ frequencyKHz: 14200, mode: "z" as never, zoom: 10 }),
    ).toThrow(/zoom marker/);
  });

  it("refuses a frequency that makes no sense", () => {
    expect(() => buildTuningParam({ frequencyKHz: 0, mode: "am", zoom: 9 })).toThrow();
    expect(() => buildTuningParam({ frequencyKHz: Number.NaN, mode: "am", zoom: 9 })).toThrow();
  });
});

describe("clampZoom", () => {
  it("keeps the zoom inside the range the front-end accepts", () => {
    expect(clampZoom(99)).toBe(MAX_ZOOM);
    expect(clampZoom(-4)).toBe(0);
    expect(clampZoom(10.4)).toBe(10);
    expect(clampZoom(Number.NaN)).toBe(0);
  });
});

describe("buildTuningUrl", () => {
  it("builds the address the front-end reads", () => {
    const url = buildTuningUrl(receiver, { frequencyKHz: 14200, mode: "usb", zoom: 10 });
    expect(url).toBe("http://example.test:8073/?f=14200usbz10&sp");
  });

  it("asks for the spectrum view as well", () => {
    const url = buildTuningUrl(receiver, { frequencyKHz: 14200, mode: "usb", zoom: 10 });
    expect(url).toContain("&sp");
  });

  it("can leave the spectrum view out", () => {
    const url = buildTuningUrl(receiver, {
      frequencyKHz: 14200,
      mode: "usb",
      zoom: 10,
      spectrum: false,
    });
    expect(url).toBe("http://example.test:8073/?f=14200usbz10");
  });

  it("adds the extension when one is asked for", () => {
    const url = buildTuningUrl(receiver, {
      frequencyKHz: 14074,
      mode: "usb",
      zoom: 11,
      extension: "ft8",
    });
    expect(url).toContain("ext=ft8");
  });

  it("does not hide the receiver's own controls", () => {
    // "keys=yyy" replays the shortcut that hides the frequency display.
    const url = buildTuningUrl(receiver, { frequencyKHz: 14200, mode: "usb", zoom: 10 });
    expect(url).not.toContain("keys=");
  });

  it("does not double the slash before the query string", () => {
    const url = buildTuningUrl({ url: "http://example.test:8073/" }, {
      frequencyKHz: 7000,
      mode: "lsb",
      zoom: 9,
    });
    expect(url).toBe("http://example.test:8073/?f=7000lsbz9&sp");
  });

  it("refuses an address that is not a receiver", () => {
    expect(() =>
      buildTuningUrl({ url: "example.test" }, { frequencyKHz: 7000, mode: "lsb", zoom: 9 }),
    ).toThrow(/receiver address/);
  });
});

describe("parseTuningParam", () => {
  it("reads back what we wrote", () => {
    const parsed = parseTuningParam("14200usbz10");
    expect(parsed.frequencyKHz).toBe(14200);
    expect(parsed.mode).toBe("usb");
    expect(parsed.zoom).toBe(10);
  });

  it("reads a frequency written with an M suffix, the way the front-end does", () => {
    expect(parseTuningParam("14.2M").frequencyKHz).toBe(14200);
  });

  it("reads a passband", () => {
    const parsed = parseTuningParam("14020/250cwz11");
    expect(parsed.frequencyKHz).toBe(14020);
    expect(parsed.passband).toBe("/250");
    expect(parsed.mode).toBe("cw");
    expect(parsed.zoom).toBe(11);
  });

  it("copes with a value that has no zoom", () => {
    const parsed = parseTuningParam("6000am");
    expect(parsed.frequencyKHz).toBe(6000);
    expect(parsed.mode).toBe("am");
    expect(parsed.zoom).toBeNull();
  });
});

describe("every preset produces an address the front-end reads back", () => {
  it.each(PRESETS.map((preset) => [preset.id, preset] as const))(
    "preset %s round-trips",
    (_id, preset) => {
      const url = buildTuningUrl(receiver, {
        frequencyKHz: preset.frequencyKHz,
        mode: preset.mode,
        zoom: preset.zoom,
        extension: preset.extension,
      });

      const value = new URL(url).searchParams.get("f")!;
      const parsed = parseTuningParam(value);

      expect(parsed.frequencyKHz).toBe(preset.frequencyKHz);
      expect(parsed.mode).toBe(preset.mode);
      expect(parsed.zoom).toBe(preset.zoom);
      expect(parsed.passband).toBeNull();
    },
  );

  it("never asks for a zoom a receiver might refuse", () => {
    for (const preset of PRESETS) {
      expect(preset.zoom).toBeLessThanOrEqual(SAFE_MAX_ZOOM);
      expect(preset.zoom).toBeGreaterThanOrEqual(0);
    }
  });
});
