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

import { describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { render, screen } from "@testing-library/react";
import type { PurchaseRequest } from "../../types";
import TeamRequestPage from "./TeamRequestPage";

const state = vi.hoisted(() => ({ request: {} as unknown, me: "" }));
vi.mock("../../api/useProcurement", () => ({
  useRequest: () => ({ data: state.request, isPending: false, isError: false, refetch: vi.fn() }),
  useProcurementMe: () => ({ data: { email: state.me, roles: ["procurement_user"] }, isError: false, refetch: vi.fn() }),
}));
vi.mock("../../components/DecisionNotice", () => ({ default: () => null }));
vi.mock("../../components/SavedRequestSummary", () => ({ default: () => null }));
vi.mock("../components/BudgetEdit", () => ({ default: () => null }));
vi.mock("../components/OverrideReview", () => ({ default: () => null }));
vi.mock("../components/HandlingPanel", () => ({ default: () => <h2>Assignment</h2> }));

const person = (email: string) => ({ id: email, name: email, email });
const request = { id: "1", reference: "PR-1", title: "Licences", status: "approved", requester: person("alex@example.com"), teamLead: person("lead@example.com"), additionalApprovers: ["second@example.com"] } as unknown as PurchaseRequest;

function renderPageAs(me: string, current: PurchaseRequest = request) {
  state.request = current;
  state.me = me;
  return render(
    <MemoryRouter initialEntries={["/procurement/requests/1"]}>
      <Routes>
        <Route path="/procurement/requests/:requestId" element={<TeamRequestPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("TeamRequestPage", () => {
  it("offers the assignment to a Procurement user who is not involved in the request", () => {
    renderPageAs("pat@example.com");
    expect(screen.getByRole("heading", { name: "Assignment" })).toBeInTheDocument();
  });

  it("shows a rejected request to the Procurement team without the assignment", () => {
    renderPageAs("pat@example.com", { ...request, status: "rejected" });
    expect(screen.getByText(/Licences/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Assignment" })).toBeNull();
  });

  it.each([["the requester", "alex@example.com"], ["the team lead", "lead@example.com"], ["an additional approver", "Second@example.com"]])(
    "does not offer the assignment to %s",
    (_who, me) => {
      renderPageAs(me);
      expect(screen.queryByRole("heading", { name: "Assignment" })).toBeNull();
    },
  );
});
