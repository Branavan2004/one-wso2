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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import type { ApprovalInboxItem, DecidedApproval } from "@features/sales/cado2/approvals/api/approvalTypes";
import MyApprovalsPage from "./MyApprovalsPage";

const inbox = { data: [] as ApprovalInboxItem[], isPending: false, error: null, isFetching: false, refetch: vi.fn() };
// D195: "Decided by you", one page; the last query asked for is kept.
const decided = { data: { items: [] as DecidedApproval[], total: 0 }, isPending: false, error: null, isFetching: false, refetch: vi.fn() };
const decidedQueries: Record<string, string>[] = [];
vi.mock("@features/sales/cado2/approvals/api/useApprovalApi", () => ({
  useApprovalInbox: () => inbox,
  useDecidedApprovals: (q: Record<string, string>) => {
    decidedQueries.push(q);
    return decided;
  },
}));

function renderPage(path = "/") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <MyApprovalsPage />
    </MemoryRouter>,
  );
}

const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const item = (o: Partial<ApprovalInboxItem> & { stepId: number; accountName: string }): ApprovalInboxItem => ({
  role: "DEAL_DESK", roleLabel: "Deal Desk", requestedAt: hoursFromNow(-2), quoteId: o.stepId, quoteNumber: `Q-26-0000${o.stepId}`,
  versionNumber: 1, sfAccountId: `001${o.accountName}`, sfOpportunityId: `006${o.stepId}`, opportunityName: `${o.accountName} Opp`,
  currencyIsoCode: "USD", tcv: "1000.00", submittedByEmail: "rep@wso2.com", submittedAt: null, ...o,
});
const bodyRows = () => screen.getAllByRole("row").slice(1); // after the header

// My Approvals laid out like the Quotes list (D144).
describe("MyApprovalsPage", () => {
  beforeEach(() => localStorage.clear());

  it("says so when nothing is waiting", () => {
    inbox.data = [];
    renderPage();
    expect(screen.getByText("Nothing is waiting for you")).toBeInTheDocument();
    expect(screen.queryByText("Deal Desk")).not.toBeInTheDocument(); // no role chips beside the title
  });

  it("shows each step under named columns, the quote linking to its page", () => {
    inbox.data = [
      item({ stepId: 5, quoteNumber: "Q-26-00005", versionNumber: 2, accountName: "Northwind Logistics", opportunityName: "API Platform 2027", tcv: "19440.00" }),
    ];
    renderPage();
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(["Quote", "Account", "Opportunity", "Approving as", "Submitted by", "Value (TCV)", "Deadline", "Waiting"]);
    expect(screen.getByRole("link", { name: "Q-26-00005" })).toHaveAttribute("href", "/sales/quickquote/quotes/5/quote?from=approvals");
    const row = bodyRows()[0];
    expect(row).toHaveTextContent("v2");
    expect(row).toHaveTextContent("Northwind Logistics");
    expect(row).toHaveTextContent("Deal Desk");
    expect(row).toHaveTextContent("rep@wso2.com");
    expect(row).toHaveTextContent("USD 19,440.00");
    expect(row).toHaveTextContent("2 h");
    expect(screen.getByText("Waiting for you").parentElement).toHaveTextContent("1");
  });

  it("starts most urgent first, and sorts on any column", async () => {
    const user = userEvent.setup();
    inbox.data = [
      item({ stepId: 1, accountName: "Overdue Co", dueAt: hoursFromNow(-6), slaState: "BREACHED", tcv: "500.00" }),
      item({ stepId: 2, accountName: "Soon Co", dueAt: hoursFromNow(4), slaState: "AT_RISK", tcv: "9000.00" }),
    ];
    renderPage();
    expect(bodyRows()[0]).toHaveTextContent("Overdue by 6 h");
    expect(bodyRows()[1]).toHaveTextContent("Due in 4 h");
    await user.click(screen.getByRole("button", { name: "Value (TCV)" }));
    expect(bodyRows()[0]).toHaveTextContent("Overdue Co"); // 500 first
    await user.click(screen.getByRole("button", { name: "Value (TCV)" }));
    expect(bodyRows()[0]).toHaveTextContent("Soon Co"); // then 9,000 first
  });

  it("searches and filters by deadline", async () => {
    const user = userEvent.setup();
    inbox.data = [
      item({ stepId: 1, accountName: "Overdue Co", dueAt: hoursFromNow(-6), slaState: "BREACHED" }),
      item({ stepId: 2, accountName: "Soon Co", dueAt: hoursFromNow(4), slaState: "AT_RISK", submittedByEmail: "anna@wso2.com", accountSalesRegion: "EU" }),
    ];
    renderPage();
    await user.type(screen.getByRole("textbox", { name: "Search approvals" }), "anna");
    expect(bodyRows()).toHaveLength(1);
    expect(bodyRows()[0]).toHaveTextContent("Soon Co");
    await user.clear(screen.getByRole("textbox", { name: "Search approvals" }));

    await user.click(screen.getByRole("combobox", { name: "Deadline" }));
    await user.click(screen.getByRole("option", { name: "Overdue" }));
    expect(bodyRows()).toHaveLength(1);
    expect(bodyRows()[0]).toHaveTextContent("Overdue Co");

    await user.type(screen.getByRole("textbox", { name: "Search approvals" }), "Soon");
    expect(screen.getByText("No approvals match")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(bodyRows()).toHaveLength(2);

    // The customer's region, not the approval step's.
    await user.click(screen.getByRole("combobox", { name: "Region" }));
    await user.click(screen.getByRole("option", { name: "EU" }));
    expect(bodyRows()).toHaveLength(1);
    expect(bodyRows()[0]).toHaveTextContent("Soon Co");
    await user.click(screen.getByRole("combobox", { name: "Region" }));
    await user.click(screen.getByRole("option", { name: "APAC" }));
    expect(screen.getByText("No approvals match")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(bodyRows()).toHaveLength(2);
  });

  it("groups by account and opportunity in the tree, and remembers the layout", async () => {
    const user = userEvent.setup();
    inbox.data = [
      item({ stepId: 1, accountName: "Harborview", sfAccountId: "001H", sfOpportunityId: "006H1", opportunityName: "API Platform 2027" }),
      item({ stepId: 2, accountName: "Harborview", sfAccountId: "001H", sfOpportunityId: "006H2", opportunityName: "Support uplift" }),
    ];
    renderPage();
    await user.click(screen.getByRole("button", { name: "Tree" }));
    const table = screen.getByRole("table", { name: /by account and opportunity/ });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Quote", "Approving as", "Submitted by", "Value (TCV)", "Deadline", "Waiting",
    ]);
    expect(within(table).getAllByText("Harborview")).toHaveLength(1); // one account branch
    expect(within(table).getByText("API Platform 2027")).toBeInTheDocument();
    expect(within(table).getByText("Support uplift")).toBeInTheDocument();
    expect(localStorage.getItem("cado2.approvals.layout")).toBe("tree");

    await user.click(screen.getByRole("button", { name: "Collapse Harborview" }));
    expect(within(table).queryByText("API Platform 2027")).not.toBeInTheDocument();
  });
});

