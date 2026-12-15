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
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import TopLineGeoMap from "./TopLineGeoMap";
import { summarizeGeoSpread } from "./topLineGeoSpread";

// The map: a bubble per country that earns, the hover card, and the countries the
// atlas cannot place. The sizing and zoom arithmetic is pinned in `topLineGeoBubbles.test.ts`.

const summary = summarizeGeoSpread([
  { billingCountry: "Japan", partnerType: "Direct", arrGrandTotal: 3_000_000 },
  { billingCountry: "Brazil", partnerType: "Channel", arrGrandTotal: 1_000_000 },
  { billingCountry: "Atlantis", partnerType: "Direct", arrGrandTotal: 500_000 },
  { billingCountry: "Chile", partnerType: "Direct", arrGrandTotal: 0 },
]);

const show = (region = "Global") =>
  render(
    <TopLineGeoMap
      label="2026 Q3"
      countries={summary.countries}
      globalArr={summary.total.arr}
      region={region}
      everyPeriodsCountries={[summary.countries]}
    />,
  );

/** A `matchMedia` whose reduced-motion answer the test sets, and can change after the render. */
function stubReducedMotion(initial: boolean) {
  let reduced = initial;
  const listeners = new Set<() => void>();
  // One live object per query, as a browser keeps: the hook reads `matches` off the list it first asked for.
  window.matchMedia = ((query: string) => ({
    get matches() {
      return query.includes("prefers-reduced-motion") && reduced;
    },
    media: query,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    addListener: (listener: () => void) => listeners.add(listener),
    removeListener: (listener: () => void) => listeners.delete(listener),
  })) as unknown as typeof window.matchMedia;
  return (next: boolean) => {
    reduced = next;
    act(() => listeners.forEach((listener) => listener()));
  };
}

const bubbleTransition = (container: HTMLElement) => container.querySelector("circle")!.style.transition;

describe("TopLineGeoMap bubble motion", () => {
  const original = window.matchMedia;
  afterEach(() => {
    window.matchMedia = original;
  });

  it("fades a bubble's opacity when the reader accepts motion", () => {
    stubReducedMotion(false);
    const { container } = show();
    expect(bubbleTransition(container)).toContain("fill-opacity");
  });

  it("turns the transition off for a reader who asks for reduced motion", () => {
    stubReducedMotion(true);
    const { container } = show();
    expect(bubbleTransition(container)).toBe("none");
  });

  it("follows a change of that preference after the map is drawn", () => {
    const setReduced = stubReducedMotion(false);
    const { container } = show();
    expect(bubbleTransition(container)).toContain("fill-opacity");
    setReduced(true);
    expect(bubbleTransition(container)).toBe("none");
    setReduced(false);
    expect(bubbleTransition(container)).toContain("fill-opacity");
  });
});

describe("TopLineGeoMap", () => {
  it("is named for its period and points at the Countries table under it", () => {
    show();
    expect(screen.getByRole("img", { name: "ARR by customer country, 2026 Q3. Every country is listed in the Countries table under the map." })).toBeInTheDocument();
  });

  it("draws a bubble for each placed country that earns, and none for one that earns nothing", () => {
    const { container } = show();
    expect(container.querySelectorAll("circle")).toHaveLength(2);
  });

  it("gives each bubble a tooltip with its ARR, share and sales model", () => {
    const { container } = show();
    const titles = [...container.querySelectorAll("circle title")].map((title) => title.textContent);
    expect(titles).toContain("Japan · $3.00M · 66.7% of Global ARR · 100% Direct");
    expect(titles).toContain("Brazil · $1.00M · 22.2% of Global ARR · 100% Partner");
  });

  it("shows a hover card for the bubble under the pointer and drops it on leave", () => {
    const { container } = show();
    const japan = [...container.querySelectorAll("circle")].find((c) => c.textContent?.startsWith("Japan"))!;
    fireEvent.mouseEnter(japan);
    expect(screen.getByText("Japan")).toBeInTheDocument();
    fireEvent.mouseLeave(japan);
    expect(screen.queryByText("Japan")).not.toBeInTheDocument();
  });

  it("lists a country the atlas cannot place, with its ARR, instead of dropping it", () => {
    show();
    expect(screen.getByText(/Not on the map \(1\): Atlantis \(\$500.00K\)/)).toBeInTheDocument();
  });

  it("says how many countries earn no ARR and so have no bubble", () => {
    show();
    expect(screen.getByText("1 country earns no ARR and has no bubble.")).toBeInTheDocument();
  });

  it("says nothing about countries without ARR when every country earns", () => {
    const earning = summarizeGeoSpread([{ billingCountry: "Japan", partnerType: "Direct", arrGrandTotal: 1_000_000 }]);
    render(
      <TopLineGeoMap
        label="2026 Q3"
        countries={earning.countries}
        globalArr={earning.total.arr}
        region="Global"
        everyPeriodsCountries={[earning.countries]}
      />,
    );
    expect(screen.queryByText(/no bubble/)).not.toBeInTheDocument();
  });

  it("names the three sales models and says bubble area is ARR", () => {
    show();
    for (const name of ["100% Direct", "Direct + Partner", "100% Partner", "Bubble area ∝ ARR"]) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }
  });

  it("keeps the country table closed until it is opened, with the control saying so", () => {
    show();
    const toggle = screen.getByRole("button", { name: /^Countries, 2026 Q3/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("lists every country, placed or not, largest ARR first, in a table anyone can open", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /^Countries, 2026 Q3/ }));
    const table = screen.getByRole("table", { name: "ARR by customer country, 2026 Q3" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.firstElementChild?.textContent)).toEqual(["Japan", "Brazil", "Atlantis", "Chile"]);
    expect(within(rows[0]).getByText("$3.00M")).toBeInTheDocument();
    expect(within(rows[0]).getByText("66.7%")).toBeInTheDocument();
    expect(within(rows[0]).getByText("100% Direct")).toBeInTheDocument();
  });

  it("still draws a region's map when it is zoomed", () => {
    const { container } = show("APAC");
    expect(container.querySelectorAll("circle").length).toBeGreaterThan(0);
  });

  it("names the region in a bubble's share once the cut is a region", () => {
    show("APAC");
    const titles = Array.from(document.querySelectorAll("title")).map((t) => t.textContent);
    expect(titles).toContain("Japan · $3.00M · 66.7% of APAC ARR · 100% Direct");
  });
});
