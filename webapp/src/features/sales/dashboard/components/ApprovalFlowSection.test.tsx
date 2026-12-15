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

const state = vi.hoisted(() => ({
  configured: true,
  me: undefined as unknown,
  ops: { data: undefined, error: null, isLoading: false } as { data: unknown; error: unknown; isLoading: boolean },
  regions: [] as string[],
}));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isCado2BackendConfigured: () => state.configured,
}));
vi.mock("../../cado2/api/useCado2Me", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../cado2/api/useCado2Me")>()),
  useCado2Me: () => ({ data: state.me }),
}));
vi.mock("../../cado2/insights/api/useInsights", () => ({
  useApprovalOperations: (region: string) => {
    state.regions.push(region);
    return state.ops;
  },
}));

import ApprovalFlowSection from "./ApprovalFlowSection";

const wrap = (region?: string) =>
  render(
    <MemoryRouter>
      <ApprovalFlowSection region={region} />
    </MemoryRouter>,
  );
const ops = { inApproval: 7, overdueSteps: 2, dueSoonSteps: 3, submittedLastDay: 1, oldest: { days: 4, quoteNumber: "Q-1", accountName: "Acme" } };

beforeEach(() => {
  state.configured = true;
  state.me = { sub: "s", email: "a@x.com", roles: [], approverRoles: [], canViewInsights: true };
  state.ops = { data: ops, error: null, isLoading: false };
  state.regions = [];
});

describe("ApprovalFlowSection", () => {
  it("shows where approvals stand, linking to Approval operations", () => {
    wrap();
    expect(screen.getByText("Quotes in approval").previousSibling).toHaveTextContent("7");
    expect(screen.getByText("Overdue steps").previousSibling).toHaveTextContent("2");
    expect(screen.getByText(/longest wait everywhere is 4 days, on Q-1 \(Acme\)/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Approval operations" })).toHaveAttribute("href", "/sales/quickquote/insights/operations");
    expect(state.regions).toEqual([""]);
  });

  it("asks for one region and names it", () => {
    wrap("EU");
    expect(state.regions).toEqual(["EU"]);
    expect(screen.getByText("Quote approvals in EU")).toBeInTheDocument();
    // Approval operations opens on the same region.
    expect(screen.getByRole("link", { name: "Approval operations" })).toHaveAttribute("href", "/sales/quickquote/insights/operations?region=EU");
  });

  it("says when nothing waits", () => {
    state.ops = { data: { ...ops, oldest: null }, error: null, isLoading: false };
    wrap("EU");
    expect(screen.getByText("No quote is waiting for approval in EU.")).toBeInTheDocument();
  });

  it("shows nothing for someone who cannot see Insights, or with the service off", () => {
    state.me = { sub: "s", email: "a@x.com", roles: ["SALES"], approverRoles: [] };
    expect(wrap().container).toBeEmptyDOMElement();
    state.me = { sub: "s", email: "a@x.com", roles: [], approverRoles: [], canViewInsights: true };
    state.configured = false;
    expect(wrap().container).toBeEmptyDOMElement();
    expect(state.regions).toEqual([]);
  });
});
