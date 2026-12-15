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


import { GlobalStyles, useTheme } from "@wso2/oxygen-ui";
import { useLiveScheme } from "@components/charts/useLiveScheme";
import { DEFAULT_THEME_KEY, THEMES } from "@config/themeConfig";

/**
 * The Flight Deck colours. Every Flight Deck page reads these as CSS variables (`FD.panel` and so on), and `FlightVars` sets them from the
 * theme chosen in the top bar, in light or dark, so all eight themes work. The default Choreo Labs theme gets the design's own colours;
 * any other theme gets colours worked out from its palette.
 */
export interface FlightColors {
  canvas: string;
  panel: string;
  panelHover: string;
  line: string;
  lineStrong: string;
  ink: string;
  muted: string;
  accent: string;
  accentHover: string;
  accentInk: string;
  /** The accent as small text on a card: the accent itself, darkened or lightened until it reads at 4.5:1 (the design's own orange is kept as designed). */
  accentText: string;
  accentTint: string;
  /** The accent where it sits on the dark photo of a hero: the accent itself, or white when the accent is too dark to see there. */
  heroAccent: string;
  blue: string;
  blueLabel: string;
  blueTint: string;
  selectedInk: string;
  /** The five lower dots of the Flight Deck mark: blue on the default light theme, white on the default dark one, the text colour on others. */
  mark: string;
  shadow: string;
  shadowLift: string;
}

export const FD = {
  canvas: "var(--fd-canvas)",
  panel: "var(--fd-panel)",
  panelHover: "var(--fd-panel-hover)",
  line: "var(--fd-line)",
  lineStrong: "var(--fd-line-strong)",
  ink: "var(--fd-ink)",
  muted: "var(--fd-muted)",
  accent: "var(--fd-accent)",
  accentHover: "var(--fd-accent-hover)",
  accentInk: "var(--fd-accent-ink)",
  accentText: "var(--fd-accent-text)",
  accentTint: "var(--fd-accent-tint)",
  heroAccent: "var(--fd-hero-accent)",
  blue: "var(--fd-blue)",
  blueLabel: "var(--fd-blue-label)",
  blueTint: "var(--fd-blue-tint)",
  selectedInk: "var(--fd-selected-ink)",
  mark: "var(--fd-mark)",
  shadow: "var(--fd-shadow)",
  shadowLift: "var(--fd-shadow-lift)",
} as const;

type Rgba = [number, number, number, number];

/** A colour as numbers, from "#rgb", "#rrggbb", "#rrggbbaa", "rgb(...)" or "rgba(...)"; null when it isn't one of those. */
export function parseColor(value: unknown): Rgba | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  const hex = v.match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  const fn = v.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i);
  if (fn) {
    const a = fn[4] === undefined ? 1 : fn[4].endsWith("%") ? parseFloat(fn[4]) / 100 : parseFloat(fn[4]);
    return [Number(fn[1]), Number(fn[2]), Number(fn[3]), a];
  }
  return null;
}

const hex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");
export const toHex = ([r, g, b]: Rgba): string => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

/** `top` laid over `base`, as one solid colour. */
export function over(top: Rgba, base: Rgba): Rgba {
  const a = top[3];
  return [top[0] * a + base[0] * (1 - a), top[1] * a + base[1] * (1 - a), top[2] * a + base[2] * (1 - a), 1];
}

/** `amount` (0 to 1) of `b` mixed into `a`. */
export function mix(a: Rgba, b: Rgba, amount: number): Rgba {
  return [a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount, a[2] + (b[2] - a[2]) * amount, 1];
}

function luminance([r, g, b]: Rgba): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

const contrast = (a: Rgba, b: Rgba) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const WHITE: Rgba = [255, 255, 255, 1];
const BLACK: Rgba = [0, 0, 0, 1];
const DARK_INK: Rgba = [11, 22, 51, 1];
const HERO_BASE: Rgba = [20, 24, 40, 1];