// D195: what the caller decided, a page at a time from the server.
describe("MyApprovalsPage — Decided by you", () => {
  const decision = (o: Partial<DecidedApproval> & { stepId: number }): DecidedApproval => ({
    roleLabel: "Regional Director · NA", decision: "APPROVED", decidedAt: "2026-12-03T10:00:00Z", onBehalf: false, comment: null,
    quoteId: o.stepId, quoteNumber: `Q-26-0004${o.stepId}`, versionNumber: 2, accountName: "Acme Corp", opportunityName: "Acme FY27",
    accountSalesRegion: "NA", currencyIsoCode: "USD", tcv: "600000.00", submittedByEmail: "rep@wso2.com", quoteStatus: "APPROVED",
    latestVersion: 2, ...o,
  });

  beforeEach(() => {
    localStorage.clear();
    decidedQueries.length = 0;
    decided.data = { items: [], total: 0 };
  });

  it("is a tab beside what's waiting, kept in the address", async () => {
    inbox.data = [item({ stepId: 1, accountName: "Acme" })];
    renderPage();
    expect(screen.getByRole("tab", { name: "Waiting for you (1)" })).toHaveAttribute("aria-selected", "true");
    await userEvent.setup().click(screen.getByRole("tab", { name: "Decided by you" }));
    expect(screen.getByRole("tab", { name: "Decided by you" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("No decisions in this period")).toBeInTheDocument();
  });

  it("lists each decision with the role, the date and the quote now, and opens on the last 90 days", () => {
    decided.data = {
      items: [
        decision({ stepId: 1 }),
        decision({ stepId: 2, decision: "RETURNED", versionNumber: 1, latestVersion: 2, quoteStatus: "SUBMITTED" }),
        decision({ stepId: 3, roleLabel: "CFO", onBehalf: true }),
      ],
      total: 3,
    };
    renderPage("/?tab=decided");
    const table = within(screen.getByRole("table", { name: "Decided by you" }));
    expect(table.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Quote", "Account", "Your decision", "Decided", "Value (TCV)", "Quote now",
    ]);
    const rows = table.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("Q-26-00041v2Acme CorpAcme FY27Approvedas Regional Director · NA3 Dec 2026USD 600,000.00Approved");
    expect(rows[1]).toHaveTextContent("Returned");
    expect(rows[1]).toHaveTextContent("In approvalVersion 2"); // the quote has moved on since
    expect(rows[2]).toHaveTextContent("on behalf of CFO");
    expect(screen.getByText("1–3 of 3")).toBeInTheDocument();
    const q = decidedQueries.at(-1)!;
    expect(q).toMatchObject({ sort: "decided", order: "desc", limit: "50", offset: "0", decision: "", region: "" });
    expect(q.since).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("filters and pages on the server", async () => {
    decided.data = { items: [decision({ stepId: 1 })], total: 120 };
    renderPage("/?tab=decided");
    const user = userEvent.setup();
    expect(screen.getByText("1–50 of 120")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(decidedQueries.at(-1)).toMatchObject({ offset: "50" });
    // A new filter starts again at the first page.
    await user.click(screen.getByRole("combobox", { name: "Decision" }));
    await user.click(screen.getByRole("option", { name: "Returned" }));
    expect(decidedQueries.at(-1)).toMatchObject({ decision: "RETURNED", offset: "0" });
    await user.click(screen.getByRole("combobox", { name: "Period" }));
    await user.click(screen.getByRole("option", { name: "Any time" }));
    expect(decidedQueries.at(-1)).toMatchObject({ since: "" });
  });
});
