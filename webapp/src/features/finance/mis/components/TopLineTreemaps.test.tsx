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
import { fireEvent, render, screen } from "@testing-library/react";
import type { TopLineSnapshot } from "../api/useTopLineSnapshots";

// The Treemaps tab: ARR by region beside the customer count by region, for the
// last closed quarter and the last three closed years. The treemap's drawing is
// pinned in `TopLineRegionTreemap.test.tsx` and the figures in
// `topLineRegions.test.ts`; what is under test here is what the tab says about
// each period, including the one that failed.

const state = {
  snapshots: [] as TopLineSnapshot[],
  isLoading: false,
  isError: false,
  errorMessage: "",
  retry: vi.fn(),
  asked: [] as string[],
};

vi.mock("../api/useTopLineSnapshots", () => ({
  useTopLineSnapshots: (periods: { label: string }[]) => {
    state.asked = periods.map((period) => period.label);
    return {
      snapshots: state.snapshots,
      isLoading: state.isLoading,
      isError: state.isError,
      errorMessage: state.errorMessage,
      retry: state.retry,
    };
  },
}));
vi.mock("./TopLineRegionTreemap", () => ({
  default: ({ title }: { title: string }) => <div data-testid="treemap">{title}</div>,
}));

const { default: TopLineTreemaps } = await import("./TopLineTreemaps");

const book = (label: string, accounts: { salesRegions: string; arrGrandTotal: number }[]): TopLineSnapshot => ({
  label,
  accounts,
  isError: false,
});
const LABELS = ["2026 Q3", "2025 FY", "2024 FY", "2023 FY"];
const accounts = [
  { salesRegions: "EU", arrGrandTotal: 1_500_000 },
  { salesRegions: "NA", arrGrandTotal: 500_000 },
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // 13 October 2026 in Pacific time: Q4 is in progress, so Q3 is the last closed quarter.
  vi.setSystemTime(new Date("2026-10-13T20:00:00Z"));
  state.snapshots = LABELS.map((label) => book(label, accounts));
  state.isLoading = false;
  state.isError = false;
  state.errorMessage = "";
  state.retry.mockClear();
});

afterEach(() => vi.useRealTimers());

describe("the Treemaps tab", () => {
  it("reads the last closed quarter and the three closed years before it", () => {
    render(<TopLineTreemaps />);
    expect(state.asked).toEqual(LABELS);
  });

  it("shows both measures for every period, headed with the group total", () => {
    render(<TopLineTreemaps />);
    const titles = screen.getAllByTestId("treemap").map((node) => node.textContent);
    expect(titles).toHaveLength(8);
    expect(titles).toContain("WSO2 Group ARR $2.00M (2026 Q3)");
    expect(titles).toContain("WSO2 Group Sub customer count 2 (2026 Q3)");
    expect(titles).toContain("WSO2 Group ARR $2.00M (2023 FY)");
  });

  it("names the two measures once at the top", () => {
    render(<TopLineTreemaps />);
    expect(screen.getAllByText("ARR by Region").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Sub customers count by region").length).toBeGreaterThan(0);
  });

  it("says which period is unavailable, offers Retry, and still shows the others", () => {
    state.snapshots[1] = { label: "2025 FY", isError: true };
    render(<TopLineTreemaps />);
    expect(screen.getByText(/Data unavailable for 2025 FY/)).toBeInTheDocument();
    expect(screen.getAllByTestId("treemap")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(state.retry).toHaveBeenCalledTimes(1);
  });

  it("shows a progress bar while the books load, and no treemap for a period not yet in", () => {
    state.isLoading = true;
    state.snapshots = LABELS.map((label) => ({ label, isError: false }));
    render(<TopLineTreemaps />);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByTestId("treemap")).not.toBeInTheDocument();
  });

  it("says so when no period has any regional ARR", () => {
    state.snapshots = LABELS.map((label) => book(label, []));
    render(<TopLineTreemaps />);
    expect(screen.getByText("No regional ARR to break down.")).toBeInTheDocument();
    expect(screen.queryByTestId("treemap")).not.toBeInTheDocument();
    expect(screen.queryByText("Nothing to break down for this period.")).not.toBeInTheDocument();
  });

  it("keeps the customer-count treemaps when accounts exist but none has ARR", () => {
    state.snapshots = LABELS.map((label) => book(label, [{ salesRegions: "EU", arrGrandTotal: 0 }]));
    render(<TopLineTreemaps />);
    expect(screen.queryByText("No regional ARR to break down.")).not.toBeInTheDocument();
    expect(screen.getAllByTestId("treemap")).toHaveLength(8);
  });

  it("shows one notice with one Retry when every period failed", () => {
    state.snapshots = LABELS.map((label) => ({ label, isError: true }));
    state.isError = true;
    state.errorMessage = "Please sign in again.";
    render(<TopLineTreemaps />);
    expect(screen.getByText(/Couldn't load the regional treemaps\. Please sign in again\./)).toBeInTheDocument();
    expect(screen.queryByText(/Data unavailable for/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(state.retry).toHaveBeenCalledTimes(1);
  });

  it("names what the progress bar is loading", () => {
    state.isLoading = true;
    state.snapshots = LABELS.map((label) => ({ label, isError: false }));
    render(<TopLineTreemaps />);
    expect(screen.getByRole("progressbar", { name: "Loading regional treemaps" })).toBeInTheDocument();
  });

  it("says that colour shows rank within each chart, not across them", () => {
    render(<TopLineTreemaps />);
    expect(screen.getByText("Colour shows rank within each chart.")).toBeInTheDocument();
  });

  it("writes a whole-million total with two decimals, on every runtime", () => {
    render(<TopLineTreemaps />);
    const titles = screen.getAllByTestId("treemap").map((node) => node.textContent);
    expect(titles.some((title) => title?.includes("$2.00M"))).toBe(true);
    expect(titles.some((title) => title?.includes("$2M "))).toBe(false);
  });
});
