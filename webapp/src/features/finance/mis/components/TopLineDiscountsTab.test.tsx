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
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import type { DiscountYearRow } from "./topLineDiscounts";

// The Discounts Provided tab: what it asks for, the fold, and the failures. The
// arithmetic is pinned in `topLineDiscountsTable.test.ts`, ported from the MIS app's
// `DiscountsProvided.test.js`.

const state = {
  rows: undefined as DiscountYearRow[] | undefined,
  isLoading: false,
  isError: false,
  retry: vi.fn(),
  filters: [] as Record<string, string>[],
  workbook: undefined as (() => unknown) | undefined,
  filename: undefined as (() => string) | undefined,
};

vi.mock("../api/useTopLineDiscounts", () => ({
  useTopLineDiscounts: (_periods: unknown, filters: Record<string, string>) => {
    state.filters.push(filters);
    return { rows: state.rows, isLoading: state.isLoading, isError: state.isError, errorMessage: state.isError ? "Forbidden." : "", retry: state.retry };
  },
}));
vi.mock("../api/useMisAppConfigs", () => ({
  useMisAppConfigs: () => ({
    taxonomy: { industries: [], salesRegions: ["EMEA", "NA"] },
    isError: false,
    errorMessage: "",
    retry: () => {},
  }),
}));
vi.mock("./MisExportMenu", () => ({
  default: ({ workbook, filename }: { workbook: () => unknown; filename: () => string }) => {
    state.workbook = workbook;
    state.filename = filename;
    return <button type="button">Export</button>;
  },
}));

const { default: TopLineDiscountsTab } = await import("./TopLineDiscountsTab");

const segment = (totalBookings: number, discount: number) => ({ totalBookings, discount, bookingsAfterDiscount: totalBookings - discount });
const year = (y: number, scale: number): DiscountYearRow => ({
  year: y,
  software: segment(1_000_000 * scale, 100_000 * scale),
  cloud: segment(200_000 * scale, 20_000 * scale),
  pso: segment(100_000 * scale, 10_000 * scale),
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-13T20:00:00Z"));
  state.rows = [year(2023, 1), year(2024, 2), year(2025, 3), year(2026, 1)];
  state.isLoading = false;
  state.isError = false;
  state.filters = [];
  state.workbook = undefined;
  state.filename = undefined;
  window.sessionStorage.clear();
  state.retry.mockClear();
});
afterEach(() => vi.useRealTimers());

const SearchProbe = () => <output data-testid="search">{useLocation().search}</output>;
const renderTab = (entry = "/top-line/discounts") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <TopLineDiscountsTab />
      <SearchProbe />
    </MemoryRouter>,
  );

const table = () => screen.getByRole("table", { name: "Discounts provided by segment" });
const choose = (control: RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: control }));
  fireEvent.click(screen.getByRole("option", { name: option }));
};

