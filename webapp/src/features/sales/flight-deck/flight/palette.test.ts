// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.


import { describe, expect, it } from "vitest";
import { DEFAULT_THEME_KEY, resolveTheme, THEME_OPTIONS } from "@config/themeConfig";
import { flightColors, mix, over, parseColor, toHex, type FlightColors } from "./palette";

const CHOREO_LIGHT = { primary: { main: "#FF4600" }, info: { main: "#0B1633" }, background: { default: "#F4F6FA", paper: "#ffffffc5" }, text: { primary: "#0B1633", secondary: "#5A6072" }, divider: "#D7DBE4" };

describe("reading a colour", () => {
  it("reads hex, hex with alpha and rgba", () => {
    expect(parseColor("#fff")).toEqual([255, 255, 255, 1]);
    expect(parseColor("#FF4600")).toEqual([255, 70, 0, 1]);
    expect(parseColor("#ffffffc5")?.[3]).toBeCloseTo(0.773, 2);
    expect(parseColor("rgba(0, 0, 0, 0.87)")).toEqual([0, 0, 0, 0.87]);
    expect(parseColor("rgb(10 20 30)")).toEqual([10, 20, 30, 1]);
  });

  it("gives null for anything else", () => {
    expect(parseColor("red")).toBeNull();
    expect(parseColor(undefined)).toBeNull();
    expect(parseColor("var(--x)")).toBeNull();
  });

  it("lays a see-through colour over another, and mixes two", () => {
    expect(toHex(over([0, 0, 0, 0.5], [255, 255, 255, 1]))).toBe("#808080");
    expect(toHex(mix([0, 0, 0, 1], [255, 255, 255, 1], 0.5))).toBe("#808080");
  });
});

describe("the Flight Deck colours", () => {
  it("are the design's own for the default Choreo Labs theme", () => {
    const c = flightColors(CHOREO_LIGHT, "light");
    expect(c.canvas).toBe("#F5F6FA");
    expect(c.panel).toBe("#FFFFFF");
    expect(c.accent).toBe("#FF4600");
    expect(c.blue).toBe("#1F4FFF");
  });

  it("follow another theme's palette", () => {
    const purple = flightColors({ primary: { main: "#646cff" }, info: { main: "#29b6f6" }, background: { default: "#000000", paper: "#000000c5" }, text: { primary: "#efefef", secondary: "#D0D3E2" }, divider: "#ffffff16" }, "dark");
    expect(purple.accent).toBe("#646cff");
    expect(purple.blue).toBe("#646cff");
    expect(purple.ink).toBe("#efefef");
  });

  it("lift a card that would be the page's own colour, so it can be seen", () => {
    const dark = flightColors({ primary: { main: "#646cff" }, background: { default: "#000000", paper: "#000000c5" }, text: { primary: "#efefef" } }, "dark");
    expect(dark.panel).not.toBe(dark.canvas);
    const light = flightColors({ primary: { main: "#D32F00" }, background: { default: "#FFFFFF", paper: "#FFFFFF" }, text: { primary: "#02074B" } }, "light");
    expect(light.panel).toBe("#ffffff");
    expect(light.canvas).not.toBe("#ffffff");
  });

  it("put white text on a strong accent and dark text on a pale one", () => {
    const strong = flightColors({ primary: { main: "#5567d5" }, background: { default: "#F5F5F5", paper: "#FFFFFF" }, text: { primary: "#212121" } }, "light");
    expect(strong.accentInk.toLowerCase()).toBe("#ffffff");
    const pale = flightColors({ primary: { main: "#E0E0E0" }, background: { default: "#121212", paper: "#1E1E1E" }, text: { primary: "#FFFFFF" } }, "dark");
    expect(pale.accentInk.toLowerCase()).not.toBe("#ffffff");
  });

  it("give small text in the theme's colour at least 4.5:1 on the card, keeping the design's own orange", () => {
    const pale = flightColors({ primary: { main: "#FFC107" }, background: { default: "#FFFFFF", paper: "#FFFFFF" }, text: { primary: "#212121" } }, "light");
    expect(pale.blueLabel).not.toBe("#ffc107");
    expect(pale.accentText).toBe(pale.blueLabel);
    const strong = flightColors({ primary: { main: "#1F4FFF" }, background: { default: "#F5F5F5", paper: "#FFFFFF" }, text: { primary: "#212121" } }, "light");
    expect(strong.accentText.toLowerCase()).toBe("#1f4fff");
  });

  it("keep the accent visible on a hero photo, using white when the accent is too dark", () => {
    const grey = flightColors({ primary: { main: "#212121" }, background: { default: "#F5F5F5", paper: "#FFFFFF" }, text: { primary: "#212121" } }, "light");
    expect(grey.heroAccent.toLowerCase()).toBe("#ffffff");
  });

  it("fall back to the design when the palette is missing", () => {
    expect(flightColors(undefined, "dark").panel).toBe("#0E1734");
  });

  it("draws the mark's lower dots blue on the default light theme and white on the default dark one", () => {
    expect(flightColors(CHOREO_LIGHT, "light").mark).toBe("#1F4FFF");
    expect(flightColors(undefined, "dark").mark).toBe("#FFFFFF");
  });

  it("draws the mark's lower dots in the text colour on other themes", () => {
    const c = flightColors({ primary: { main: "#646cff" }, background: { default: "#000000", paper: "#000000c5" }, text: { primary: "#efefef" } }, "dark");
    expect(c.mark).toBe(c.ink);
  });
});

