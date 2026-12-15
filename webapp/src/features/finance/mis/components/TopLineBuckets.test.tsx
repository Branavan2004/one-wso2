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
import { MemoryRouter, useLocation } from "react-router";
import type { TopLineSnapshot } from "../api/useTopLineSnapshots";

// The ARR Customer Buckets tab: its controls, what each one asks of the backend,
// the View in the address, and the file it writes. The arithmetic is pinned in
// `topLineBucketsTable.test.ts` and the files in `topLineBucketsWorkbook.test.ts`.

const state = {
  snapshots: [] as TopLineSnapshot[],
  isLoading: false,
  retry: vi.fn(),
  requests: [] as { labels: string[]; cut: { region?: string; subRegion?: string } }[],
  workbook: undefined as (() => unknown) | undefined,
  heading: undefined as (() => { lines: string[] }) | undefined,
  filename: undefined as (() => string) | undefined,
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
    options: { salesRegions: ["EMEA", "NA"], subRegions: ["DACH", "East", "UK"] },
    isError: false,
    errorMessage: "",
    retry: () => {},
  }),
}));
vi.mock("./MisExportMenu", () => ({
  default: ({
    workbook,
    heading,
    filename,
  }: {
    workbook: () => unknown;
    heading: () => { lines: string[] };
    filename: () => string;
  }) => {
    state.workbook = workbook;
    state.heading = heading;
    state.filename = filename;
    return <button type="button">Export</button>;
  },
}));

const { default: TopLineBuckets } = await import("./TopLineBuckets");

const book = (label: string, arr: number): TopLineSnapshot => ({
  label,
  isError: false,
  accounts: [{ id: "a", employeeCount: "11-50", salesRegions: "EMEA", subRegion: "UK", arrGrandTotal: arr }],
});

function Address() {
  const { search } = useLocation();
  return <div data-testid="search">{search}</div>;
}

const show = (entry = "/buckets") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <TopLineBuckets />
      <Address />
    </MemoryRouter>,
  );

const choose = (control: RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: control }));
  fireEvent.click(screen.getByRole("option", { name: option }));
};

const table = () => screen.getByRole("table", { name: "Exit by ARR band" });
const headers = () => within(table()).getAllByRole("columnheader").map((head) => head.textContent);

