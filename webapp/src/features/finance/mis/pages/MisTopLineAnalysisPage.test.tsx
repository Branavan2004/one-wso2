/*
 * Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// The Top Line Analysis screen: who it opens for, and where each address goes.
// Access is decided by the gate (useMisGate.test.tsx); this proves the decision
// reaches the screen, and that the six tabs are routed in the MIS app's order.

const state = {
  allow: new Set<string>(),
  // Whether the privileges and the service's settings have answered.
  resolving: false,
  gateError: false,
  configsLoading: false,
  configsError: false,
  retryGate: vi.fn(),
  retryConfigs: vi.fn(),
};

vi.mock("@config/apiConfig", () => ({ isMisArrConfigured: () => true }));
vi.mock("../api/useMisGate", () => ({
  useMisGate: () => ({
    canSee: (id: string) => state.allow.has(id),
    isResolving: state.resolving,
    isError: state.gateError,
    errorMessage: state.gateError ? "The privileges did not load." : undefined,
    retry: state.retryGate,
  }),
}));
vi.mock("../api/useMisAppConfigs", () => ({
  useMisAppConfigs: () => ({
    isLoading: state.configsLoading,
    isError: state.configsError,
    errorMessage: state.configsError ? "The settings did not load." : "",
    retry: state.retryConfigs,
  }),
}));

// The tab's own behaviour is pinned in `TopLineTreemaps.test.tsx`.
vi.mock("../components/TopLineTreemaps", () => ({
  default: () => <div>the treemaps tab</div>,
}));

vi.mock("../components/TopLineSummaryTab", () => ({
  default: () => <div>the summary tab</div>,
}));

vi.mock("../components/TopLineBuckets", () => ({
  default: () => <div>the buckets tab</div>,
}));

vi.mock("../components/TopLineDealSizeTab", () => ({
  default: () => <div>the deal size tab</div>,
}));

vi.mock("../components/TopLineGeoSpreadTab", () => ({
  default: () => <div>the geo spread tab</div>,
}));

vi.mock("../components/TopLineDiscountsTab", () => ({
  default: () => <div>the discounts tab</div>,
}));

vi.mock("../components/TopLineIndustry", () => ({
  default: () => <div>the industry tab</div>,
}));

const { default: MisTopLineAnalysisPage } = await import("./MisTopLineAnalysisPage");
const { default: MisSession } = await import("../components/MisSession");

const TOP = "/finance/mis/top-line-analysis";

function Address() {
  return <div data-testid="address">{useLocation().pathname}</div>;
}

function show(initial: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initial]}>
        <Address />
        <Routes>
          <Route element={<MisSession />}>
            <Route path={`${TOP}/*`} element={<MisTopLineAnalysisPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const address = () => screen.getByTestId("address").textContent;

beforeEach(() => {
  state.allow = new Set();
  state.resolving = false;
  state.gateError = false;
  state.configsLoading = false;
  state.configsError = false;
  state.retryGate.mockClear();
  state.retryConfigs.mockClear();
  document.title = "";
});

describe("someone who may open Top Line Analysis", () => {
  beforeEach(() => {
    state.allow = new Set(["mis-top-line"]);
  });

  it("lands the bare address on Summary", () => {
    show(TOP);
    expect(address()).toBe(`${TOP}/summary`);
  });

  it("sees the tabs in the MIS app's order, linking to their own addresses", () => {
    show(`${TOP}/summary`);
    const tabs = screen.getAllByRole("tab").map((link) => [link.textContent, link.getAttribute("href")]);
    expect(tabs).toEqual([
      ["Summary", `${TOP}/summary`],
      ["ARR Customer Buckets", `${TOP}/arr-customer-buckets`],
      ["Deal Size VS Customer Size", `${TOP}/deal-size-vs-customer-size`],
      ["ARR By Industry", `${TOP}/arr-by-industry`],
      ["Customer Geo Spread", `${TOP}/customer-geo-spread`],
      ["Treemaps", `${TOP}/treemaps`],
    ]);
  });

  it.each([
    "summary",
    "arr-customer-buckets",
    "deal-size-vs-customer-size",
    "arr-by-industry",
    "customer-geo-spread",
    "treemaps",
  ])("keeps %s at its own address", (slug) => {
    show(`${TOP}/${slug}`);
    expect(address()).toBe(`${TOP}/${slug}`);
    expect(screen.getByRole("heading", { name: "Top Line Analysis", level: 1 })).toBeInTheDocument();
  });

  it("shows each tab's own panel at its address", () => {
    show(`${TOP}/treemaps`);
    expect(screen.getByText("the treemaps tab")).toBeInTheDocument();
    show(`${TOP}/arr-by-industry`);
    expect(screen.getByText("the industry tab")).toBeInTheDocument();
    show(`${TOP}/summary`);
    expect(screen.getByText("the summary tab")).toBeInTheDocument();
  });

  it("sends an address that is no tab to Summary", () => {
    show(`${TOP}/not-a-tab`);
    expect(address()).toBe(`${TOP}/summary`);
  });

  it("titles the browser tab Top Line Analysis", () => {
    show(`${TOP}/summary`);
    expect(document.title).toContain("Top Line Analysis");
  });
});

// Holding the ARR privilege alone says nothing about this screen. A forwarded
// link explains itself, in words that name the screen.
describe("someone who may not open Top Line Analysis", () => {
  it("gets a locked panel naming the screen, and no tabs", () => {
    state.allow = new Set(["mis-arr-build", "mis-analysis"]);
    show(`${TOP}/treemaps`);
    expect(screen.getByRole("heading", { name: "You don't have access to Top Line Analysis" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Summary" })).not.toBeInTheDocument();
    expect(address()).toBe(`${TOP}/treemaps`);
  });
});

// Discounts Provided is a seventh tab that exists only while the gate says so, which
// is the flag AND privilege 456 (useMisGate.test.tsx). Where it is off, a link to it
// lands on Summary, but only once the privileges and settings have answered: a
// redirect before then would send away someone who is about to be let in.
describe("the Discounts Provided tab", () => {
  const DISCOUNTS = `${TOP}/discounts-provided`;

  beforeEach(() => {
    state.allow = new Set(["mis-top-line"]);
  });

  it("is not among the tabs while the gate does not allow it", () => {
    show(`${TOP}/summary`);
    expect(screen.queryByRole("tab", { name: "Discounts Provided" })).not.toBeInTheDocument();
  });

  it("is the last tab, at its own address, while the gate allows it", () => {
    state.allow = new Set(["mis-top-line", "mis-top-line-discounts"]);
    show(`${TOP}/summary`);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.at(-1)).toHaveTextContent("Discounts Provided");
    expect(tabs.at(-1)).toHaveAttribute("href", DISCOUNTS);
    expect(tabs).toHaveLength(7);
  });

  it("shows the tab at its address while the gate allows it", () => {
    state.allow = new Set(["mis-top-line", "mis-top-line-discounts"]);
    show(DISCOUNTS);
    expect(address()).toBe(DISCOUNTS);
    expect(screen.getByText("the discounts tab")).toBeInTheDocument();
  });

  it("sends a link to it to Summary when the privileges and settings have answered and it is off", () => {
    show(DISCOUNTS);
    expect(address()).toBe(`${TOP}/summary`);
    expect(screen.queryByText("the discounts tab")).not.toBeInTheDocument();
  });

  it("holds, and does not redirect, while the privileges are still coming", () => {
    state.resolving = true;
    show(DISCOUNTS);
    expect(address()).toBe(DISCOUNTS);
    expect(screen.queryByText("the discounts tab")).not.toBeInTheDocument();
  });

  it("holds, and does not redirect, while the settings are still coming", () => {
    state.configsLoading = true;
    show(DISCOUNTS);
    expect(address()).toBe(DISCOUNTS);
  });

  it("says so, with a retry, and does not redirect, when the settings failed", () => {
    state.configsError = true;
    show(DISCOUNTS);
    expect(address()).toBe(DISCOUNTS);
    expect(screen.getByText(/The settings did not load/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry|try again/i }));
    expect(state.retryConfigs).toHaveBeenCalled();
  });

  it("says so, with a retry, and does not redirect, when the privileges failed", () => {
    state.gateError = true;
    show(DISCOUNTS);
    expect(address()).toBe(DISCOUNTS);
    fireEvent.click(screen.getByRole("button", { name: /retry|try again/i }));
    expect(state.retryGate).toHaveBeenCalled();
  });
});
