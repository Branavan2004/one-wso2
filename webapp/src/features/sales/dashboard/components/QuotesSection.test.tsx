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

type Q = { data: unknown; error: unknown; isLoading: boolean };
const state = vi.hoisted(() => ({
  configured: true,
  me: undefined as unknown,
  quotes: { data: undefined, error: null, isLoading: false } as Q,
  inbox: { data: undefined, error: null, isLoading: false } as Q,
  quoteCalls: 0,
  inboxCalls: 0,
}));

vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isCado2BackendConfigured: () => state.configured,
}));
vi.mock("../../cado2/api/useCado2Me", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../cado2/api/useCado2Me")>()),
  useCado2Me: () => ({ data: state.me }),
}));
vi.mock("../../cado2/quotes/api/useQuoteApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../cado2/quotes/api/useQuoteApi")>()),
  useQuoteList: () => {
    state.quoteCalls += 1;
    return state.quotes;
  },
}));
vi.mock("../../cado2/approvals/api/useApprovalApi", () => ({
  useApprovalInbox: () => {
    state.inboxCalls += 1;
    return state.inbox;
  },
}));

import QuotesSection from "./QuotesSection";

const NOW = new Date(2026, 11, 7, 10, 0);
const renderSection = () =>
  render(
    <MemoryRouter>
      <QuotesSection now={NOW} />
    </MemoryRouter>,
  );
const seller = { sub: "s", email: "a@x.com", roles: ["SALES"], approverRoles: [] };
const approver = { sub: "s", email: "a@x.com", roles: [], approverRoles: ["CRO"] };

beforeEach(() => {
  state.configured = true;
  state.me = seller;
  state.quotes = { data: { items: [], total: 0 }, error: null, isLoading: false };
  state.inbox = { data: [], error: null, isLoading: false };
  state.quoteCalls = 0;
  state.inboxCalls = 0;
});

describe("QuotesSection", () => {
  it("shows nothing, and asks for nothing, when the quote service is off or the caller is unknown", () => {
    state.configured = false;
    expect(renderSection().container).toBeEmptyDOMElement();
    state.configured = true;
    state.me = undefined;
    expect(renderSection().container).toBeEmptyDOMElement();
    expect(state.quoteCalls + state.inboxCalls).toBe(0);
  });

  it("shows nothing for someone with neither quote nor approval access", () => {
    state.me = { sub: "s", email: "a@x.com", roles: ["ADMIN"], approverRoles: [] };
    expect(renderSection().container).toBeEmptyDOMElement();
    expect(state.quoteCalls + state.inboxCalls).toBe(0);
  });

  it("shows a seller their quotes only, with the ones that need them", () => {
    state.quotes = {
      data: {
        items: [
          { id: 3, status: "RETURNED", accountName: "Acme", opportunityName: "Renewal", quoteNumber: "Q-3", versionNumber: 2, currencyIsoCode: "USD", tcv: "41000.00", expiryDate: null },
          { id: 1, status: "DRAFT", accountName: "Zed", opportunityName: "New", quoteNumber: null, versionNumber: 1, currencyIsoCode: "USD", tcv: "5.00", expiryDate: null },
        ],
        total: 2,
      },
      error: null,
      isLoading: false,
    };
    renderSection();
    expect(screen.getByText("Draft quotes").previousSibling).toHaveTextContent("1");
    expect(screen.getByText("Returned to you").previousSibling).toHaveTextContent("1");
    expect(screen.getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/sales/quickquote/quotes/3/quote");
    expect(screen.getByText(/41,000.00 USD/)).toBeInTheDocument();
    expect(screen.queryByText("Approvals waiting for you")).not.toBeInTheDocument();
    expect(state.inboxCalls).toBe(0);
  });

  it("says when the counts come from only part of the person's quotes", () => {
    state.quotes = { data: { items: [], total: 120 }, error: null, isLoading: false };
    renderSection();
    expect(screen.getByText(/of 120 quotes/)).toBeInTheDocument();
  });

  it("shows an approver the steps waiting for them, with overdue ones counted", () => {
    state.me = approver;
    state.inbox = {
      data: [
        { stepId: 1, quoteId: 9, quoteNumber: "Q-9", roleLabel: "CRO", accountName: "Acme", currencyIsoCode: "EUR", tcv: "900.00", slaState: "BREACHED" },
        { stepId: 2, quoteId: 10, quoteNumber: "Q-10", roleLabel: "CRO", accountName: null, currencyIsoCode: null, tcv: "10.00", slaState: "ON_TRACK" },
      ],
      error: null,
      isLoading: false,
    };
    renderSection();
    expect(screen.getByText(/2 quotes waiting, 1 overdue/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/sales/quickquote/quotes/9/approvals?from=approvals");
    expect(state.quoteCalls).toBe(0);
  });

  it("reports a card that fails to load, and still shows the other", () => {
    state.me = { ...seller, approverRoles: ["CRO"] };
    state.quotes = { data: undefined, error: new Error("boom"), isLoading: false };
    renderSection();
    expect(screen.getByRole("alert")).toHaveTextContent("Your quotes did not load.");
    expect(screen.getByText("Nothing is waiting for your approval.")).toBeInTheDocument();
  });
});
