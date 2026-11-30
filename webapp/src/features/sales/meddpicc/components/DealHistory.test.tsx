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
import type { ReactNode } from "react";

// The backend is the in-memory test double, behind the same client interface.
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isEchoBackendConfigured: () => true,
}));
vi.mock("@features/sales/meddpicc/api/meddpiccClient", async (importOriginal) => {
  const { mockMeddpiccClient } = await import("@features/sales/meddpicc/testing/mockStore");
  return {
    ...(await importOriginal<typeof import("@features/sales/meddpicc/api/meddpiccClient")>()),
    httpMeddpiccClient: () => mockMeddpiccClient,
  };
});
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-under-test" }, retry: () => {} }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showSuccess: vi.fn(), showError: vi.fn(), showWarning: vi.fn() }),
}));

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import DealHistory from "./DealHistory";
import DealView from "./DealView";
import { useDeal } from "../api/useMeddpiccData";
import { MOCK_USER_EMAIL, mockMeddpiccClient, resetMockStore } from "../testing/mockStore";
import { HttpError } from "@api/http";
import type { HistoryEvent } from "../types";

const BRWT = "006MOCK0000BRWT";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
  return (
    <MemoryRouter>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </MemoryRouter>
  );
}

function event(fields: Partial<HistoryEvent> & Pick<HistoryEvent, "type" | "at">): HistoryEvent {
  return {
    by: null,
    fieldKey: null,
    fieldLabel: null,
    value: null,
    previous: null,
    confidence: null,
    calls: null,
    fields: null,
    reason: null,
    note: null,
    result: null,
    message: null,
    fromStage: null,
    toStage: null,
    ...fields,
  };
}

/** The history's rows, top to bottom. */
const rows = () => Array.from(document.querySelectorAll<HTMLElement>("ol > li"));

beforeEach(() => resetMockStore());
afterEach(() => vi.restoreAllMocks());

