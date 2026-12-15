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

// The ARR By Industry tab: the controls, what each one asks of the backend, the
// header sort, and the period that failed. The arithmetic is pinned in
// `topLineIndustryTable.test.ts`, and the files in `topLineIndustryWorkbook.test.ts`.

const state = {
  snapshots: [] as TopLineSnapshot[],
  isLoading: false,
  retry: vi.fn(),
  cuts: [] as { partnerType?: string; region?: string }[],
  configsError: false,
};

vi.mock("../api/useTopLineSnapshots", () => ({
  useTopLineSnapshots: (_periods: unknown, cut: { partnerType?: string; region?: string }) => {
    state.cuts.push(cut);
    return { snapshots: state.snapshots, isLoading: state.isLoading, retry: state.retry };
  },
}));
vi.mock("../api/useMisAppConfigs", () => ({
  useMisAppConfigs: () => ({
    taxonomy: { industries: ["Utilities", "Retail Trade"], salesRegions: ["NA", "EU"] },
    options: { salesRegions: ["EU", "NA"] },
    isError: state.configsError,
    errorMessage: "",
    retry: () => {},
  }),
}));

const { default: TopLineIndustry } = await import("./TopLineIndustry");

const LABELS = ["2023 FY", "2024 FY", "2025 FY", "2026 Q3"];
const book = (label: string, utilities: number, retail: number): TopLineSnapshot => ({
  label,
  isError: false,
  accounts: [
    { naicsIndustry: "Utilities", arrGrandTotal: utilities },
    { naicsIndustry: "Retail Trade", arrGrandTotal: retail },
  ],
});

beforeEach(() => {
  window.sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-13T20:00:00Z"));
  state.snapshots = LABELS.map((label, i) => book(label, 100_000 * (i + 1), 900_000 - 100_000 * i));
  state.isLoading = false;
  state.configsError = false;
  state.cuts = [];
  state.retry.mockClear();
});
afterEach(() => vi.useRealTimers());

const Address = () => <output data-testid="address">{useLocation().search}</output>;
const render = (ui: ReactElement, at = "/") =>
  renderPlain(
    <MemoryRouter initialEntries={[at]}>
      {ui}
      <Address />
    </MemoryRouter>,
  );

const rowNames = () =>
  within(screen.getByRole("table", { name: "ARR by industry" }))
    .getAllByRole("row")
    .map((row) => row.querySelector("th, td")?.textContent)
    .filter((text) => text && text !== "Industry" && text !== "Total");

const choose = (control: RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: control }));
  fireEvent.click(screen.getByRole("option", { name: option }));
};

