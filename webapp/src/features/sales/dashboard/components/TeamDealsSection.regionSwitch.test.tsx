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

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DealSummary } from "../../meddpicc/types";

// The real useDeals runs here, over a mocked client, so a query that keeps the previous region's
// deals as placeholder data behaves as it does in the app.
const client = vi.hoisted(() => ({ deals: vi.fn() }));

vi.mock("./ApprovalFlowSection", () => ({ default: () => null }));
vi.mock("../util/useApprovalFlowAccess", () => ({ useApprovalFlowAccess: () => false }));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-1" }, retry: () => undefined }),
  foldIdentityError: <T,>(query: T) => query,
}));
vi.mock("@config/apiConfig", () => ({ isEchoBackendConfigured: () => true }));
vi.mock("../../meddpicc/api/meddpiccClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../meddpicc/api/meddpiccClient")>()),
  httpMeddpiccClient: () => client,
}));

import { RegionDealsSection } from "./TeamDealsSection";

const NOW = new Date(2026, 11, 7, 10, 0);
const deal = (name: string, region: string): DealSummary =>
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
    salesRegion: region,
  }) as DealSummary;

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem("sales-overview-region", "EU");
  client.deals.mockReset();
});

describe("RegionDealsSection when the region changes", () => {
  it("does not show the previous region's figures while the new region loads", async () => {
    let finishNa: (value: { items: DealSummary[] }) => void = () => undefined;
    client.deals.mockImplementation(({ region }: { region: string | null; mine: boolean }) => {
      if (region === "EU") return Promise.resolve({ items: [deal("e1", "EU"), deal("e2", "EU"), deal("e3", "EU")] });
      if (region === "NA") return new Promise((resolve) => (finishNa = resolve));
      return Promise.resolve({ items: [] });
    });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <RegionDealsSection now={NOW} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText("Open deals").previousSibling).toHaveTextContent("3"));

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Region" }));
    fireEvent.click(screen.getByRole("option", { name: "NA" }));

    // NA has not answered: the EU figures must be gone, not shown under NA.
    await waitFor(() => expect(screen.getByLabelText("Loading deals")).toBeInTheDocument());
    expect(screen.queryByText("Open deals")).not.toBeInTheDocument();

    finishNa({ items: [deal("n1", "NA")] });
    await waitFor(() => expect(screen.getByText("Open deals").previousSibling).toHaveTextContent("1"));
  });
});
