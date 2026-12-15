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

import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { OxygenUIThemeProvider } from "@wso2/oxygen-ui";
import { resolveTheme } from "@config/themeConfig";
import { compositeOver, contrastRatio, parseColor } from "@utils/contrastText";
import FinalSaleNote from "./FinalSaleNote";

/** The default theme, and the WSO2 one. */
const THEMES = ["choreoLabs", "wso2"] as const;

type Palette = {
  warning: { dark: string; light: string };
  background: { default: string; paper: string };
};

function paletteOf(key: (typeof THEMES)[number], scheme: "light" | "dark"): Palette {
  const theme = resolveTheme(key) as unknown as { colorSchemes: Record<string, { palette: Palette }> };
  return theme.colorSchemes[scheme].palette;
}

/** A colour as drawn: an `#rrggbbaa` surface is laid over the page background under it. */
function drawn(color: string, under: string) {
  const eight = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(color);
  const base = parseColor(eight ? `#${eight[1]}` : color);
  const page = parseColor(under);
  if (!base || !page) throw new Error(`can't read ${color} over ${under}`);
  return eight ? compositeOver(base, parseInt(eight[2], 16) / 255, page) : base;
}

/** The note's contrast on the page and on a card or dialog, the lower of the two. */
function worstContrast(text: string, { background }: Palette): number {
  const page = drawn(background.default, "#ffffff");
  const card = drawn(background.paper, background.default);
  return Math.min(contrastRatio(drawn(text, "#ffffff"), page), contrastRatio(drawn(text, "#ffffff"), card));
}

afterEach(() => {
  document.documentElement.removeAttribute("data-color-scheme");
});

describe("FinalSaleNote", () => {
  it.each(THEMES)("takes warning.dark in light mode and warning.light in dark mode (%s)", (key) => {
    render(
      <OxygenUIThemeProvider theme={resolveTheme(key)}>
        <FinalSaleNote />
      </OxygenUIThemeProvider>,
    );
    const note = screen.getByText(/Paid orders are final/);
    expect(getComputedStyle(note).color).toBe("var(--oxygen-palette-warning-dark)");
    document.documentElement.setAttribute("data-color-scheme", "dark");
    expect(getComputedStyle(note).color).toBe("var(--oxygen-palette-warning-light)");
  });

  it.each(THEMES)("is readable as body text on the page and in a dialog, in both modes (%s)", (key) => {
    const light = paletteOf(key, "light");
    const dark = paletteOf(key, "dark");
    expect(worstContrast(light.warning.dark, light)).toBeGreaterThanOrEqual(4.5);
    expect(worstContrast(dark.warning.light, dark)).toBeGreaterThanOrEqual(4.5);
  });
});