describe("the Discounts Provided tab", () => {
  it("opens with every filter on All and Global", () => {
    renderTab();
    expect(state.filters.at(-1)).toEqual({ opportunityType: "all", recurring: "all", salesChannel: "all", region: "Global" });
    expect(screen.getByRole("combobox", { name: /opp type/i })).toHaveTextContent("All");
    expect(screen.getByRole("combobox", { name: /region/i })).toHaveTextContent("Global");
  });

  it("asks again with each filter the reader changes", () => {
    renderTab();
    choose(/opp type/i, "Expansion");
    choose(/rec vs non rec/i, "Recurring");
    choose(/sales channel/i, "Partner");
    choose(/region/i, "NA");
    expect(state.filters.at(-1)).toEqual({ opportunityType: "Expansion", recurring: "Recurring", salesChannel: "Partner", region: "NA" });
  });

  it("applies the filters named in the address", () => {
    renderTab("/top-line/discounts?opportunityType=Renewal&recurring=Recurring&salesChannel=Partner&region=NA");
    expect(state.filters.at(-1)).toEqual({ opportunityType: "Renewal", recurring: "Recurring", salesChannel: "Partner", region: "NA" });
    expect(screen.getByRole("combobox", { name: /opp type/i })).toHaveTextContent("Renewal");
  });

  it("ignores an opportunity type in the address that the menu does not offer", () => {
    renderTab("/top-line/discounts?opportunityType=Mars");
    expect(state.filters.at(-1)).toMatchObject({ opportunityType: "all" });
  });

  it("writes each chosen filter to the address and keeps the defaults out of it", () => {
    renderTab();
    expect(screen.getByTestId("search")).toHaveTextContent("");
    choose(/opp type/i, "Expansion");
    choose(/rec vs non rec/i, "Recurring");
    choose(/sales channel/i, "Partner");
    choose(/region/i, "NA");
    const search = new URLSearchParams(screen.getByTestId("search").textContent ?? "");
    expect(Object.fromEntries(search)).toEqual({ opportunityType: "Expansion", recurring: "Recurring", salesChannel: "Partner", region: "NA" });
    choose(/region/i, "Global");
    expect(search.has("region")).toBe(true);
    expect(new URLSearchParams(screen.getByTestId("search").textContent ?? "").has("region")).toBe(false);
  });

  it("names the chosen filters in the export filename, since the CSV carries no caption", () => {
    renderTab("/top-line/discounts?opportunityType=Renewal&salesChannel=Partner&region=NA");
    expect(state.filename?.()).toMatch(/^top_line_discounts_provided_renewal_all_partner_na_\d{4}-\d{2}-\d{2}\.xlsx$/);
  });

  it("heads the periods and, under YoY %, the pairs of closed years", () => {
    renderTab();
    const heads = within(table()).getAllByRole("columnheader").map((h) => h.textContent);
    expect(heads).toEqual(["Segment", "2023 FY", "2024 FY", "2025 FY", "2026 YTD", "YoY %", "23' vs 24'", "24' vs 25'"]);
  });

  it("shows Software + Cloud as one folded section with their sum, then PSO", () => {
    renderTab();
    expect(within(table()).getByRole("button", { name: "Software + Cloud" })).toHaveAttribute("aria-expanded", "false");
    expect(within(table()).getByText("PSO")).toBeInTheDocument();
    expect(within(table()).queryByText("Software")).not.toBeInTheDocument();
    expect(within(table()).getAllByText("Total bookings")[0].closest("tr")).toHaveTextContent("$1,200");
  });

  it("unfolds to the separate Software and Cloud sections, and folds back", () => {
    renderTab();
    const toggle = within(table()).getByRole("button", { name: "Software + Cloud" });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(table()).getByText("Software")).toBeInTheDocument();
    expect(within(table()).getByText("Cloud")).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(within(table()).queryByText("Software")).not.toBeInTheDocument();
  });

  it("reaches the fold button by keyboard, outlines it on focus and unfolds it on Enter", async () => {
    const user = userEvent.setup();
    renderTab();
    const toggle = within(table()).getByRole("button", { name: "Software + Cloud" });
    for (let presses = 0; presses < 12 && document.activeElement !== toggle; presses += 1) await user.tab();
    expect(toggle).toHaveFocus();
    const className = toggle.className.split(" ").find((name) => name.startsWith("css-"));
    const styles = Array.from(document.querySelectorAll("style"), (sheet) => sheet.textContent).join("");
    expect(styles).toMatch(new RegExp(`\\.${className}\\.Mui-focusVisible\\{outline:2px solid var\\(--oxygen-palette-primary-main\\)`));
    await user.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  it("keeps Software + Cloud unfolded when a filter changes", () => {
    renderTab();
    fireEvent.click(within(table()).getByRole("button", { name: "Software + Cloud" }));
    choose(/sales channel/i, "Direct");
    expect(within(table()).getByText("Software")).toBeInTheDocument();
  });

  it("shows only Software + Cloud when the service sends no PSO", () => {
    state.rows = [{ year: 2025, software: segment(10, 1), cloud: segment(5, 1) }];
    renderTab();
    expect(within(table()).getByRole("button", { name: "Software + Cloud" })).toBeInTheDocument();
    expect(within(table()).queryByText("PSO")).not.toBeInTheDocument();
  });

  it("shows only PSO, with nothing to unfold, when that is all the service sends", () => {
    state.rows = [{ year: 2025, pso: segment(10, 1) }];
    renderTab();
    expect(within(table()).getByText("PSO")).toBeInTheDocument();
    expect(within(table()).queryByRole("button")).not.toBeInTheDocument();
  });

  it("says nothing matches when the service sends no section", () => {
    state.rows = [];
    renderTab();
    expect(screen.getByText("No closed-won bookings match these filters.")).toBeInTheDocument();
  });

  it("shows a failure with a retry and no table, never an empty one, when the request fails", () => {
    state.rows = undefined;
    state.isError = true;
    renderTab();
    expect(screen.getByText(/Couldn't load the discount summary\. Forbidden\./)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByText("No closed-won bookings match these filters.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry|try again/i }));
    expect(state.retry).toHaveBeenCalled();
  });

  it("shows no table and no empty message while the first answer is coming", () => {
    state.rows = undefined;
    state.isLoading = true;
    renderTab();
    expect(screen.getByRole("progressbar", { name: "Loading discount summary" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByText("No closed-won bookings match these filters.")).not.toBeInTheDocument();
  });

  it("hands the export every section in full while the screen has them folded", () => {
    renderTab();
    const workbook = state.workbook?.() as { sheets: { rows: { cells: { value: unknown }[] }[] }[] };
    const headings = workbook.sheets[0].rows.filter((r) => r.cells.length === 1).map((r) => r.cells[0].value);
    expect(headings).toContain("Software");
    expect(headings).toContain("Cloud");
  });
});
