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
import { fireEvent, render as renderPlain, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, useLocation } from "react-router";
import type { TopLineSnapshot } from "../api/useTopLineSnapshots";

// The Customer Geo Spread tab: a table per period, the Sales Region cut it asks
// for, and the file it writes. The arithmetic is pinned in `topLineGeoSpread.test.ts`.

const state = {
  snapshots: [] as TopLineSnapshot[],
  isLoading: false,
  retry: vi.fn(),
  cuts: [] as { region?: string }[],
  workbook: undefined as (() => unknown) | undefined,
};

vi.mock("../api/useTopLineSnapshots", () => ({
  useTopLineSnapshots: (_periods: unknown, cut: { region?: string }) => {
    state.cuts.push(cut);
    return { snapshots: state.snapshots, isLoading: state.isLoading, retry: state.retry };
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
  default: ({ workbook }: { workbook: () => unknown }) => {
    state.workbook = workbook;
    return <button type="button">Export</button>;
  },
}));

const { default: TopLineGeoSpreadTab } = await import("./TopLineGeoSpreadTab");

const Address = () => <output data-testid="address">{useLocation().search}</output>;
const render = (ui: ReactElement, address = "/") =>
  renderPlain(
    <MemoryRouter initialEntries={[address]}>
      {ui}
      <Address />
    </MemoryRouter>,
  );

const book = (label: string, accounts: TopLineSnapshot["accounts"]): TopLineSnapshot => ({ label, isError: false, accounts });
const ACCOUNTS = [
  { billingCountry: "Japan", partnerType: "Direct", arrGrandTotal: 2_500_000 },
  { billingCountry: "Brazil", partnerType: "Channel", arrGrandTotal: 2_500_000 },
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-13T20:00:00Z"));
  state.snapshots = [book("2026-Q3", ACCOUNTS), book("2025-FY", ACCOUNTS)];
  state.isLoading = false;
  state.cuts = [];
  state.workbook = undefined;
  state.retry.mockClear();
  window.sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("the Customer Geo Spread tab", () => {
  it("opens on All Regions and asks for the whole book", () => {
    render(<TopLineGeoSpreadTab />);
    expect(screen.getByRole("combobox", { name: /sales region/i })).toHaveTextContent("All Regions");
    expect(state.cuts.at(-1)).toEqual({ region: undefined });
  });

  it("applies a region named in the address", () => {
    render(<TopLineGeoSpreadTab />, "/?region=EMEA");
    expect(screen.getByRole("combobox", { name: /sales region/i })).toHaveTextContent("EMEA");
    expect(state.cuts.at(-1)).toEqual({ region: "EMEA" });
  });

  it("writes a chosen region to the address, and clears it for All Regions", () => {
    render(<TopLineGeoSpreadTab />);
    const choose = (name: string) => {
      fireEvent.mouseDown(screen.getByRole("combobox", { name: /sales region/i }));
      fireEvent.click(screen.getByRole("option", { name }));
    };
    choose("NA");
    expect(screen.getByTestId("address")).toHaveTextContent("?region=NA");
    choose("All Regions");
    expect(screen.getByTestId("address")).toBeEmptyDOMElement();
  });

  it("offers All Regions, then the sales regions in the service's order", () => {
    render(<TopLineGeoSpreadTab />);
    fireEvent.mouseDown(screen.getByRole("combobox", { name: /sales region/i }));
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["All Regions", "EMEA", "NA"]);
  });

  it("asks for a region's book, and the whole one again for All Regions", () => {
    render(<TopLineGeoSpreadTab />);
    const choose = (name: string) => {
      fireEvent.mouseDown(screen.getByRole("combobox", { name: /sales region/i }));
      fireEvent.click(screen.getByRole("option", { name }));
    };
    choose("EMEA");
    expect(state.cuts.at(-1)).toEqual({ region: "EMEA" });
    choose("All Regions");
    expect(state.cuts.at(-1)).toEqual({ region: undefined });
  });

  it("labels the shares and the total with the region once a region is chosen, not Global", () => {
    render(<TopLineGeoSpreadTab />);
    fireEvent.mouseDown(screen.getByRole("combobox", { name: /sales region/i }));
    fireEvent.click(screen.getByRole("option", { name: "EMEA" }));
    const table = screen.getAllByRole("table")[1];
    expect(within(table).getAllByText(/% of EMEA ARR/).length).toBeGreaterThan(0);
    expect(within(table).getByText("$5.00M EMEA ARR")).toBeInTheDocument();
    expect(within(table).queryByText(/Global ARR/)).not.toBeInTheDocument();
  });

  it("draws a table for each period, oldest first", () => {
    render(<TopLineGeoSpreadTab />);
    const tables = screen.getAllByRole("table").map((table) => table.getAttribute("aria-label"));
    expect(tables).toEqual(["Customer geo spread, 2025 FY", "Customer geo spread, 2026 Q3"]);
  });

  it("shows each sales model's countries, ARR and share of Global ARR, and the Global row", () => {
    render(<TopLineGeoSpreadTab />);
    const table = screen.getAllByRole("table")[1];
    expect(within(table).getByText("100% Direct sales")).toBeInTheDocument();
    expect(within(table).getAllByText("1 Country")).toHaveLength(2);
    expect(within(table).getAllByText("$2.50M ARR")).toHaveLength(2);
    expect(within(table).getAllByText("50.0% of Global ARR")).toHaveLength(2);
    expect(within(table).getByText("2 Countries")).toBeInTheDocument();
    expect(within(table).getByText("$5.00M Global ARR")).toBeInTheDocument();
  });

  it("says how much ARR has no billing country and is left out of each table", () => {
    const unlocated = { billingCountry: "N/A", partnerType: "Direct", arrGrandTotal: 750_000 };
    state.snapshots = [book("2026-Q3", [...ACCOUNTS, unlocated]), book("2025-FY", ACCOUNTS)];
    render(<TopLineGeoSpreadTab />);
    expect(screen.getAllByText(/has no billing country/)).toHaveLength(1);
    expect(screen.getByText("$750.00K ARR has no billing country and is not in this table.")).toBeInTheDocument();
  });

  it("draws a map under each period's table, loaded as its own chunk", async () => {
    render(<TopLineGeoSpreadTab />);
    expect(await screen.findAllByRole("img", { name: /ARR by customer country/ })).toHaveLength(2);
  });

  it("says a period's data is unavailable when its book failed, and offers a retry", () => {
    state.snapshots = [{ label: "2026-Q3", isError: true }, book("2025-FY", ACCOUNTS)];
    render(<TopLineGeoSpreadTab />);
    expect(screen.getByText("Data unavailable for this period.")).toBeInTheDocument();
    expect(screen.getByText(/Data unavailable for 2026 Q3/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry|try again/i }));
    expect(state.retry).toHaveBeenCalled();
  });

  it("says there is nothing to report when no period has a country", () => {
    state.snapshots = [book("2026-Q3", []), book("2025-FY", [])];
    render(<TopLineGeoSpreadTab />);
    expect(screen.getByText("No customer countries to report.")).toBeInTheDocument();
  });

  it("offers no export until at least one period has a summary", () => {
    state.snapshots = [{ label: "2026-Q3", isError: true }, { label: "2025-FY", isError: true }];
    render(<TopLineGeoSpreadTab />);
    expect(state.workbook).toBeUndefined();
  });

  it("offers no export while a period is still loading", () => {
    state.isLoading = true;
    render(<TopLineGeoSpreadTab />);
    expect(screen.queryByRole("button", { name: "Export" })).not.toBeInTheDocument();
  });

  it("lists every country in a table under the map once it is opened, for people who cannot point at a bubble", async () => {
    render(<TopLineGeoSpreadTab />);
    const toggles = await screen.findAllByRole("button", { name: /^Countries, 2026 Q3/ });
    fireEvent.click(toggles[0]);
    const table = screen.getByRole("table", { name: /^ARR by customer country, 2026 Q3$/ });
    expect(within(table).getAllByRole("row")).toHaveLength(3);
  });

  it("exports the periods oldest first, as the screen shows them", () => {
    render(<TopLineGeoSpreadTab />);
    const workbook = state.workbook?.() as { sheets: { rows: { bold?: boolean; cells: { value: unknown }[] }[] }[] };
    const totals = workbook.sheets[0].rows.filter((row) => row.bold && row.cells[1]?.value === "Global");
    expect(totals.map((row) => row.cells[0].value)).toEqual(["2025 FY", "2026 Q3"]);
  });

  it("hands the export one sheet that carries every period", () => {
    render(<TopLineGeoSpreadTab />);
    const workbook = state.workbook?.() as { sheets: { name: string }[] };
    expect(workbook.sheets.map((sheet) => sheet.name)).toEqual(["Customer Geo Spread"]);
  });
});