const luminance = (hex: string) => {
  const rgb = parseColor(hex)!;
  const [r, g, b] = rgb.slice(0, 3).map((c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

type PaletteArg = Parameters<typeof flightColors>[0];

describe("the real themes, in light and dark", () => {
  // The design's own orange is set by hand and is the one known exception (white on it is 3.4:1).
  const THE_DESIGN_ORANGE = "#ff4600";
  const cases = THEME_OPTIONS.flatMap(({ key }) => (["light", "dark"] as const).map((scheme) => ({ key, scheme })));

  it.each(cases)("reads well on $key / $scheme", ({ key, scheme }) => {
    const theme = resolveTheme(key) as unknown as { colorSchemes?: Record<string, { palette?: PaletteArg } | undefined>; palette?: PaletteArg };
    const c: FlightColors = flightColors(theme.colorSchemes?.[scheme]?.palette ?? theme.palette, scheme);
    const designOrange = c.accent.toLowerCase() === THE_DESIGN_ORANGE;
    expect(ratio(c.ink, c.panel), "text on a card").toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.ink, c.canvas), "text on the page").toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.muted, c.panel), "grey text on a card").toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.blueLabel, c.panel), "small labels on a card").toBeGreaterThanOrEqual(4.5);
    if (!designOrange) {
      expect(ratio(c.accentText, c.panel), "accent text on a card").toBeGreaterThanOrEqual(4.5);
      expect(ratio(c.accentInk, c.accent), "text on the accent").toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the default theme, read from the theme itself, on the design's own colours", () => {
    expect(DEFAULT_THEME_KEY).toBe("choreoLabs");
    const theme = resolveTheme(DEFAULT_THEME_KEY) as unknown as { colorSchemes?: Record<string, { palette?: PaletteArg } | undefined>; palette?: PaletteArg };
    const light = flightColors(theme.colorSchemes?.light?.palette ?? theme.palette, "light");
    const dark = flightColors(theme.colorSchemes?.dark?.palette ?? theme.palette, "dark");
    expect([light.accent, light.canvas, light.accentInk].map((v) => v.toLowerCase())).toEqual(["#ff4600", "#f5f6fa", "#ffffff"]);
    expect(dark.accent.toLowerCase()).toBe("#ff4600");
    expect(dark.blue.toLowerCase()).toBe("#7fa6ff");
  });
});