const SHADOW_LIGHT = "0 1px 2px rgba(13,26,51,.05), 0 12px 32px rgba(13,26,51,.08)";
const SHADOW_DARK = "0 1px 2px rgba(0,0,0,0.3), 0 14px 36px rgba(0,0,0,0.35)";
const LIFT_LIGHT = "0 2px 4px rgba(11,22,51,.06), 0 20px 44px rgba(11,22,51,.12)";
const LIFT_DARK = "0 2px 4px rgba(0,0,0,.4), 0 20px 44px rgba(0,0,0,.5)";

/** The design's own colours: the default Choreo Labs theme. */
const CHOREO: Record<"light" | "dark", FlightColors> = {
  light: {
    canvas: "#F5F6FA", panel: "#FFFFFF", panelHover: "#EEF3F8", line: "#E3E7F0", lineStrong: "#B7C3D4", ink: "#0B1633", muted: "#5A6072",
    accent: "#FF4600", accentHover: "#E63F00", accentInk: "#FFFFFF", accentText: "#FF4600", accentTint: "#FFEDE5", heroAccent: "#FF4600", blue: "#1F4FFF", blueLabel: "#1F4FFF", blueTint: "#EBF0FF",
    selectedInk: "#EEF2FA", mark: "#1F4FFF", shadow: SHADOW_LIGHT, shadowLift: LIFT_LIGHT,
  },
  dark: {
    canvas: "#060B17", panel: "#0E1734", panelHover: "#16224A", line: "#26304A", lineStrong: "#3A4A70", ink: "#EEF2FA", muted: "#A3ADC2",
    accent: "#FF4600", accentHover: "#E63F00", accentInk: "#FFFFFF", accentText: "#FF4600", accentTint: "#2B1B27", heroAccent: "#FF4600", blue: "#7FA6FF", blueLabel: "#8FB0FF", blueTint: "#16264F",
    selectedInk: "#0B1633", mark: "#FFFFFF", shadow: SHADOW_DARK, shadowLift: LIFT_DARK,
  },
};

interface PaletteLike {
  primary?: { main?: string };
  info?: { main?: string };
  background?: { default?: string; paper?: string };
  text?: { primary?: string; secondary?: string };
  divider?: string;
}

/** Whether these are the default theme's own main and page colours, read from the default theme itself so retuning it keeps it recognised. */
function isDefaultTheme(primary: Rgba, canvas: Rgba, scheme: "light" | "dark"): boolean {
  const theme = THEMES[DEFAULT_THEME_KEY] as unknown as { colorSchemes?: Record<string, { palette?: PaletteLike } | undefined>; palette?: PaletteLike };
  const own = theme.colorSchemes?.[scheme]?.palette ?? theme.palette;
  const ownPrimary = parseColor(own?.primary?.main);
  const ownCanvas = parseColor(own?.background?.default);
  return !!ownPrimary && !!ownCanvas && toHex(primary) === toHex(ownPrimary) && toHex(canvas) === toHex(ownCanvas);
}

