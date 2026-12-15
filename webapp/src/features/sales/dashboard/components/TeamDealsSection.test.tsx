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

import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DealSummary } from "../../meddpicc/types";

type Result = { data: { items: unknown[] } | undefined; error: unknown; isLoading: boolean };
const state = vi.hoisted(() => ({
  configured: true,
  approvals: false,
  calls: [] as unknown[],
  results: ((): Result => ({ data: { items: [] }, error: null, isLoading: false })) as (params: Record<string, unknown>) => Result,
}));

vi.mock("../util/useApprovalFlowAccess", () => ({ useApprovalFlowAccess: () => state.approvals }));
vi.mock("./ApprovalFlowSection", () => ({ default: ({ region }: { region?: string }) => <div>approval flow {region}</div> }));
vi.mock("../../meddpicc/api/useMeddpiccData", () => ({
  isEchoBackendConfigured: () => state.configured,
  useDeals: (params: Record<string, unknown>) => {
    state.calls.push(params);
    return state.results(params);
  },
}));

import { HttpError } from "@api/http";
import { GlobalDealsSection, RegionDealsSection } from "./TeamDealsSection";

const NOW = new Date(2026, 11, 7, 10, 0);
const deal = (name: string, extra: Partial<DealSummary> = {}): DealSummary =>
  ({
    opportunityId: `006-${name}`,
    name,
    accountId: "a",
    accountName: `${name} Ltd`,
    stage: "Qualify",
    recordType: "New",
    amount: 1000,
    currencyIsoCode: "USD",
    closeDate: null,
    ownerName: "Ann",
    ownerEmail: "ann@x.com",
    isClosed: false,
    lastCallAt: null,
    callCount: 0,
    pendingCount: 0,
    dealState: {},
    ...extra,
  }) as DealSummary;
const ok = (items: DealSummary[]): Result => ({ data: { items }, error: null, isLoading: false });
const wrap = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>);

beforeEach(() => {
  state.configured = true;
  state.approvals = false;
  state.calls = [];
  state.results = () => ok([]);
  window.localStorage.clear();
});

