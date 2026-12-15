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


import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { TopLineSnapshot } from "../api/useTopLineSnapshots";

// The Summary tab: a card per analysis with its link and as-of period, the Discounts
// card only for a reader allowed it, and a card that failed showing a dash while the
// rest render. The figures themselves are pinned in `topLineSummary.test.ts`.

const state = {
  books: new Map<string, TopLineSnapshot>(),
  booksLoading: false,
  requestedDays: [] as string[],
  allow: new Set<string>(),
  discountsEnabledArgs: [] as boolean[],
  discountRows: [] as unknown[] | undefined,
  discountsError: false,
};

vi.mock("../api/useTopLineSnapshots", () => ({
  useTopLineSnapshots: (periods: { label: string }[]) => {
    state.requestedDays = periods.map((period) => period.label);
    return {
      snapshots: periods.map((period) => state.books.get(period.label) ?? { label: period.label, isError: false, accounts: [] }),
      isLoading: state.booksLoading,
      retry: () => {},
    };
  },
}));
vi.mock("../api/useTopLineDiscounts", () => ({
  useTopLineDiscounts: (_periods: unknown, _filters: unknown, enabled: boolean) => {
    state.discountsEnabledArgs.push(enabled);
    return { rows: enabled ? state.discountRows : undefined, isLoading: false, isError: enabled && state.discountsError, errorMessage: "", retry: () => {} };
  },
}));
vi.mock("../api/useMisGate", () => ({ useMisGate: () => ({ canSee: (id: string) => state.allow.has(id) }) }));

const { default: TopLineSummaryTab } = await import("./TopLineSummaryTab");

const TOP = "/finance/mis/top-line-analysis";
const show = () =>
  render(
    <MemoryRouter>
      <TopLineSummaryTab />
    </MemoryRouter>,
  );

/** A card sentence, matched whole across its bold figures. */
const paragraph = (text: string) => screen.getByText((_, element) => element?.tagName === "P" && element.textContent === text);

const setNow = (iso: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
};

beforeEach(() => {
  state.books = new Map();
  state.booksLoading = false;
  state.requestedDays = [];
  state.allow = new Set();
  state.discountsEnabledArgs = [];
  state.discountRows = [];
  state.discountsError = false;
});
afterEach(() => vi.useRealTimers());