describe("DealHistory", { timeout: 20000 }, () => {
  it("is a tab on the opportunity, beside Activity and Ask AI", async () => {
    function Loaded() {
      const query = useDeal(BRWT);
      return query.data ? <DealView detail={query.data} tab="history" /> : <p>Loading…</p>;
    }
    render(<Loaded />, { wrapper });
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(expect.arrayContaining(["History"]));
    expect(screen.getByRole("tab", { name: "History" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText(/What Echo did on this opportunity/)).toBeInTheDocument();
  });

  it("shows the calls Echo analysed and what it suggested from them", async () => {
    render(<DealHistory opportunityId={BRWT} />, { wrapper });
    expect((await screen.findAllByText(/^Echo analysed/)).length).toBeGreaterThan(0);
    const suggestion = (await screen.findAllByText(/Echo suggested/)).find((el) => el.textContent?.includes("Decision process"));
    expect(suggestion).toBeDefined();
    // Every suggestion row says how sure Echo was.
    expect(screen.getAllByText(/confidence$/).length).toBeGreaterThan(0);
  });

  it("records a rejection made on the MEDDPICC tab, with its reason and note, newest first", async () => {
    await mockMeddpiccClient.rejectProposal(BRWT, "decisionProcess", { reason: "NOT_SUPPORTED", note: "They never said RFP." });
    render(<DealHistory opportunityId={BRWT} />, { wrapper });

    await screen.findAllByText(/Echo suggested/);
    const first = rows()[0];
    expect(first).toHaveTextContent(`${MOCK_USER_EMAIL} rejected Echo's suggestion for Decision process`);
    expect(within(first).getByText("Reason: Quote doesn't show it")).toBeInTheDocument();
    expect(within(first).getByText("“They never said RFP.”")).toBeInTheDocument();
  });

  it("filters to people's decisions, and says when there are none", async () => {
    const user = userEvent.setup();
    render(<DealHistory opportunityId={BRWT} />, { wrapper });
    await screen.findAllByText(/Echo suggested/);

    await user.click(screen.getByRole("button", { name: "Decisions" }));
    expect(screen.getByRole("button", { name: "Decisions" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Nothing of this kind yet.")).toBeInTheDocument();
    expect(screen.queryByText(/Echo suggested/)).not.toBeInTheDocument();
  });

  it("describes every kind of event", async () => {
    const call = { meetingId: 42, title: "Brightwater discovery", start: "2026-11-20T09:00:00Z" };
    vi.spyOn(mockMeddpiccClient, "history").mockResolvedValueOnce({
      opportunityId: BRWT,
      truncated: true,
      events: [
        event({ type: "STAGE_MOVED", at: "2026-11-24T12:00:00Z", by: "am@example.com", fromStage: "Qualify", toStage: "Develop", result: "MOVED" }),
        event({ type: "STAGE_MOVED", at: "2026-11-24T11:00:00Z", by: "am@example.com", fromStage: "Develop", toStage: "Commit", result: "REFUSED", message: "Close date is required." }),
        event({
          type: "APPROVED", at: "2026-11-24T10:00:00Z", by: "admin@example.com", result: "OK",
          fields: [
            { fieldKey: "paperProcess", fieldLabel: "Paper process", before: null, proposed: ["PO Required"], final: ["PO Required"], outcome: "written" },
            { fieldKey: "kubernetes", fieldLabel: "Kubernetes", before: "No", proposed: "Yes", final: "Partly", outcome: "written" },
            // A role approved as suggested: the same Contact, though the two shapes differ.
            {
              fieldKey: "champion", fieldLabel: "Champion", before: null, outcome: "written",
              proposed: { name: "Priya Ranjan", title: "Director", suggestedContactId: "003AA000001aBcDEF1", candidates: [] },
              final: { contactId: "003AA000001aBcDEF1", name: "Priya Ranjan" },
            },
            { fieldKey: "metrics", fieldLabel: "Metrics", before: "x", proposed: "x", final: "x", outcome: "skipped:unchanged" },
          ],
        }),
        event({ type: "APPROVED", at: "2026-11-24T09:00:00Z", by: "am@example.com", result: "REJECTED", message: "FIELD_CUSTOM_VALIDATION_EXCEPTION", fields: [] }),
        event({ type: "SUGGESTION_CHANGED", at: "2026-11-21T09:00:00Z", fieldKey: "decisionProcess", fieldLabel: "Decision process", previous: ["RFP"], value: ["RFI", "POC"], confidence: 0.85, calls: [call] }),
        event({ type: "SUGGESTION_WITHDRAWN", at: "2026-11-21T08:00:00Z", fieldKey: "competition", fieldLabel: "Competition" }),
        event({ type: "CALL_INCLUDED", at: "2026-11-20T11:00:00Z", by: "am@example.com", calls: [call] }),
        event({ type: "ANALYSIS_FAILED", at: "2026-11-20T10:30:00Z", calls: [call], message: "The transcript was empty." }),
      ],
    });
    render(<DealHistory opportunityId={BRWT} />, { wrapper });

    expect(await screen.findByText(/Showing the latest 8 events/)).toBeInTheDocument();
    const list = rows();
    expect(list).toHaveLength(8);
    expect(list[0]).toHaveTextContent(/am@example\.com moved the stage\s*Qualify\s*Develop/);
    expect(list[1]).toHaveTextContent("tried to move the stage");
    expect(within(list[1]).getByText("Close date is required.")).toBeInTheDocument();

    expect(list[2]).toHaveTextContent("admin@example.com approved 3 fields into Salesforce");
    // Only Kubernetes was changed before approving; the Champion is the Contact Echo suggested.
    expect(within(list[2]).getAllByText("edited")).toHaveLength(1);
    expect(within(list[2]).getByText("Priya Ranjan")).toBeInTheDocument();
    expect(within(list[2]).getByText("not written (unchanged)")).toBeInTheDocument();
    expect(within(list[2]).getByText("PO Required")).toBeInTheDocument();

    expect(list[3]).toHaveTextContent("Salesforce refused am@example.com's approval");
    expect(within(list[3]).getByText("FIELD_CUSTOM_VALIDATION_EXCEPTION")).toBeInTheDocument();

    expect(list[4]).toHaveTextContent("Echo changed its suggestion for Decision process: RFP");
    expect(list[4]).toHaveTextContent("RFI, POC");
    expect(within(list[4]).getByText("high confidence")).toBeInTheDocument();
    expect(within(list[4]).getByRole("link", { name: "Brightwater discovery" })).toHaveAttribute(
      "href",
      expect.stringContaining("/sales/meetings/42"),
    );

    expect(list[5]).toHaveTextContent("Echo withdrew its suggestion for Competition");
    expect(list[6]).toHaveTextContent("am@example.com added Brightwater discovery to this opportunity");
    expect(list[7]).toHaveTextContent("Echo couldn't analyse Brightwater discovery");
    expect(within(list[7]).getByText("The transcript was empty.")).toBeInTheDocument();
  });

  it("says when nothing has happened yet", async () => {
    vi.spyOn(mockMeddpiccClient, "history").mockResolvedValueOnce({ opportunityId: BRWT, events: [], truncated: false });
    render(<DealHistory opportunityId={BRWT} />, { wrapper });
    expect(await screen.findByText("Nothing has happened on this opportunity through Echo yet.")).toBeInTheDocument();
  });

  it("offers a retry when the history can't be read", async () => {
    // A server error is retried once, as every Echo read is; it keeps failing here.
    vi.spyOn(mockMeddpiccClient, "history").mockRejectedValue(new HttpError("/history", 500, ""));
    render(<DealHistory opportunityId={BRWT} />, { wrapper });
    expect(await screen.findByText(/Couldn't load this opportunity's history/, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
});