/** The colours for a theme's palette in one scheme. Anything the palette doesn't give falls back to the design's. */
export function flightColors(palette: PaletteLike | undefined, scheme: "light" | "dark"): FlightColors {
  const fallback = CHOREO[scheme];
  const primary = parseColor(palette?.primary?.main);
  const canvas = parseColor(palette?.background?.default);
  const paper = parseColor(palette?.background?.paper);
  const text = parseColor(palette?.text?.primary);
  const secondary = parseColor(palette?.text?.secondary);
  const divider = parseColor(palette?.divider);
  if (!primary || !canvas || !paper || !text) return fallback;
  // The default theme is the design: its own colours are used as drawn.
  if (isDefaultTheme(primary, canvas, scheme)) return fallback;
  const rawBase = over(canvas, scheme === "dark" ? BLACK : WHITE);
  const rawPanel = over(paper, rawBase);
  const ink = over(text, rawPanel);
  // A card that is almost the page's own colour (a translucent theme over black, or white on white) couldn't be seen: in dark the
  // card is lifted a little, in light the page behind it is shaded a little.
  const same = contrast(rawPanel, rawBase) < 1.08;
  const base = same && scheme === "light" ? mix(rawBase, ink, 0.04) : rawBase;
  const panel = same && scheme === "dark" ? mix(rawPanel, ink, 0.1) : rawPanel;
  const muted = secondary ? over(secondary, panel) : mix(panel, ink, 0.65);
  const line = divider ? over(divider, panel) : mix(panel, ink, 0.15);
  const accent = over(primary, panel);
  // Icons and small labels take the theme's main colour too, so they change with the theme like everything else.
  const blue = accent;
  // 4.5 is the bar for small text. Only the design's own orange (white on it is 3.4) stays below it, set by hand above.
  const accentInk = contrast(accent, WHITE) >= 4.5 ? WHITE : contrast(accent, DARK_INK) >= contrast(accent, BLACK) ? DARK_INK : BLACK;
  // Small text in the theme's colour must read on the card: move it toward the text colour until it does.
  let text4 = accent;
  for (let step = 1; step <= 20 && contrast(text4, panel) < 4.5; step++) text4 = mix(accent, ink, step * 0.05);
  const dark = scheme === "dark";
  return {
    canvas: toHex(base),
    panel: toHex(panel),
    panelHover: toHex(mix(panel, ink, 0.07)),
    line: toHex(line),
    lineStrong: toHex(mix(line, ink, 0.3)),
    ink: toHex(ink),
    muted: toHex(muted),
    accent: toHex(accent),
    accentHover: toHex(mix(accent, dark ? WHITE : BLACK, 0.12)),
    accentInk: toHex(accentInk),
    accentText: toHex(text4),
    accentTint: toHex(mix(panel, accent, dark ? 0.2 : 0.14)),
    heroAccent: toHex(contrast(accent, HERO_BASE) >= 3 ? accent : WHITE),
    blue: toHex(blue),
    blueLabel: toHex(text4),
    blueTint: toHex(mix(panel, blue, dark ? 0.2 : 0.14)),
    selectedInk: toHex(panel),
    mark: toHex(ink),
    shadow: dark ? SHADOW_DARK : SHADOW_LIGHT,
    shadowLift: dark ? LIFT_DARK : LIFT_LIGHT,
  };
}

/** The colours for the theme and scheme in use now. */
export function useFlightColors(): FlightColors {
  const theme = useTheme() as { colorSchemes?: Record<string, { palette?: PaletteLike } | undefined>; palette?: PaletteLike };
  const scheme = useLiveScheme();
  return flightColors(theme.colorSchemes?.[scheme]?.palette ?? theme.palette, scheme);
}

const VAR_NAMES: Record<keyof FlightColors, string> = {
  canvas: "--fd-canvas", panel: "--fd-panel", panelHover: "--fd-panel-hover", line: "--fd-line", lineStrong: "--fd-line-strong", ink: "--fd-ink", muted: "--fd-muted",
  accent: "--fd-accent", accentHover: "--fd-accent-hover", accentInk: "--fd-accent-ink", accentText: "--fd-accent-text", accentTint: "--fd-accent-tint", heroAccent: "--fd-hero-accent", blue: "--fd-blue", blueLabel: "--fd-blue-label",
  blueTint: "--fd-blue-tint", selectedInk: "--fd-selected-ink", mark: "--fd-mark", shadow: "--fd-shadow", shadowLift: "--fd-shadow-lift",
};

/** Sets the `--fd-*` variables for the theme in use. Every Flight Deck page renders it (through the brand bar). */
export default function FlightVars() {
  const colors = useFlightColors();
  const vars = Object.fromEntries((Object.keys(VAR_NAMES) as (keyof FlightColors)[]).map((k) => [VAR_NAMES[k], colors[k]]));
  return <GlobalStyles styles={{ ":root": vars }} />;
}