beforeEach(() => {
  window.sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-13T20:00:00Z"));
  state.snapshots = ["2021", "2022", "2023", "2024", "2025"].map((year, i) => book(`${year}-12-31`, 100_000 * (i + 1)));
  state.isLoading = false;
  state.requests = [];
  state.workbook = undefined;
  state.heading = undefined;
  state.filename = undefined;
  state.retry.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("the ARR Customer Buckets tab", () => {
  it("opens on Annual, Exit, Global, every sub region, every size, Software + Cloud", () => {
    show();
    expect(screen.getByRole("button", { name: "Annual" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Exit" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("combobox", { name: /^region/i })).toHaveTextContent("Global");
    expect(screen.getByRole("combobox", { name: /sub region/i })).toHaveTextContent("All");
    expect(screen.getByRole("combobox", { name: /customer size/i })).toHaveTextContent("All");
    expect(screen.getByRole("combobox", { name: /sale type/i })).toHaveTextContent("Software + Cloud");
  });

  it("labels the progress bar while the books load", () => {
    state.isLoading = true;
    show();
    expect(screen.getByRole("progressbar", { name: "Loading ARR customer buckets" })).toBeInTheDocument();
  });

  it("shows four years, labelled with the bare year, in Annual", () => {
    show();
    expect(headers()).toEqual(["ARR Band", "2022", "2023", "2024", "2025"]);
  });

  it("shows eight quarters, labelled like 3Q2026, in Quarterly", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Quarterly" }));
    expect(headers()).toEqual(["ARR Band", "4Q2024", "1Q2025", "2Q2025", "3Q2025", "4Q2025", "1Q2026", "2Q2026", "3Q2026"]);
  });

  it("opens on the view the link asks for, and writes the toggle back to the address", () => {
    show("/buckets?view=quarterly");
    expect(screen.getByRole("button", { name: "Quarterly" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Annual" }));
    expect(screen.getByRole("button", { name: "Annual" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Quarterly" }));
    expect(screen.getByTestId("search")).toHaveTextContent("view=quarterly");
  });

  it("opens on the filters the address names", () => {
    show("/buckets?region=EMEA&subRegion=UK&customerSize=11-50&saleType=ALL_SOFTWARE&category=Lost&valueMode=percent");
    expect(screen.getByRole("combobox", { name: /^region/i })).toHaveTextContent("EMEA");
    expect(screen.getByRole("combobox", { name: /sub region/i })).toHaveTextContent("UK");
    expect(screen.getByRole("combobox", { name: /customer size/i })).toHaveTextContent("11-50");
    expect(screen.getByRole("combobox", { name: /sale type/i })).toHaveTextContent("Software");
    expect(screen.getByRole("button", { name: "Lost" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "% of total" })).toHaveAttribute("aria-pressed", "true");
    expect(state.requests.at(-1)?.cut).toEqual({ region: "EMEA", subRegion: "UK" });
  });

  it("writes each chosen filter to the address, and clears the Sub Region when the Region changes", () => {
    show();
    choose(/^region/i, "EMEA");
    choose(/sub region/i, "UK");
    choose(/customer size/i, "11-50");
    choose(/sale type/i, "Software");
    fireEvent.click(screen.getByRole("button", { name: "Lost" }));
    fireEvent.click(screen.getByRole("button", { name: "% of total" }));
    const search = () => new URLSearchParams(screen.getByTestId("search").textContent ?? "");
    expect(Object.fromEntries(search())).toEqual({
      region: "EMEA",
      subRegion: "UK",
      customerSize: "11-50",
      saleType: "ALL_SOFTWARE",
      category: "Lost",
      valueMode: "percent",
    });
    choose(/^region/i, "NA");
    expect(search().get("region")).toBe("NA");
    expect(search().has("subRegion")).toBe(false);
  });

  it("ignores a customer size the tab does not have", () => {
    show("/buckets?customerSize=bogus");
    expect(screen.getByRole("combobox", { name: /customer size/i })).toHaveTextContent("All");
  });

  it("asks for one book more than there are annual columns, plus the Moesif window the 2025 column spans", () => {
    show();
    expect(state.requests.at(-1)?.labels).toEqual([
      "2021-12-31", "2022-12-31", "2023-12-31", "2024-12-31", "2025-04-01", "2025-06-30", "2025-12-31",
    ]);
  });

  it("asks for another book only when the Region or Sub Region changes", () => {
    show();
    choose(/^region/i, "EMEA");
    expect(state.requests.at(-1)?.cut).toEqual({ region: "EMEA", subRegion: undefined });
    choose(/sub region/i, "UK");
    expect(state.requests.at(-1)?.cut).toEqual({ region: "EMEA", subRegion: "UK" });

    const before = state.requests.length;
    const cut = state.requests.at(-1)?.cut;
    choose(/sale type/i, "Software");
    choose(/customer size/i, "11-50");
    fireEvent.click(screen.getByRole("button", { name: "% of total" }));
    fireEvent.click(screen.getByRole("button", { name: "Lost" }));
    expect(state.requests.slice(before).every((request) => request.cut === cut || JSON.stringify(request.cut) === JSON.stringify(cut))).toBe(true);
  });

  it("puts Sub Region back to All when the Region changes", () => {
    show();
    choose(/sub region/i, "UK");
    choose(/^region/i, "NA");
    expect(screen.getByRole("combobox", { name: /sub region/i })).toHaveTextContent("All");
  });

  it("narrows the Sub Region menu to what the chosen Region has", () => {
    show();
    choose(/^region/i, "EMEA");
    fireEvent.mouseDown(screen.getByRole("combobox", { name: /sub region/i }));
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["All", "UK"]);
  });

  it("keeps the YoY and ACV rows for every category", () => {
    show();
    for (const category of ["Exit", "New", "Expansion", "Reduction", "Lost"]) {
      fireEvent.click(screen.getByRole("button", { name: category }));
      expect(screen.getAllByText("YoY growth %")).toHaveLength(2);
      expect(screen.getByText("Avg ARR per customer (ACV)")).toBeInTheDocument();
    }
  });

  it("totals the year's ARR in thousands", () => {
    show();
    const total = within(table()).getAllByText("Total")[0].closest("tr")!;
    expect(total).toHaveTextContent("$200");
    expect(total).toHaveTextContent("$500");
  });

  it("shows each band as a share in percent mode", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "% of total" }));
    expect(within(table()).getAllByText("Total")[0].closest("tr")).toHaveTextContent("100%");
  });

  it("shows a dash for a year whose book did not load", () => {
    state.snapshots = state.snapshots.filter((snapshot) => snapshot.label !== "2023-12-31");
    show();
    expect(within(table()).getAllByText("Total")[0].closest("tr")).toHaveTextContent("–");
  });

  it("says which days failed and offers to try again", () => {
    state.snapshots = [{ label: "2024-12-31", isError: true }];
    show();
    expect(screen.getByText(/2024: every category unavailable/)).toBeInTheDocument();
    expect(screen.getByText(/2025: New, Acquired, Expansion, Reduction and Lost unavailable/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry|try again/i }));
    expect(state.retry).toHaveBeenCalled();
  });

  it("ties each figure row to its section title through a row-group header", () => {
    show();
    const titles = within(table()).getAllByRole("rowheader").filter((cell) => cell.getAttribute("scope") === "rowgroup");
    expect(titles.map((cell) => cell.textContent)).toEqual(["ARR by contract size in $'000'", "ARR Customer count"]);
  });

  it("closes the page with the Net ARR Movement table", () => {
    show();
    const movement = screen.getByRole("table", { name: "Net ARR Movement" });
    expect(within(movement).getByText("New + Expansion")).toBeInTheDocument();
    expect(within(movement).getByText("Net")).toBeInTheDocument();
  });

  it("narrows the Net ARR Movement table to the chosen Customer Size", () => {
    show();
    const net = () => within(screen.getByRole("table", { name: "Net ARR Movement" })).getByText("Net").closest("tr")!;
    const allSizes = net().textContent;
    choose(/customer size/i, "51-200");
    expect(net().textContent).not.toBe(allSizes);
  });

  it("hands the export the same table the screen draws", () => {
    show();
    const workbook = state.workbook?.() as { sheets: { name: string; rows: { cells: { value: unknown }[] }[] }[] };
    expect(workbook.sheets[0].name).toBe("ARR Customer Buckets");
    expect(workbook.sheets[0].rows[2].cells.map((cell) => cell.value)).toEqual(["ARR Band", "2022", "2023", "2024", "2025"]);
  });

  it("offers the export only once figures have loaded", () => {
    state.isLoading = true;
    const { unmount } = show();
    expect(screen.queryByRole("button", { name: "Export" })).not.toBeInTheDocument();
    unmount();
    state.isLoading = false;
    state.snapshots = [];
    show();
    expect(screen.queryByRole("button", { name: "Export" })).not.toBeInTheDocument();
  });

  it("writes a dash, as the screen shows, for a column whose book failed", () => {
    state.snapshots = state.snapshots.filter((snapshot) => snapshot.label !== "2023-12-31");
    show();
    const workbook = state.workbook?.() as { sheets: { rows: { cells: { value: unknown }[] }[] }[] };
    const total = workbook.sheets[0].rows.find((row) => row.cells[0]?.value === "Total")!;
    expect(total.cells[2].value).toBe("–");
  });

  it("names the customer size by its label in the PDF heading, not its key", () => {
    show();
    choose(/customer size/i, "Unknown");
    expect(state.heading?.().lines.join("\n")).toContain("Customer Size: Unknown");
  });

  it("keeps the filters that change the figures in the filename, and nothing for the defaults", () => {
    show();
    const plainName = state.filename?.();
    fireEvent.click(screen.getByRole("button", { name: "% of total" }));
    choose(/customer size/i, "Unknown");
    const narrowed = state.filename?.();
    expect(narrowed).not.toBe(plainName);
    expect(narrowed).toMatch(/percent/i);
    expect(narrowed).toMatch(/unknown/i);
  });

  it("shows a dash, not figures, for a period spanning the Moesif window while its book is missing", () => {
    state.snapshots = [
      ...state.snapshots,
      { label: "2025-04-01", isError: false, accounts: [] },
      { label: "2025-06-30", isError: true },
    ];
    show();
    expect(screen.getByText("Data unavailable. 2025: New, Acquired and Expansion unavailable.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "New" }));
    const row = within(screen.getByRole("table", { name: "New by ARR band" })).getAllByRole("row");
    const totals = within(row.find((r) => within(r).queryByText("Total")) as HTMLElement).getAllByRole("cell");
    expect(totals.at(-1)).toHaveTextContent("–");
  });
});
