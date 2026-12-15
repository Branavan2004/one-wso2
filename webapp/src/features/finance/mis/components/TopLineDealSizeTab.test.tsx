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
import { fireEvent, render as renderInto, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import type { TopLineSnapshot } from "../api/useTopLineSnapshots";

// The Deal Size VS Customer Size tab: a table per period, the four controls, and
// which of them ask for other books. The arithmetic is pinned in
// `topLineDealSizeTable.test.ts` and the files in `topLineDealSizeWorkbook.test.ts`.

const state = {
  snapshots: [] as TopLineSnapshot[],
  isLoading: false,
  retry: vi.fn(),
  requests: [] as { labels: string[]; cut: { region?: string; subRegion?: string } }[],
  workbook: undefined as (() => unknown) | undefined,
  heading: undefined as (() => { lines: string[] }) | undefined,
};

vi.mock("../api/useTopLineSnapshots", () => ({
  useTopLineSnapshots: (periods: { label: string }[], cut: { region?: string; subRegion?: string }) => {
    state.requests.push({ labels: periods.map((period) => period.label), cut });
    return {
      snapshots: periods.map(
        (period) => state.snapshots.find((snapshot) => snapshot.label === period.label) ?? { label: period.label, isError: false },
      ),
      isLoading: state.isLoading,
      retry: state.retry,
    };
  },
}));
vi.mock("../api/useMisAppConfigs", () => ({
  useMisAppConfigs: () => ({
    options: { salesRegions: ["EMEA", "NA"], subRegions: ["DACH", "UK"] },
    isError: false,
    errorMessage: "",
    retry: () => {},
  }),
}));
vi.mock("./MisExportMenu", () => ({
  default: ({ workbook, heading }: { workbook: () => unknown; heading: () => { lines: string[] } }) => {
    state.workbook = workbook;
    state.heading = heading;
    return <button type="button">Export</button>;
  },
}));

const { default: TopLineDealSizeTab } = await import("./TopLineDealSizeTab");

const book = (label: string, arr: number): TopLineSnapshot => ({
  label,
  isError: false,
  accounts: [{ id: "a", employeeCount: "11-50", salesRegions: "EMEA", subRegion: "UK", arrGrandTotal: arr }],
});

const AddressProbe = () => <output data-testid="address">{useLocation().search}</output>;
const render = (search = "") =>
  renderInto(
    <MemoryRouter initialEntries={[`/top-line/deal-size${search}`]}>
      <TopLineDealSizeTab />
      <AddressProbe />
    </MemoryRouter>,
  );

const choose = (control: RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: control }));
  fireEvent.click(screen.getByRole("option", { name: option }));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-13T20:00:00Z"));
  state.snapshots = [book("2024-12-31", 100_000), book("2025-12-31", 200_000), book("2026-09-30", 300_000)];
  state.isLoading = false;
  state.requests = [];
  state.workbook = undefined;
  state.retry.mockClear();
  window.sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("the Deal Size VS Customer Size tab", () => {
  it("opens on Global, every sub region, Software + Cloud and Exit", () => {
    render();
    expect(screen.getByRole("combobox", { name: /^region/i })).toHaveTextContent("Global");
    expect(screen.getByRole("combobox", { name: /sub region/i })).toHaveTextContent("All");
    expect(screen.getByRole("combobox", { name: /sale type/i })).toHaveTextContent("Software + Cloud");
    expect(screen.getByRole("combobox", { name: /arr category/i })).toHaveTextContent("Exit");
  });

  it("draws a table for the last closed quarter and one for the year before it", () => {
    render();
    expect(screen.getByRole("table", { name: "2026 Q3 by customer size" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "2025 FY by customer size" })).toBeInTheDocument();
  });

  it("gives each table the employee buckets and a Total", () => {
    render();
    const heads = within(screen.getByRole("table", { name: "2026 Q3 by customer size" })).getAllByRole("columnheader");
    expect(heads.map((head) => head.textContent)).toEqual([
      "Customer size by no. employees", "Unknown", "11-50", "51-200", "201-500", "501-1000", "1001-5000", "5001-10000", "10001+", "Total",
    ]);
  });

  it("totals each period's ARR in thousands and counts its customers", () => {
    render();
    const table = screen.getByRole("table", { name: "2026 Q3 by customer size" });
    expect(within(table).getAllByText("Total")[1].closest("tr")).toHaveTextContent("$300");
    expect(within(table).getAllByText("Total")[2].closest("tr")).toHaveTextContent("1");
  });

  it("asks only for the periods' own books for Exit", () => {
    render();
    expect(state.requests.at(-1)?.labels).toEqual(["2025-12-31", "2026-09-30"]);
  });

  it("also asks for the comparison books, and the Moesif window, for any other category", () => {
    render();
    choose(/arr category/i, "New");
    expect(state.requests.at(-1)?.labels).toEqual(["2024-12-31", "2025-04-01", "2025-06-30", "2025-12-31", "2026-09-30"]);
    expect(screen.getByText(/measured against 31 December of the prior year/i)).toBeInTheDocument();
  });

  it("says the year spanning the Moesif window is unavailable, not figures, while one of its books is", () => {
    state.snapshots = [
      ...state.snapshots,
      { label: "2025-04-01", isError: false, accounts: [] },
      { label: "2025-06-30", isError: true },
    ];
    render();
    choose(/arr category/i, "New");
    const year = screen.getByRole("region", { name: "2025 FY" });
    expect(within(year).getByText("Data unavailable for this period.")).toBeInTheDocument();
    expect(within(year).queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("table", { name: "2026 Q3 by customer size" })).toBeInTheDocument();
  });

  it("does not ask for other books when moving between the other categories or Sale Type", () => {
    render();
    choose(/arr category/i, "New");
    const labels = state.requests.at(-1)?.labels;
    choose(/arr category/i, "Lost");
    choose(/sale type/i, "Cloud");
    expect(state.requests.at(-1)?.labels).toEqual(labels);
  });

  it("asks for a region's books, and puts Sub Region back to All", () => {
    render();
    choose(/sub region/i, "UK");
    choose(/^region/i, "NA");
    expect(state.requests.at(-1)?.cut).toEqual({ region: "NA", subRegion: undefined });
    expect(screen.getByRole("combobox", { name: /sub region/i })).toHaveTextContent("All");
  });

  it("says a period's data is unavailable, and which days failed", () => {
    state.snapshots = [book("2025-12-31", 200_000), { label: "2026-09-30", isError: true }];
    render();
    expect(within(screen.getByRole("region", { name: "2026 Q3" })).getByText("Data unavailable for this period.")).toBeInTheDocument();
    expect(screen.getByText(/Data unavailable for 2026-09-30/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry|try again/i }));
    expect(state.retry).toHaveBeenCalled();
  });

  it("applies the filters named in the address, and ignores a value it does not know", () => {
    render("?region=NA&subRegion=UK&saleType=ALL_CLOUD&category=New");
    expect(screen.getByRole("combobox", { name: /^region/i })).toHaveTextContent("NA");
    expect(screen.getByRole("combobox", { name: /sub region/i })).toHaveTextContent("UK");
    expect(screen.getByRole("combobox", { name: /sale type/i })).toHaveTextContent("Cloud");
    expect(screen.getByRole("combobox", { name: /arr category/i })).toHaveTextContent("New");
  });

  it("falls back to the default for a sale type or category that does not exist", () => {
    render("?saleType=nope&category=nope");
    expect(screen.getByRole("combobox", { name: /sale type/i })).toHaveTextContent("Software + Cloud");
    expect(screen.getByRole("combobox", { name: /arr category/i })).toHaveTextContent("Exit");
  });

  it("writes a chosen filter to the address", () => {
    render();
    choose(/sale type/i, "Cloud");
    choose(/arr category/i, "Lost");
    choose(/^region/i, "NA");
    const params = new URLSearchParams(screen.getByTestId("address").textContent ?? "");
    expect(params.get("saleType")).toBe("ALL_CLOUD");
    expect(params.get("category")).toBe("Lost");
    expect(params.get("region")).toBe("NA");
  });

  it("names what the progress bar is loading", () => {
    state.isLoading = true;
    render();
    expect(screen.getByRole("progressbar", { name: "Loading deal size" })).toBeInTheDocument();
  });

  it("offers no export while the books load, nor when no period has a table", () => {
    state.isLoading = true;
    const { unmount } = render();
    expect(screen.queryByRole("button", { name: "Export" })).not.toBeInTheDocument();
    unmount();
    state.isLoading = false;
    state.snapshots = [
      { label: "2025-12-31", isError: true },
      { label: "2026-09-30", isError: true },
    ];
    render();
    expect(screen.queryByRole("button", { name: "Export" })).not.toBeInTheDocument();
  });

  it("exports only the periods that have a table", () => {
    state.snapshots = [book("2025-12-31", 200_000), { label: "2026-09-30", isError: true }];
    render();
    const workbook = state.workbook?.() as { sheets: { rows: { cells: { value: unknown }[] }[] }[] };
    const periods = new Set(workbook.sheets[0].rows.slice(3).map((row) => row.cells[0].value));
    expect(periods).toEqual(new Set(["2025 FY"]));
    const periodsLine = state.heading?.().lines.find((line) => line.startsWith("Periods:"));
    expect(periodsLine).toBe("Periods: 2025 FY");
  });

  it("hands the export both periods in one sheet", () => {
    render();
    const workbook = state.workbook?.() as { sheets: { rows: { cells: { value: unknown }[] }[] }[] };
    expect(workbook.sheets).toHaveLength(1);
    const periods = new Set(workbook.sheets[0].rows.slice(3).map((row) => row.cells[0].value));
    expect(periods).toEqual(new Set(["2026 Q3", "2025 FY"]));
  });
});