describe("GlobalDealsSection", () => {
  it("reads every open deal and breaks them down by region", () => {
    state.results = () => ok([deal("a", { salesRegion: "EU" }), deal("b", { salesRegion: "EU" }), deal("c", { salesRegion: "APAC" }), deal("d")]);
    wrap(<GlobalDealsSection now={NOW} />);
    expect(state.calls[0]).toEqual({ search: null, owner: null, stage: null, hideClosed: true, mine: false, region: null });
    const table = screen.getByRole("table", { name: "By region" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell")[0] ?? within(row).getByRole("rowheader"))).toHaveLength(3);
    expect(within(table).getByRole("rowheader", { name: "EU" })).toBeInTheDocument();
    expect(within(table).getByRole("rowheader", { name: "No region" })).toBeInTheDocument();
    expect(screen.getByText("Open deals").previousSibling).toHaveTextContent("4");
  });

  it("opens a region's deals from its row and every deal from the tiles", () => {
    state.results = () => ok([deal("a", { salesRegion: "EU", pendingCount: 1 }), deal("c", { salesRegion: "APAC" })]);
    wrap(<GlobalDealsSection now={NOW} />);
    expect(screen.getByRole("link", { name: /^2 Open deals/ })).toHaveAttribute("href", "/sales/deals?scope=all");
    const eu = within(screen.getByRole("rowheader", { name: "EU" }).closest("tr") as HTMLElement);
    const [open, proposals] = eu.getAllByRole("link");
    expect(open).toHaveAttribute("href", "/sales/deals?scope=all&region=EU");
    expect(proposals).toHaveAttribute("href", "/sales/deals?scope=all&region=EU&show=proposals");
  });

  it("shows nothing when the backend refuses the caller", () => {
    state.results = () => ({ data: undefined, error: new HttpError("https://x/deals", 403, ""), isLoading: false });
    const { container } = wrap(<GlobalDealsSection now={NOW} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows an error alert when the deals do not load", () => {
    state.results = () => ({ data: undefined, error: new HttpError("https://x/deals", 500, ""), isLoading: false });
    wrap(<GlobalDealsSection now={NOW} />);
    expect(screen.getByRole("alert")).toHaveTextContent("The deals did not load.");
  });
});

describe("RegionDealsSection", () => {
  const byParams = (mine: DealSummary[], region: DealSummary[]) => (params: Record<string, unknown>) =>
    params.mine ? ok(mine) : ok(region);

  it("starts in the region most of the person's open deals are in and breaks that region down by owner", () => {
    state.results = byParams([deal("m1", { salesRegion: "APAC" }), deal("m2", { salesRegion: "APAC" }), deal("m3", { salesRegion: "EU" })], [
      deal("a", { salesRegion: "APAC" }),
      deal("b", { salesRegion: "APAC", ownerName: "Bob", ownerEmail: "bob@x.com" }),
    ]);
    wrap(<RegionDealsSection now={NOW} />);
    expect(state.calls).toContainEqual({ search: null, owner: null, stage: null, hideClosed: true, mine: false, region: "APAC" });
    const table = screen.getByRole("table", { name: "By owner" });
    expect(within(table).getByRole("rowheader", { name: "Ann" })).toBeInTheDocument();
    expect(within(table).getByRole("rowheader", { name: "Bob" })).toBeInTheDocument();
  });

  it("shows the region's quote approvals without asking for deals when the Echo backend is not configured", () => {
    state.configured = false;
    state.approvals = true;
    window.localStorage.setItem("sales-overview-region", "EU");
    wrap(<RegionDealsSection now={NOW} />);
    expect(screen.getByText("approval flow EU")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Region" })).toHaveTextContent("EU");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("asks for a region instead of claiming the person owns no deals when only approvals are available", () => {
    state.configured = false;
    state.approvals = true;
    wrap(<RegionDealsSection now={NOW} />);
    expect(screen.getByText("Pick the region to see its quote approvals.")).toBeInTheDocument();
    expect(screen.queryByText(/own no open deals/)).not.toBeInTheDocument();
  });

  it("shows nothing when neither deals nor approvals are available", () => {
    state.configured = false;
    expect(wrap(<RegionDealsSection now={NOW} />).container).toBeEmptyDOMElement();
  });

  it("does not ask for every deal while no region is known, and asks the person to pick one", () => {
    state.results = byParams([], []);
    wrap(<RegionDealsSection now={NOW} />);
    expect(state.calls.every((params) => (params as { mine: boolean }).mine)).toBe(true);
    expect(screen.getByText(/own no open deals to take a region from/)).toBeInTheDocument();
  });

  it("says the person's deals did not load, and keeps the picker, instead of claiming they own none", () => {
    state.results = (params) =>
      params.mine ? { data: undefined, error: new HttpError("https://x/deals", 500, ""), isLoading: false } : ok([]);
    wrap(<RegionDealsSection now={NOW} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Your deals did not load");
    expect(screen.queryByText(/own no open deals/)).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Region" })).toBeInTheDocument();
  });

  it("uses and remembers the region the person picks", () => {
    state.results = byParams([deal("m1", { salesRegion: "APAC" })], []);
    wrap(<RegionDealsSection now={NOW} />);
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Region" }));
    fireEvent.click(screen.getByRole("option", { name: "NA" }));
    expect(state.calls.at(-1)).toMatchObject({ mine: false, region: "NA" });
    expect(window.localStorage.getItem("sales-overview-region")).toBe("NA");
  });

  it("prefers a remembered region over the one taken from the person's deals", () => {
    window.localStorage.setItem("sales-overview-region", "ME");
    state.results = byParams([deal("m1", { salesRegion: "APAC" })], []);
    wrap(<RegionDealsSection now={NOW} />);
    expect(state.calls.at(-1)).toMatchObject({ mine: false, region: "ME" });
  });

  it("ignores a remembered value that is not a region", () => {
    window.localStorage.setItem("sales-overview-region", "MARS");
    state.results = byParams([deal("m1", { salesRegion: "EU" })], []);
    wrap(<RegionDealsSection now={NOW} />);
    expect(state.calls.at(-1)).toMatchObject({ mine: false, region: "EU" });
  });
});