describe("the Summary tab", () => {
  it("reads every ARR card at the last closed quarter, and asks for only that day and the one it compares to", () => {
    setNow("2026-10-13T20:00:00Z");
    show();
    expect(screen.getAllByText("As of 2026 Q3")).toHaveLength(5);
    expect(screen.queryByText(/As of 2025/)).not.toBeInTheDocument();
    expect(state.requestedDays).toEqual(["2026-06-30", "2026-09-30"]);
  });

  it("in Q1 reads the year just closed", () => {
    setNow("2027-01-15T20:00:00Z");
    show();
    expect(screen.getAllByText("As of 2026 FY")).toHaveLength(5);
    expect(state.requestedDays).toEqual(["2025-12-31", "2026-12-31"]);
    expect(paragraph("0 new accounts were added in the year.")).toBeInTheDocument();
  });

  it("links each card to its tab, the buckets card to the view it read", () => {
    setNow("2026-10-13T20:00:00Z");
    show();
    expect(screen.getByRole("link", { name: "ARR Customer Buckets" })).toHaveAttribute("href", `${TOP}/arr-customer-buckets?view=quarterly`);
    expect(screen.getByRole("link", { name: "Deal Size VS Customer Size" })).toHaveAttribute("href", `${TOP}/deal-size-vs-customer-size`);
    expect(screen.getByRole("link", { name: "ARR By Industry" })).toHaveAttribute("href", `${TOP}/arr-by-industry`);
    expect(screen.getByRole("link", { name: "Customer Geo Spread" })).toHaveAttribute("href", `${TOP}/customer-geo-spread`);
    expect(screen.getByRole("link", { name: "Treemaps" })).toHaveAttribute("href", `${TOP}/treemaps`);
  });

  it("links the buckets card to the Annual view in Q1", () => {
    setNow("2027-01-15T20:00:00Z");
    show();
    expect(screen.getByRole("link", { name: "ARR Customer Buckets" })).toHaveAttribute("href", `${TOP}/arr-customer-buckets?view=annual`);
  });

  it("words the cards from the figures", () => {
    setNow("2026-10-13T20:00:00Z");
    const account = (id: string, arr: number, extra = {}) => ({ id, arrGrandTotal: arr, employeeCount: "10001+", salesRegions: "EU", naicsIndustry: "Retail Trade", billingCountry: "Japan", partnerType: "Direct", ...extra });
    state.books.set("2026-06-30", { label: "2026-06-30", isError: false, accounts: [account("a", 100_000)] });
    state.books.set("2026-09-30", { label: "2026-09-30", isError: false, accounts: [account("a", 300_000), account("b", 100_000)] });
    show();
    expect(paragraph("100% of ARR is contributed from accounts ≥$100K, with an average contract value of $200,000 compared to $100,000 the previous quarter.")).toBeInTheDocument();
    expect(paragraph("1 new account was added in the quarter, at an average value of $100,000.")).toBeInTheDocument();
    expect(paragraph("~100% of ARR is contributed by customers with 5000+ employees (2 customers, 100.0% of total ARR customers).")).toBeInTheDocument();
    expect(paragraph("We operate in 1 country, 0 countries driven by 100% partner sales (0.0% of ARR).")).toBeInTheDocument();
    expect(paragraph("100.0% of ARR is currently from the EU region.")).toBeInTheDocument();
  });

  it("leaves out the Discounts Provided card, and never asks for its figures, unless the reader is allowed it", () => {
    setNow("2026-10-13T20:00:00Z");
    show();
    expect(screen.queryByRole("link", { name: "Discounts Provided" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Discounts Provided reads/)).not.toBeInTheDocument();
    expect(state.discountsEnabledArgs.every((enabled) => !enabled)).toBe(true);
  });

  it("shows the Discounts Provided card, read at the latest closed financial year, when the reader is allowed it", () => {
    setNow("2026-10-13T20:00:00Z");
    state.allow.add("mis-top-line-discounts");
    show();
    expect(screen.getByRole("link", { name: "Discounts Provided" })).toHaveAttribute("href", `${TOP}/discounts-provided`);
    expect(screen.getByText("As of 2025 FY")).toBeInTheDocument();
    expect(screen.getByText(/Discounts Provided reads the latest closed financial year\./)).toBeInTheDocument();
    expect(state.discountsEnabledArgs.every(Boolean)).toBe(true);
  });

  it("reads the Discounts card's sentences from the response", () => {
    setNow("2026-10-13T20:00:00Z");
    state.allow.add("mis-top-line-discounts");
    state.discountRows = [{ year: 2025, software: { totalBookings: 1000, discount: 100, bookingsAfterDiscount: 900 } }];
    show();
    expect(paragraph("Achieved $900 in net bookings with an average discount rate of 10.0%.")).toBeInTheDocument();
  });

  it("writes a compact total with one decimal only when it has one, the same on every JS engine", () => {
    setNow("2026-10-13T20:00:00Z");
    state.allow.add("mis-top-line-discounts");
    state.discountRows = [{ year: 2025, software: { totalBookings: 2_100_000, discount: 100_000, bookingsAfterDiscount: 2_000_000 } }];
    show();
    expect(paragraph("Achieved $2M in net bookings with an average discount rate of 4.8%.")).toBeInTheDocument();
  });

  it("reads the closed period in Pacific time: just after midnight UTC on 1 April it is still 31 March, so the year", () => {
    setNow("2026-04-01T05:00:00Z");
    show();
    expect(screen.getAllByText("As of 2025 FY").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "ARR Customer Buckets" })).toHaveAttribute("href", `${TOP}/arr-customer-buckets?view=annual`);
  });

  it("shows a dash on a card whose book failed, and names it, while the others render", () => {
    setNow("2026-10-13T20:00:00Z");
    state.books.set("2026-09-30", { label: "2026-09-30", isError: true });
    show();
    const card = screen.getByRole("article", { name: "Treemaps" });
    expect(within(card).getByLabelText("No figure")).toHaveTextContent("–");
    expect(within(card).getByText("Data unavailable for 2026-09-30.")).toBeInTheDocument();
  });

  it("shows a dash on the buckets card alone when only the comparison book failed", () => {
    setNow("2026-10-13T20:00:00Z");
    state.books.set("2026-06-30", { label: "2026-06-30", isError: true });
    show();
    expect(within(screen.getByRole("article", { name: "ARR Customer Buckets" })).getByLabelText("No figure")).toBeInTheDocument();
    expect(within(screen.getByRole("article", { name: "Treemaps" })).queryByLabelText("No figure")).not.toBeInTheDocument();
  });

  it("shows a dash on the Discounts card alone when its request failed", () => {
    setNow("2026-10-13T20:00:00Z");
    state.allow.add("mis-top-line-discounts");
    state.discountRows = undefined;
    state.discountsError = true;
    show();
    expect(within(screen.getByRole("article", { name: "Discounts Provided" })).getByLabelText("No figure")).toBeInTheDocument();
    expect(within(screen.getByRole("article", { name: "Treemaps" })).queryByLabelText("No figure")).not.toBeInTheDocument();
  });

  it("shows a progress bar while the books are loading", () => {
    setNow("2026-10-13T20:00:00Z");
    state.booksLoading = true;
    state.books.set("2026-09-30", { label: "2026-09-30", isError: false });
    show();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });
});