describe("the ARR By Industry tab", () => {
  it("opens on All sale types, Global, and ARR, asking for the whole book", () => {
    render(<TopLineIndustry />);
    expect(screen.getByRole("combobox", { name: /sale type/i })).toHaveTextContent("All");
    expect(screen.getByRole("combobox", { name: /region/i })).toHaveTextContent("Global");
    expect(screen.getByRole("button", { name: "ARR (USD '000)" })).toHaveAttribute("aria-pressed", "true");
    expect(state.cuts.at(-1)).toEqual({ partnerType: "all", region: undefined });
  });

  it("offers the sales regions in the shared Region menu order after Global", () => {
    render(<TopLineIndustry />);
    fireEvent.mouseDown(screen.getByRole("combobox", { name: /region/i }));
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Global", "EU", "NA"]);
  });

  it("applies the filters named in the address", () => {
    render(<TopLineIndustry />, "/?region=EU&saleType=Direct&view=accounts");
    expect(screen.getByRole("combobox", { name: /region/i })).toHaveTextContent("EU");
    expect(screen.getByRole("combobox", { name: /sale type/i })).toHaveTextContent("Direct");
    expect(screen.getByRole("button", { name: "No. of Accounts" })).toHaveAttribute("aria-pressed", "true");
    expect(state.cuts.at(-1)).toEqual({ partnerType: "Direct", region: "EU" });
  });

  it("ignores a sale type or view in the address that the tab does not offer", () => {
    render(<TopLineIndustry />, "/?saleType=Bogus&view=nope");
    expect(screen.getByRole("combobox", { name: /sale type/i })).toHaveTextContent("All");
    expect(screen.getByRole("button", { name: "ARR (USD '000)" })).toHaveAttribute("aria-pressed", "true");
  });

  it("writes a chosen filter to the address", () => {
    render(<TopLineIndustry />);
    choose(/region/i, "EU");
    choose(/sale type/i, "Channel");
    fireEvent.click(screen.getByRole("button", { name: "No. of Accounts" }));
    const address = new URLSearchParams(screen.getByTestId("address").textContent ?? "");
    expect(address.get("region")).toBe("EU");
    expect(address.get("saleType")).toBe("Channel");
    expect(address.get("view")).toBe("accounts");
  });

  it("names the loading bar", () => {
    state.isLoading = true;
    render(<TopLineIndustry />);
    expect(screen.getByRole("progressbar", { name: "Loading ARR by industry" })).toBeInTheDocument();
  });

  it("labels the table for the view", () => {
    render(<TopLineIndustry />);
    fireEvent.click(screen.getByRole("button", { name: "No. of Accounts" }));
    expect(screen.getByRole("table", { name: "Accounts by industry" })).toBeInTheDocument();
  });

  it("gives every sort button the full column name", () => {
    render(<TopLineIndustry />);
    const names = screen.getAllByRole("button", { name: /^Sort by/ }).map((button) => button.getAttribute("aria-label"));
    expect(names).toEqual([
      "Sort by 2023 FY", "Sort by 2023 FY %",
      "Sort by 2024 FY", "Sort by 2024 FY %", "Sort by 2024 FY YoY %",
      "Sort by 2025 FY", "Sort by 2025 FY %", "Sort by 2025 FY YoY %",
      "Sort by 2026 Q3", "Sort by 2026 Q3 %",
    ]);
  });

  it("asks for a different book when the Sale Type changes", () => {
    render(<TopLineIndustry />);
    choose(/sale type/i, "Channel");
    expect(state.cuts.at(-1)).toEqual({ partnerType: "Channel", region: undefined });
  });

  it("asks for a region's book, and the whole one again for Global", () => {
    render(<TopLineIndustry />);
    choose(/region/i, "EU");
    expect(state.cuts.at(-1)).toMatchObject({ region: "EU" });
    choose(/region/i, "Global");
    expect(state.cuts.at(-1)).toMatchObject({ region: undefined });
  });

  it("heads a column per period, with a percentage and a year-over-year beside the years", () => {
    render(<TopLineIndustry />);
    const heads = within(screen.getByRole("table", { name: "ARR by industry" })).getAllByRole("columnheader");
    expect(heads.map((head) => head.textContent)).toEqual([
      "Industry", "2023 FY", "%", "2024 FY", "%", "YoY %", "2025 FY", "%", "YoY %", "2026 Q3", "%",
    ]);
  });

  it("lists the industries in the service's order with N/A last, and a Total", () => {
    render(<TopLineIndustry />);
    expect(rowNames()).toEqual(["Utilities", "Retail Trade", "N/A"]);
    const total = within(screen.getByRole("table", { name: "ARR by industry" })).getByText("Total").closest("tr")!;
    expect(total).toHaveTextContent("$1,000");
  });

  it("swaps to counting accounts", () => {
    render(<TopLineIndustry />);
    fireEvent.click(screen.getByRole("button", { name: "No. of Accounts" }));
    expect(screen.getByText("Number of accounts in Salesforce, by industry.")).toBeInTheDocument();
    const utilities = screen.getByText("Utilities").closest("tr")!;
    expect(utilities).toHaveTextContent("1");
    expect(utilities).not.toHaveTextContent("$");
  });

  it("cycles a header's sort from descending to ascending to off", () => {
    render(<TopLineIndustry />);
    const q3 = () => screen.getByRole("columnheader", { name: /2026 Q3/ });
    const click = () => fireEvent.click(within(q3()).getByRole("button"));

    click();
    // Retail Trade is the larger of the two in 2026 Q3.
    expect(q3()).toHaveAttribute("aria-sort", "descending");
    expect(rowNames()).toEqual(["Retail Trade", "Utilities", "N/A"]);
    click();
    expect(q3()).toHaveAttribute("aria-sort", "ascending");
    expect(rowNames()).toEqual(["Utilities", "Retail Trade", "N/A"]);
    click();
    expect(q3()).toHaveAttribute("aria-sort", "none");
    expect(rowNames()).toEqual(["Utilities", "Retail Trade", "N/A"]);
  });

  it("names the period that failed, offers Retry, and still shows the rest", () => {
    state.snapshots[1] = { label: "2024 FY", isError: true };
    render(<TopLineIndustry />);
    expect(screen.getByText(/Data unavailable for 2024 FY/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(state.retry).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Utilities").closest("tr")).toHaveTextContent("–");
  });

  it("says when the industry and region lists could not be loaded", () => {
    state.configsError = true;
    render(<TopLineIndustry />);
    expect(screen.getByText(/Couldn't load the industry and region lists/)).toBeInTheDocument();
  });

  it("offers no export while loading", () => {
    state.isLoading = true;
    render(<TopLineIndustry />);
    expect(screen.queryByRole("button", { name: "Export" })).not.toBeInTheDocument();
  });

  it("offers no export when every period failed", () => {
    state.snapshots = LABELS.map((label) => ({ label, isError: true }));
    render(<TopLineIndustry />);
    expect(screen.queryByRole("button", { name: "Export" })).not.toBeInTheDocument();
  });

  it("offers CSV, Excel and PDF", () => {
    render(<TopLineIndustry />);
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    expect(screen.getByRole("menuitem", { name: /CSV/ })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Excel/ })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /PDF/ })).toBeInTheDocument();
  });
});
