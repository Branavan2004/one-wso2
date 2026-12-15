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


import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DealSummary } from "../../meddpicc/types";

const state = vi.hoisted(() => ({
  configured: true,
  query: { data: undefined, error: null, isLoading: false } as {
    data: { items: unknown[] } | undefined;
    error: unknown;
    isLoading: boolean;
  },
  params: undefined as unknown,
}));

vi.mock("../../meddpicc/api/useMeddpiccData", () => ({
  isEchoBackendConfigured: () => state.configured,
  useDeals: (params: unknown) => {
    state.params = params;
    return state.query;
  },
}));

import { HttpError } from "@api/http";
import MyDealsSection from "./MyDealsSection";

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
    ownerName: null,
    ownerEmail: null,
    isClosed: false,
    lastCallAt: null,
    callCount: 0,
    pendingCount: 0,
    dealState: {},
    ...extra,
  }) as DealSummary;

const renderSection = () =>
  render(
    <MemoryRouter>
      <MyDealsSection now={NOW} />
    </MemoryRouter>,
  );

beforeEach(() => {
  state.configured = true;
  state.query = { data: undefined, error: null, isLoading: false };
  state.params = undefined;
});

describe("MyDealsSection", () => {
  it("asks for the caller's own open deals, as Opportunities does", () => {
    state.query = { data: { items: [] }, error: null, isLoading: false };
    renderSection();
    expect(state.params).toEqual({ search: null, owner: null, stage: null, hideClosed: true, mine: true, region: null });
  });

  it("opens the deals each number counts in Opportunities, and leaves a zero as plain text", () => {
    state.query = {
      data: { items: [deal("Alpha", { pendingCount: 1, closeDate: "2026-12-15" }), deal("Beta")] },
      error: null,
      isLoading: false,
    };
    renderSection();
    expect(screen.getByRole("link", { name: /^2 Open deals/ })).toHaveAttribute("href", "/sales/deals?scope=mine");
    expect(screen.getByRole("link", { name: /^1 With proposals to review/ })).toHaveAttribute(
      "href",
      "/sales/deals?scope=mine&show=proposals",
    );
    expect(screen.getByRole("link", { name: /^1 Closing in 30 days/ })).toHaveAttribute(
      "href",
      "/sales/deals?scope=mine&show=closing",
    );
    expect(screen.queryByRole("link", { name: /Need attention/ })).not.toBeInTheDocument();
  });

  it("shows the headline numbers, the flagged deals with their next step, and the deals closing soon", () => {
    state.query = {
      data: {
        items: [
          deal("Alpha", {
            flags: [{ code: "GONE_QUIET", title: "Gone quiet", detail: "No call in 30 days", nextStep: "Book a check-in call" }],
            pendingCount: 1,
            closeDate: "2026-12-15",
          }),
          deal("Beta", { closeDate: "2027-06-01" }),
        ],
      },
      error: null,
      isLoading: false,
    };
    renderSection();
    expect(screen.getByText("Open deals").previousSibling).toHaveTextContent("2");
    expect(screen.getByText("Need attention").previousSibling).toHaveTextContent("1");
    expect(screen.getByText("With proposals to review").previousSibling).toHaveTextContent("1");
    expect(screen.getAllByText("Closing in 30 days")[0].previousSibling).toHaveTextContent("1");
    expect(screen.getByText("Book a check-in call")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Alpha Ltd" })[0]).toHaveAttribute("href", "/sales/deals/006-Alpha");
    expect(screen.queryByRole("link", { name: "Beta Ltd" })).not.toBeInTheDocument();
  });

  it("says so when nothing is flagged or closing", () => {
    state.query = { data: { items: [deal("Beta")] }, error: null, isLoading: false };
    renderSection();
    expect(screen.getByText("None of your open deals is flagged.")).toBeInTheDocument();
    expect(screen.getByText("None of your open deals closes in the next 30 days.")).toBeInTheDocument();
  });

  it("points to Opportunities when more deals need attention than the list shows", () => {
    const flags = [{ code: "GONE_QUIET" as const, title: "Gone quiet", detail: "", nextStep: "Call" }];
    state.query = {
      data: { items: ["a", "b", "c", "d", "e", "f"].map((n) => deal(n, { flags })) },
      error: null,
      isLoading: false,
    };
    renderSection();
    expect(screen.getByRole("link", { name: "All 6 in Opportunities" })).toHaveAttribute("href", "/sales/deals?scope=mine&show=attention");
  });

  it("shows nothing when not configured or when the backend refuses", () => {
    state.configured = false;
    expect(renderSection().container).toBeEmptyDOMElement();
    state.configured = true;
    state.query = { data: undefined, error: new HttpError("https://x/deals", 403, ""), isLoading: false };
    expect(renderSection().container).toBeEmptyDOMElement();
  });

  it("shows a loading state, and a failure in words", () => {
    state.query = { data: undefined, error: null, isLoading: true };
    const first = renderSection();
    expect(screen.getByLabelText("Loading your deals")).toBeInTheDocument();
    first.unmount();
    state.query = { data: undefined, error: new HttpError("https://x/deals", 500, ""), isLoading: false };
    renderSection();
    expect(screen.getByRole("alert")).toHaveTextContent("Your deals did not load.");
  });
});
