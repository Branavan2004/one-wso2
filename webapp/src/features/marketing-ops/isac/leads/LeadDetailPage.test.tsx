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

import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { HttpError } from "@api/http";
import type { IsacLeadDetail } from "../api/isacTypes";
import IsacLeadDetailPage from "./LeadDetailPage";

vi.mock("../components/IsacShell", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("./LeadSalesforceSync", () => ({ default: () => <div>sync panel</div> }));
vi.mock("./LeadHistory", () => ({ default: () => <div>history timeline</div> }));
vi.mock("./EnrichLeadDialog", () => ({ default: () => null }));

const LEAD = {
  id: 7,
  email: "ada@example.com",
  first_name: "Ada",
  last_name: "Lovelace",
  job_title: "CTO",
  lead_stage: "sql",
  enrichment_status: "enriched",
  city: "BERLIN",
  country: "Germany",
  crm_lead_fid: "00Q7",
  linkedin_url: "javascript:alert(1)",
  do_not_email: true,
  do_not_call: false,
  opted_out: false,
  enrichments: [{ source: "apollo", status: "success", fields: ["job_title"], enriched_at: null }],
} as unknown as IsacLeadDetail;

const state = vi.hoisted(() => ({ lead: {} as unknown }));
vi.mock("../api/useIsac", () => ({ useIsacLead: () => state.lead }));

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/marketing-ops/isac/leads/:leadId" element={<IsacLeadDetailPage tab="overview" />} />
        <Route path="/marketing-ops/isac/leads/:leadId/history" element={<IsacLeadDetailPage tab="history" />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  state.lead = { data: LEAD, isPending: false, isError: false, error: null, refetch: vi.fn() };
});

describe("ISAC lead page", () => {
  it("shows the lead with its stage, opt-outs and Salesforce link", () => {
    renderAt("/marketing-ops/isac/leads/7");
    expect(screen.getByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument();
    expect(screen.getAllByText("SQL").length).toBeGreaterThan(0);
    expect(screen.getByText("Do not email")).toBeInTheDocument();
    expect(screen.getByText("Berlin, Germany", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open in Salesforce/ })).toHaveAttribute(
      "href",
      expect.stringContaining("/lightning/r/Lead/00Q7/view"),
    );
    expect(screen.getByText("sync panel")).toBeInTheDocument();
  });

  it("labels the date as created, not last activity, when there has been no activity", () => {
    state.lead = { ...(state.lead as object), data: { ...LEAD, last_activity_at: null, created_date: "2026-03-01" } };
    renderAt("/marketing-ops/isac/leads/7");
    expect(screen.getByText(/^Created:/)).toBeInTheDocument();
    expect(screen.queryByText(/^Last activity:/)).not.toBeInTheDocument();
  });

  it("treats an id that isn't a plain whole number as not found", () => {
    for (const id of ["0x10", "1e2", "7.0", "0"]) {
      const { unmount } = renderAt(`/marketing-ops/isac/leads/${id}`);
      expect(screen.getByText("This lead doesn't exist in ISAC.")).toBeInTheDocument();
      unmount();
    }
  });

  it("never links a non-http address", () => {
    renderAt("/marketing-ops/isac/leads/7");
    expect(screen.queryByRole("link", { name: "LinkedIn" })).not.toBeInTheDocument();
  });

  it("opens the History tab from its own URL", () => {
    renderAt("/marketing-ops/isac/leads/7/history");
    expect(screen.getByRole("tab", { name: "History" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("history timeline")).toBeInTheDocument();
  });

  it("says plainly when the lead doesn't exist", () => {
    state.lead = { data: undefined, isPending: false, isError: true, error: new HttpError("/x", 404, ""), refetch: vi.fn() };
    renderAt("/marketing-ops/isac/leads/999");
    expect(screen.getByText("This lead doesn't exist in ISAC.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Leads" })).toHaveAttribute("href", "/marketing-ops/isac/leads");
  });

  it("says the lead doesn't exist for an id that isn't a number, rather than loading forever", () => {
    // The lead query never runs for such an id, so it stays pending.
    state.lead = { data: undefined, isPending: true, isError: false, error: null, refetch: vi.fn() };
    renderAt("/marketing-ops/isac/leads/abc");
    expect(screen.getByText("This lead doesn't exist in ISAC.")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("goes back to the list it was opened from, with its filters, from either tab", () => {
    renderAt(`/marketing-ops/isac/leads/7?${new URLSearchParams({ back: "stage=sql&region=Europe&page=2" })}`);
    expect(screen.getByRole("link", { name: "Leads" })).toHaveAttribute(
      "href",
      "/marketing-ops/isac/leads?stage=sql&region=Europe&page=2",
    );
    // The History tab carries the same back link with it.
    expect(screen.getByRole("tab", { name: "History" })).toHaveAttribute(
      "href",
      expect.stringContaining("/marketing-ops/isac/leads/7/history?back="),
    );
  });

  it("never follows a back value that isn't Leads filters", () => {
    renderAt(`/marketing-ops/isac/leads/7?${new URLSearchParams({ back: "https://evil.example/x" })}`);
    expect(screen.getByRole("link", { name: "Leads" })).toHaveAttribute("href", "/marketing-ops/isac/leads");
  });
});
