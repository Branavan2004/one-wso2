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
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { RewardsApprovalClaim } from "@features/rewards/api/rewardsTypes";
import { approvalClaim } from "@features/rewards/testing/fixtures";

const http = vi.hoisted(() => ({ authedGet: vi.fn(), authedPost: vi.fn() }));

vi.mock("@asgardeo/react", () => ({
  useAsgardeo: () => ({ isSignedIn: true }),
}));
vi.mock("@hooks/useAccessToken", () => ({
  useAccessToken: () => async () => "token",
}));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({
    state: { status: "ready", sub: "nimal" },
    retry: vi.fn(),
  }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedGet: http.authedGet,
  authedPost: http.authedPost,
}));

import { HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { APPROVAL_UNCLEAR_COPY, REASON_TOO_LONG_COPY } from "../util/decisionRules";
import ApprovalDrawer from "./ApprovalDrawer";

/** A moment at noon on the viewer's own calendar date, so a test reads the same in every timezone. */
const noon = (year: number, month: number, day: number): string => new Date(year, month - 1, day, 12).toISOString();
/** A moment at a clock time on the viewer's own calendar date. */
const at = (year: number, month: number, day: number, hour: number, minute: number): string =>
  new Date(year, month - 1, day, hour, minute).toISOString();

const ACTIVITY = "External certification passed (job-related)";
const NOT_FOUND = "We couldn't find that claim, or it isn't one you can review.";
const CLAIM_KEY = ["rewards", "nimal", "approvals", "claim", "RW-0012"];

/** The present moment as the drawer reads it: five days after the waiting claim was sent. */
const NOW = new Date(2026, 11, 8, 12, 30);

const waiting = approvalClaim({
  claimNo: "RW-0012",
  dateCompleted: "2026-12-02",
  createdAt: noon(2026, 12, 3),
  updatedAt: noon(2026, 12, 3),
  history: [{ type: "SUBMITTED", at: at(2026, 12, 3, 9, 5), by: "Sam Shopper" }],
});
const approved = approvalClaim({
  ...waiting,
  status: "APPROVED",
  canDecide: false,
  decision: {
    outcome: "APPROVED",
    reason: null,
    byName: "Nimal Perera",
    at: noon(2027, 3, 6),
  },
  history: [
    { type: "SUBMITTED", at: at(2026, 12, 3, 9, 5), by: "Sam Shopper" },
    { type: "APPROVED", at: at(2027, 3, 6, 11, 20), by: "Nimal Perera" },
  ],
});
const rejected = approvalClaim({
  ...waiting,
  status: "REJECTED",
  canDecide: false,
  decision: {
    outcome: "REJECTED",
    reason: "Certificate is not job-related",
    byName: "Nimal Perera",
    at: noon(2027, 2, 6),
  },
  history: [
    { type: "SUBMITTED", at: at(2026, 12, 3, 9, 5), by: "Sam Shopper" },
    { type: "REJECTED", at: at(2027, 2, 6, 16, 40), by: "Nimal Perera" },
  ],
});
const withdrawn = approvalClaim({
  ...waiting,
  status: "WITHDRAWN",
  canDecide: false,
  updatedAt: noon(2026, 12, 9),
  history: [
    { type: "SUBMITTED", at: at(2026, 12, 3, 9, 5), by: "Sam Shopper" },
    { type: "WITHDRAWN", at: at(2026, 12, 9, 12, 0), by: "Sam Shopper" },
  ],
});

/** The claim as the backend answers a rejection of it: the decision is the one just made, today. */
const rejectedNow = approvalClaim({
  ...waiting,
  status: "REJECTED",
  canDecide: false,
  version: 2,
  decision: { outcome: "REJECTED", reason: "Not job-related", byName: "Nimal Perera", at: noon(2026, 12, 8) },
  history: [
    { type: "SUBMITTED", at: at(2026, 12, 3, 9, 5), by: "Sam Shopper" },
    { type: "REJECTED", at: at(2026, 12, 8, 12, 30), by: "Nimal Perera" },
  ],
});

/** The claim as the backend answers an approval of it: the payment was tried at once and has not gone through yet. */
const approvedNow = approvalClaim({
  ...waiting,
  status: "APPROVED",
  canDecide: false,
  version: 2,
  decision: { outcome: "APPROVED", reason: null, byName: "Nimal Perera", at: noon(2026, 12, 8) },
  payment: { status: "PENDING", paidAt: null },
  history: [
    { type: "SUBMITTED", at: at(2026, 12, 3, 9, 5), by: "Sam Shopper" },
    { type: "APPROVED", at: at(2026, 12, 8, 12, 30), by: "Nimal Perera" },
  ],
});
/** The same, when the coins arrived within the request. */
const approvedAndPaid = {
  ...approvedNow,
  payment: { status: "PAID", paidAt: noon(2026, 12, 8) },
} satisfies RewardsApprovalClaim;

/** What the backend answers, which a test changes before the drawer asks. */
const server = {
  claim: waiting as RewardsApprovalClaim,
  fail: undefined as Error | undefined,
};

const gets = () => http.authedGet.mock.calls.map(([url]) => String(url));
const posts = () => http.authedPost.mock.calls.map(([url]) => String(url));

const failure = (status: number, message: string, errorCode?: string, claimNo = "RW-0012") =>
  new HttpError(rewardsServiceUrls.approvalClaim(claimNo), status, JSON.stringify({ message, errorCode }));

function newClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
}

function renderDrawer(claimNo = "RW-0012", client = newClient()) {
  const onClose = vi.fn();
  const view = render(
    <QueryClientProvider client={client}>
      <ApprovalDrawer claimNo={claimNo} onClose={onClose} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), onClose, client, ...view };
}

/** The drawer once the claim is in. */
const drawer = () => screen.findByRole("dialog", { name: ACTIVITY });
const standing = () => screen.getByRole("status", { name: "Where it stands" });
const rejectButton = () => screen.queryByRole("button", { name: "Reject" });
const approveButton = () => screen.queryByRole("button", { name: "Approve" });
const dialogNamed = (name: string) => screen.queryByRole("dialog", { name });

/** What the details list gives for a label such as "Date completed". */
const detail = (label: string): string => {
  const term = within(screen.getByRole("dialog")).getByText(label, {
    selector: "dt",
  });
  return term.nextElementSibling?.textContent ?? "";
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  server.claim = waiting;
  server.fail = undefined;
  http.authedGet.mockReset().mockImplementation(async (url: string) => {
    if (server.fail) throw server.fail;
    if (url !== rewardsServiceUrls.approvalClaim(server.claim.claimNo)) throw new Error(`Unexpected GET ${url}`);
    return server.claim;
  });
  http.authedPost.mockReset().mockImplementation(async (url: string) => {
    if (url === rewardsServiceUrls.approvalApproval(server.claim.claimNo)) server.claim = approvedNow;
    else if (url === rewardsServiceUrls.approvalRejection(server.claim.claimNo)) server.claim = rejectedNow;
    else throw new Error(`Unexpected POST ${url}`);
    return server.claim;
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ApprovalDrawer", () => {
  describe("the drawer", () => {
    it("is a dialog named by the activity, with the claim number, the state and the path", async () => {
      renderDrawer();
      const dialog = await drawer();
      expect(within(dialog).getByText("RW-0012")).toBeInTheDocument();
      expect(within(dialog).getByText("Waiting")).toBeInTheDocument();
      expect(within(dialog).getByRole("heading", { level: 2, name: ACTIVITY })).toBeInTheDocument();
      expect(within(dialog).getByText("Learning › Certifications")).toBeInTheDocument();
    });

    it("asks GET /approvals/claims/{claimNo} for the claim it is opened on, and nothing else", async () => {
      renderDrawer();
      await drawer();
      expect(gets()).toEqual([rewardsServiceUrls.approvalClaim("RW-0012")]);
    });

    it("holds the drawer with a loading state until the claim arrives", async () => {
      renderDrawer();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByLabelText("Loading the claim")).toBeInTheDocument();
      await drawer();
      expect(screen.queryByLabelText("Loading the claim")).not.toBeInTheDocument();
    });

    it("moves focus into the dialog when it opens", async () => {
      renderDrawer();
      const dialog = await drawer();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    });

    it("closes with its Close button", async () => {
      const { user, onClose } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("closes with Escape", async () => {
      const { user, onClose } = renderDrawer();
      await drawer();
      await user.keyboard("{Escape}");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("names the browser tab after the claim, never after the claimant, and gives the tab back", async () => {
      const { unmount } = renderDrawer();
      await drawer();
      expect(document.title).toBe("RW-0012 · Rewards · One App");
      expect(document.title).not.toContain("@");
      expect(document.title).not.toContain("Sam");
      unmount();
      expect(document.title).toBe("One App");
    });
  });

  describe("a waiting claim", () => {
    it("shows the claimant, how long it has waited, who it was routed to, and its history", async () => {
      renderDrawer();
      const dialog = await drawer();
      expect(detail("Employee")).toContain("Sam Shopper");
      expect(detail("Employee")).toContain("sam.shopper@example.com");
      expect(standing()).toHaveTextContent("Waiting for a decision since 3 Dec 2026 (5 days).");
      expect(detail("Routed to")).toBe("Nimal Perera (lead)");
      expect(within(dialog).getByText("Sent by Sam Shopper")).toBeInTheDocument();
    });

    it("says under a day for a claim sent a moment ago", async () => {
      vi.setSystemTime(new Date(2026, 11, 3, 13, 0));
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("Waiting for a decision since 3 Dec 2026 (under a day).");
    });

    it("lists the coins, the dates and the wallet the coins go to", async () => {
      renderDrawer();
      await drawer();
      expect(detail("Coins")).toBe("10");
      expect(detail("Date completed")).toBe("2 Dec 2026");
      expect(detail("Sent")).toBe("3 Dec 2026");
      expect(detail("Pay to")).toBe("Wallet …8F3A");
    });

    it("names who it was routed to for each kind of approver", async () => {
      server.claim = {
        ...waiting,
        approver: { kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: "Phoenix" },
      };
      renderDrawer();
      await drawer();
      expect(detail("Routed to")).toBe("Phoenix organizers or People Operations");
    });

    it("names the hackathon a claim was for", async () => {
      server.claim = { ...waiting, eventName: "Choreo Hack 2027" };
      renderDrawer();
      await drawer();
      expect(detail("Event")).toBe("Choreo Hack 2027");
    });

    it("has no event row for a claim that names none", async () => {
      renderDrawer();
      await drawer();
      expect(
        within(screen.getByRole("dialog")).queryByText("Event", {
          selector: "dt",
        }),
      ).not.toBeInTheDocument();
    });

    it("shows the email as text in the body, and nowhere as a link", async () => {
      renderDrawer();
      const dialog = await drawer();
      expect(within(dialog).getByText("sam.shopper@example.com")).toBeInTheDocument();
      expect(dialog.querySelector('a[href^="mailto:"]')).toBeNull();
    });

    it("shows the email once for a claimant whose token gave no name", async () => {
      server.claim = {
        ...waiting,
        employee: { name: null, email: "sam.shopper@example.com" },
      };
      renderDrawer();
      const dialog = await drawer();
      expect(within(dialog).getAllByText("sam.shopper@example.com")).toHaveLength(1);
      expect(detail("Employee")).toBe("sam.shopper@example.com");
    });

    it("shows the note as text, keeping its lines, never as markup", async () => {
      server.claim = {
        ...waiting,
        note: "Line one\n<img src=x onerror=alert(1)>",
      };
      renderDrawer();
      const dialog = await drawer();
      const note = within(dialog).getByRole("region", {
        name: "Employee's note",
      });
      expect(note).toHaveTextContent("Line one <img src=x onerror=alert(1)>");
      expect(dialog.querySelector("img")).toBeNull();
    });

    it("shows the claimant's name as text, never as markup", async () => {
      server.claim = {
        ...waiting,
        employee: { name: "<b>Sam</b>", email: "sam.shopper@example.com" },
      };
      renderDrawer();
      const dialog = await drawer();
      expect(within(dialog).getByText("<b>Sam</b>")).toBeInTheDocument();
      expect(dialog.querySelector("b")).toBeNull();
    });
  });

  describe("the evidence", () => {
    it("opens a file in a new tab from its signed URL, named by the file", async () => {
      renderDrawer();
      await drawer();
      const link = screen.getByRole("link", { name: "certificate.pdf" });
      expect(link).toHaveAttribute(
        "href",
        "https://storage.example.com/rewards-evidence/certificate.pdf?sig=test",
      );
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    });

    it("shows a user's https link as a link, and an http one as text that is never one to click", async () => {
      server.claim = {
        ...waiting,
        links: ["https://example.com/badge/123", "http://insecure.example/badge"],
      };
      renderDrawer();
      await drawer();
      const evidence = screen.getByRole("region", { name: "Evidence" });
      const link = within(evidence).getByRole("link", {
        name: "https://example.com/badge/123",
      });
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect(within(evidence).getByText("http://insecure.example/badge")).toBeInTheDocument();
      expect(
        within(evidence).queryByRole("link", {
          name: "http://insecure.example/badge",
        }),
      ).not.toBeInTheDocument();
      expect(evidence.querySelectorAll('a[href^="http:"]')).toHaveLength(0);
    });

    it("has no evidence section for a claim sent with neither files nor links", async () => {
      server.claim = { ...waiting, evidence: [], links: [] };
      renderDrawer();
      await drawer();
      expect(screen.queryByRole("region", { name: "Evidence" })).not.toBeInTheDocument();
    });
  });

  describe("a claim already decided", () => {
    it("shows the decision when an email link opens a claim that was approved", async () => {
      server.claim = approved;
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("Approved by Nimal Perera on 6 Mar 2027.");
      expect(within(screen.getByRole("dialog")).getByText("Approved")).toBeInTheDocument();
      expect(screen.getByText("Approved by Nimal Perera")).toBeInTheDocument();
    });

    it("shows who rejected a claim and when, with the reason in a box of its own", async () => {
      server.claim = rejected;
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("Rejected by Nimal Perera on 6 Feb 2027.");
      expect(within(standing()).getByText("Reason:")).toBeInTheDocument();
      expect(standing()).toHaveTextContent("Reason: Certificate is not job-related");
    });

    it("takes the reason from the decision, not from the history, which carries none", async () => {
      server.claim = rejected;
      renderDrawer();
      const dialog = await drawer();
      const history = within(dialog).getByRole("region", { name: "History" });
      expect(history).toHaveTextContent("Rejected by Nimal Perera");
      expect(history).not.toHaveTextContent("Certificate is not job-related");
    });

    it("rejects without a name when the decision has none, and without a reason box when it has none", async () => {
      server.claim = {
        ...rejected,
        decision: {
          outcome: "REJECTED",
          reason: null,
          byName: null,
          at: noon(2027, 2, 6),
        },
      };
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("Rejected on 6 Feb 2027.");
      expect(within(standing()).queryByText("Reason:")).not.toBeInTheDocument();
    });

    it("says who withdrew a withdrawn claim, and when", async () => {
      server.claim = withdrawn;
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("Sam Shopper withdrew this claim on 9 Dec 2026.");
    });

    it("names the claimant by their email when they have no name", async () => {
      server.claim = {
        ...withdrawn,
        employee: { name: null, email: "sam.shopper@example.com" },
      };
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("sam.shopper@example.com withdrew this claim on 9 Dec 2026.");
    });

    it("gives each state a mark as well as words", async () => {
      server.claim = rejected;
      renderDrawer();
      await drawer();
      expect(standing().querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    });
  });

  describe("the history", () => {
    it("is an ordered list, oldest first, with who and when", async () => {
      server.claim = approved;
      renderDrawer();
      const dialog = await drawer();
      const history = within(within(dialog).getByRole("region", { name: "History" })).getByRole("list");
      expect(history.tagName).toBe("OL");
      const items = within(history).getAllByRole("listitem");
      expect(items).toHaveLength(2);
      expect(items[0]).toHaveTextContent("Sent by Sam Shopper");
      expect(items[0]).toHaveTextContent("3 Dec 2026, 09:05");
      expect(items[1]).toHaveTextContent("Approved by Nimal Perera");
      expect(items[1]).toHaveTextContent("6 Mar 2027, 11:20");
    });

    it("shows an event whose name the token did not carry as the bare verb, and still draws the drawer", async () => {
      server.claim = approvalClaim({
        ...waiting,
        history: [{ type: "SUBMITTED", at: at(2026, 12, 3, 9, 5), by: null }],
      });
      renderDrawer();
      const dialog = await drawer();
      const items = within(within(dialog).getByRole("region", { name: "History" })).getAllByRole("listitem");
      expect(items).toHaveLength(1);
      expect(items[0]).toHaveTextContent(/^Sent3 Dec 2026, 09:05$/);
      expect(items[0]).not.toHaveTextContent("null");
      expect(rejectButton()).toBeInTheDocument();
    });
  });

  describe("a claim number that is not one", () => {
    it("says so, and makes no request", async () => {
      renderDrawer("RW-12x");
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByText("RW-12x isn't a claim number.")).toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(http.authedGet).not.toHaveBeenCalled();
      expect(screen.queryByLabelText("Loading the claim")).not.toBeInTheDocument();
    });

    it("names the tab for a claim, not for the text that was typed", () => {
      renderDrawer("<img src=x>");
      expect(document.title).toBe("Claim · Rewards · One App");
    });

    it("can still be closed", async () => {
      const { user, onClose } = renderDrawer("RW-12x");
      await user.click(screen.getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("shows what was typed as text only, and not all of a very long one", () => {
      renderDrawer("<img src=x onerror=alert(1)>");
      const dialog = screen.getByRole("dialog");
      expect(dialog.querySelector("img")).toBeNull();
      expect(dialog).toHaveTextContent("<img src=x onerror=alert(1)> isn't a claim number.");
      cleanup();

      renderDrawer("RW-".padEnd(500, "x"));
      expect(screen.getByRole("dialog").textContent?.length).toBeLessThan(200);
    });
  });

  describe("a claim that cannot be shown", () => {
    it("says it could not be found for a claim that is unknown or not the reader's (404)", async () => {
      server.fail = failure(404, "Claim not found", undefined, "RW-0099");
      renderDrawer("RW-0099");
      expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 2, name: "Claim details" })).toBeInTheDocument();
    });

    it("tells the claimant their own claim is for someone else to decide (403 own_claim)", async () => {
      server.fail = failure(403, "You can't decide your own claim.", "own_claim");
      renderDrawer();
      expect(await screen.findByText("This is your own claim, so someone else decides it.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
      expect(screen.queryByText(/Couldn't load this claim/)).not.toBeInTheDocument();
    });

    it("says what failed for any other error, and Retry asks again", async () => {
      server.fail = failure(503, "Rewards is busy.");
      const { user } = renderDrawer();
      expect(await screen.findByText(/Couldn't load this claim\. Rewards is busy\./)).toBeInTheDocument();

      server.fail = undefined;
      await user.click(screen.getByRole("button", { name: "Retry" }));
      expect(await drawer()).toBeInTheDocument();
      expect(screen.queryByText(/Couldn't load this claim/)).not.toBeInTheDocument();
    });

    it("treats a 403 with another code as a failure to load, not as the reader's own claim", async () => {
      server.fail = failure(403, "Not allowed.", "forbidden");
      renderDrawer();
      expect(await screen.findByText(/Couldn't load this claim\. Not allowed\./)).toBeInTheDocument();
      expect(screen.queryByText("This is your own claim, so someone else decides it.")).not.toBeInTheDocument();
    });
  });

  describe("a claim that is asked for again", () => {
    const busy = () => failure(503, "Rewards is busy.");

    it("replaces the claim it has with the not-found notice when the refresh answers 404", async () => {
      const { client } = renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("Waiting for a decision since 3 Dec 2026 (5 days).");

      // It is no longer the reader's to see (reassigned, or decided by someone else), so it is no longer shown.
      server.fail = failure(404, "Claim not found");
      await act(() => client.invalidateQueries({ queryKey: CLAIM_KEY }));

      expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).queryByText("Sam Shopper")).not.toBeInTheDocument();
      expect(within(dialog).queryByText("sam.shopper@example.com")).not.toBeInTheDocument();
      expect(screen.queryByRole("status", { name: "Where it stands" })).not.toBeInTheDocument();
      expect(
        within(dialog).getByRole("heading", {
          level: 2,
          name: "Claim details",
        }),
      ).toBeInTheDocument();
      expect(within(dialog).queryByText("Waiting")).not.toBeInTheDocument();
      expect(screen.queryByText(/Couldn't refresh this claim/)).not.toBeInTheDocument();
    });

    it("does not show a claim it had cached when opened over one and the refresh answers 404", async () => {
      const client = newClient();
      // Cached long ago, so it is stale and the drawer asks again on opening.
      client.setQueryData(CLAIM_KEY, waiting, { updatedAt: 0 });
      server.fail = failure(404, "Claim not found");
      renderDrawer("RW-0012", client);

      expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
      expect(screen.queryByText("Sam Shopper")).not.toBeInTheDocument();
      expect(screen.queryByRole("status", { name: "Where it stands" })).not.toBeInTheDocument();
    });

    it("keeps the claim it has and says it couldn't refresh it, and Retry asks again", async () => {
      const { user, client } = renderDrawer();
      await drawer();
      expect(screen.queryByText(/Couldn't refresh this claim/)).not.toBeInTheDocument();

      server.fail = busy();
      await act(() => client.invalidateQueries({ queryKey: CLAIM_KEY }));
      expect(await screen.findByText(/Couldn't refresh this claim\. Rewards is busy\./)).toBeInTheDocument();
      // What was loaded stays: the claim and where it stands.
      expect(screen.getByRole("dialog", { name: ACTIVITY })).toBeInTheDocument();
      expect(standing()).toHaveTextContent("Waiting for a decision since 3 Dec 2026 (5 days).");
      expect(screen.queryByText(/Couldn't load this claim/)).not.toBeInTheDocument();
      expect(screen.queryByText(NOT_FOUND)).not.toBeInTheDocument();

      server.claim = approved;
      server.fail = undefined;
      await user.click(screen.getByRole("button", { name: "Retry" }));
      expect(await screen.findByText("Approved by Nimal Perera on 6 Mar 2027.")).toBeInTheDocument();
      expect(screen.queryByText(/Couldn't refresh this claim/)).not.toBeInTheDocument();
    });

    it("shows a claim that was decided since it was last read, once the refresh brings the decision", async () => {
      const { client } = renderDrawer();
      await drawer();

      server.claim = approved;
      await act(() => client.invalidateQueries({ queryKey: CLAIM_KEY }));
      expect(await screen.findByText("Approved by Nimal Perera on 6 Mar 2027.")).toBeInTheDocument();
      expect(within(screen.getByRole("dialog")).queryByText("Waiting")).not.toBeInTheDocument();
    });
  });

  describe("rejecting", () => {
    const refusal = (status: number, message: string, errorCode?: string) =>
      new HttpError(rewardsServiceUrls.approvalRejection("RW-0012"), status, JSON.stringify({ message, errorCode }));
    const LIST_KEYS = [
      ["rewards", "nimal", "approvals", "mine", "", ""],
      ["rewards", "nimal", "approvals", "waiting", "", ""],
      ["rewards", "nimal", "approvals", "decided", "", ""],
    ];
    const isStale = (client: QueryClient, key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated === true;

    /** Opens the question and types a reason into it. */
    async function askToReject(user: ReturnType<typeof userEvent.setup>, reason = "Not job-related") {
      await user.click(screen.getByRole("button", { name: "Reject" }));
      const dialog = screen.getByRole("dialog", { name: "Reject RW-0012?" });
      await user.type(within(dialog).getByRole("textbox", { name: /^Reason/ }), reason);
      return dialog;
    }
    const confirm = (user: ReturnType<typeof userEvent.setup>) =>
      user.click(
        within(screen.getByRole("dialog", { name: "Reject RW-0012?" })).getByRole("button", { name: "Reject" }),
      );

    it("offers Reject, and nothing is asked until it is pressed", async () => {
      renderDrawer();
      await drawer();
      expect(rejectButton()).toBeInTheDocument();
      expect(rejectButton()).toBeEnabled();
      expect(dialogNamed("Reject RW-0012?")).not.toBeInTheDocument();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("asks first, naming the claim, and Cancel leaves the claim alone with focus back on Reject", async () => {
      const { user } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Reject" }));
      const dialog = screen.getByRole("dialog", { name: "Reject RW-0012?" });
      expect(dialog).toHaveTextContent("Sam Shopper sees your reason and can send a new claim.");
      expect(dialog).toHaveTextContent("Rejections are final");
      expect(http.authedPost).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(dialogNamed("Reject RW-0012?")).not.toBeInTheDocument());
      expect(http.authedPost).not.toHaveBeenCalled();
      await waitFor(() => expect(rejectButton()).toHaveFocus());
      expect(standing()).not.toHaveFocus();
    });

    it("Escape closes the question, not the drawer", async () => {
      const { user, onClose } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Reject" }));
      await user.keyboard("{Escape}");
      await waitFor(() => expect(dialogNamed("Reject RW-0012?")).not.toBeInTheDocument());
      expect(onClose).not.toHaveBeenCalled();
    });

    it("rejects the claim, then shows who rejected it and why, takes focus, and has no Reject button", async () => {
      const { user, onClose } = renderDrawer();
      await drawer();
      await askToReject(user);
      await confirm(user);

      await waitFor(() => expect(standing()).toHaveTextContent("Rejected by Nimal Perera on 8 Dec 2026."));
      expect(standing()).toHaveTextContent("Reason: Not job-related");
      expect(within(screen.getByRole("dialog")).getByText("Rejected")).toBeInTheDocument();
      await waitFor(() => expect(dialogNamed("Reject RW-0012?")).not.toBeInTheDocument());
      await waitFor(() => expect(standing()).toHaveFocus());
      expect(rejectButton()).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("sends the version of the claim as it was opened, with the reason", async () => {
      server.claim = { ...waiting, version: 3 };
      const { user } = renderDrawer();
      await drawer();
      await askToReject(user, "Certificate is not job-related");
      await confirm(user);

      await waitFor(() => expect(posts()).toEqual([rewardsServiceUrls.approvalRejection("RW-0012")]));
      expect(http.authedPost).toHaveBeenCalledWith(rewardsServiceUrls.approvalRejection("RW-0012"), "token", {
        version: 3,
        reason: "Certificate is not job-related",
      });
    });

    it("shows the answer at once, without asking for the claim again, and refreshes all three lists", async () => {
      const { user, client } = renderDrawer();
      for (const key of LIST_KEYS) client.setQueryData(key, { pages: [], pageParams: [] });
      await drawer();
      await askToReject(user);
      await confirm(user);
      await screen.findByText("Rejected by Nimal Perera on 8 Dec 2026.");

      // The answer is the whole claim with its signed file URLs, so it seeds the detail and nothing asks again.
      expect(client.getQueryData(CLAIM_KEY)).toEqual(rejectedNow);
      expect(gets()).toEqual([rewardsServiceUrls.approvalClaim("RW-0012")]);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
    });

    it("shows no toast and no alert for a decision", async () => {
      const { user } = renderDrawer();
      await drawer();
      await askToReject(user);
      await confirm(user);
      await screen.findByText("Rejected by Nimal Perera on 8 Dec 2026.");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("keeps the question open with the reason on the field when the backend refuses the reason", async () => {
      http.authedPost.mockReset().mockRejectedValue(refusal(400, "Too long.", "reason_too_long"));
      const { user } = renderDrawer();
      await drawer();
      const dialog = await askToReject(user);
      await confirm(user);

      expect(await within(dialog).findByText(REASON_TOO_LONG_COPY)).toBeInTheDocument();
      expect(within(dialog).getByRole("textbox", { name: /^Reason/ })).toHaveValue("Not job-related");
      // Nothing was decided, so nothing behind the question changed.
      expect(gets()).toHaveLength(1);
      // The drawer is hidden from the reader while the question is open, but it is there and unchanged.
      expect(screen.getByRole("status", { name: "Where it stands", hidden: true })).toHaveTextContent(
        "Waiting for a decision",
      );
    });

    it("keeps the claim as it was, and the question open, for any other failure", async () => {
      http.authedPost.mockReset().mockRejectedValue(refusal(503, "Rewards is busy."));
      const { user, client } = renderDrawer();
      for (const key of LIST_KEYS) client.setQueryData(key, { pages: [], pageParams: [] });
      await drawer();
      const dialog = await askToReject(user);
      await confirm(user);

      expect(await within(dialog).findByText("Rewards is busy.")).toBeInTheDocument();
      expect(gets()).toHaveLength(1);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(false);
      expect(screen.getByRole("dialog", { name: "Reject RW-0012?" })).toBeInTheDocument();
    });

    describe("when another approver decided first", () => {
      /** The approver decided while the question was open; the claim is read again once the refusal comes. */
      async function loseTo(claim: RewardsApprovalClaim, error: Error) {
        const view = renderDrawer();
        for (const key of LIST_KEYS) view.client.setQueryData(key, { pages: [], pageParams: [] });
        await drawer();
        const dialog = await askToReject(view.user);
        server.claim = claim;
        http.authedPost.mockReset().mockRejectedValue(error);
        await confirm(view.user);
        return { ...view, dialog };
      }
      const alreadyApproved = () => refusal(409, "This claim was already approved by Nimal Perera.", "already_decided");

      it("shows who decided first, and the decision, with no Reject button", async () => {
        await loseTo(approved, alreadyApproved());

        expect(await screen.findByText("Approved by Nimal Perera on 6 Mar 2027.")).toBeInTheDocument();
        expect(screen.getByText("This claim was already approved by Nimal Perera.")).toBeInTheDocument();
        await waitFor(() => expect(dialogNamed("Reject RW-0012?")).not.toBeInTheDocument());
        expect(rejectButton()).not.toBeInTheDocument();
        expect(within(screen.getByRole("dialog")).getByText("Approved")).toBeInTheDocument();
        expect(gets()).toEqual([
          rewardsServiceUrls.approvalClaim("RW-0012"),
          rewardsServiceUrls.approvalClaim("RW-0012"),
        ]);
      });

      it("keeps the message in an info alert with Dismiss, and the decision stays when it is dismissed", async () => {
        const { user } = await loseTo(approved, alreadyApproved());

        const message = await screen.findByText("This claim was already approved by Nimal Perera.");
        const alert = message.closest('[role="alert"]') as HTMLElement;
        expect(alert).toHaveClass("MuiAlert-standardInfo");
        await user.click(within(alert).getByRole("button", { name: "Dismiss" }));
        expect(screen.queryByText("This claim was already approved by Nimal Perera.")).not.toBeInTheDocument();
        expect(screen.getByText("Approved by Nimal Perera on 6 Mar 2027.")).toBeInTheDocument();
      });

      it("moves focus to Where it stands, as the Reject button it was on is gone", async () => {
        await loseTo(approved, alreadyApproved());
        await screen.findByText("Approved by Nimal Perera on 6 Mar 2027.");
        await waitFor(() => expect(standing()).toHaveFocus());
      });

      it("marks all three lists stale, as a decision of one's own does", async () => {
        const { client } = await loseTo(approved, alreadyApproved());
        await screen.findByText("Approved by Nimal Perera on 6 Mar 2027.");
        for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
      });

      it("shows a rejection by someone else the same way", async () => {
        const first = { ...rejected, decision: { ...rejected.decision!, at: noon(2026, 12, 8) } };
        await loseTo(first, refusal(409, "This claim was already rejected by Nimal Perera.", "already_decided"));

        expect(await screen.findByText("This claim was already rejected by Nimal Perera.")).toBeInTheDocument();
        expect(await screen.findByText("Rejected by Nimal Perera on 8 Dec 2026.")).toBeInTheDocument();
        expect(rejectButton()).not.toBeInTheDocument();
      });
    });

    it("shows that the employee withdrew first, and the withdrawn claim, with no Reject button", async () => {
      const view = renderDrawer();
      await drawer();
      await askToReject(view.user);
      server.claim = withdrawn;
      http.authedPost
        .mockReset()
        .mockRejectedValue(refusal(409, "The employee withdrew this claim.", "claim_withdrawn"));
      await confirm(view.user);

      expect(await screen.findByText("The employee withdrew this claim.")).toBeInTheDocument();
      expect(await screen.findByText("Sam Shopper withdrew this claim on 9 Dec 2026.")).toBeInTheDocument();
      expect(rejectButton()).not.toBeInTheDocument();
      await waitFor(() => expect(standing()).toHaveFocus());
    });

    it("says the claim changed for a stale version, and a second try sends the version it now has", async () => {
      const { user } = renderDrawer();
      await drawer();
      await askToReject(user);
      // Someone edited the claim while the question was open: still waiting, a newer version.
      server.claim = { ...waiting, version: 2 };
      http.authedPost.mockReset().mockRejectedValue(refusal(409, "Server words.", "state_conflict"));
      await confirm(user);

      expect(
        await screen.findByText("This claim changed since you opened it. Reload it and try again."),
      ).toBeInTheDocument();
      expect(screen.queryByText("This claim is no longer waiting, so it can't be withdrawn.")).not.toBeInTheDocument();
      await waitFor(() => expect(dialogNamed("Reject RW-0012?")).not.toBeInTheDocument());
      expect(gets()).toHaveLength(2);
      // It is still waiting, so it can still be decided, on the version it now has.
      http.authedPost.mockReset().mockImplementation(async () => {
        server.claim = rejectedNow;
        return server.claim;
      });
      await askToReject(user);
      await confirm(user);
      await screen.findByText("Rejected by Nimal Perera on 8 Dec 2026.");
      expect(http.authedPost).toHaveBeenCalledWith(rewardsServiceUrls.approvalRejection("RW-0012"), "token", {
        version: 2,
        reason: "Not job-related",
      });
    });

    it("reads the claim again after a 404, which is no longer the reader's, and says it cannot be found", async () => {
      const { user, client } = renderDrawer();
      for (const key of LIST_KEYS) client.setQueryData(key, { pages: [], pageParams: [] });
      await drawer();
      await askToReject(user);
      // Moved to another approver while the question was open.
      server.fail = failure(404, "The requested resource was not found!");
      http.authedPost.mockReset().mockRejectedValue(refusal(404, "The requested resource was not found!"));
      await confirm(user);

      expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
      await waitFor(() => expect(dialogNamed("Reject RW-0012?")).not.toBeInTheDocument());
      expect(rejectButton()).not.toBeInTheDocument();
      expect(screen.queryByRole("status", { name: "Where it stands" })).not.toBeInTheDocument();
      expect(gets()).toHaveLength(2);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
    });

    it("puts focus on the not-found notice after a 404, and shows no generic backend message beside it", async () => {
      const { user } = renderDrawer();
      await drawer();
      await askToReject(user);
      server.fail = failure(404, "The requested resource was not found!");
      http.authedPost.mockReset().mockRejectedValue(refusal(404, "The requested resource was not found!"));
      await confirm(user);

      const notice = (await screen.findByText(NOT_FOUND)).closest('[role="alert"]') as HTMLElement;
      expect(screen.queryByText("The requested resource was not found!")).not.toBeInTheDocument();
      await waitFor(() => expect(dialogNamed("Reject RW-0012?")).not.toBeInTheDocument());
      await waitFor(() => expect(notice).toHaveFocus());
      expect(document.body).not.toHaveFocus();
    });
  });

  describe("approving", () => {
    const refusal = (status: number, message: string, errorCode?: string) =>
      new HttpError(rewardsServiceUrls.approvalApproval("RW-0012"), status, JSON.stringify({ message, errorCode }));
    const LIST_KEYS = [
      ["rewards", "nimal", "approvals", "mine", "", ""],
      ["rewards", "nimal", "approvals", "waiting", "", ""],
      ["rewards", "nimal", "approvals", "decided", "", ""],
    ];
    const PAYOUT_KEYS = [
      ["rewards", "nimal", "admin", "payments", "all", ""],
      ["rewards", "nimal", "admin", "treasury"],
    ];
    const isStale = (client: QueryClient, key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated === true;
    const questionName = "Approve RW-0012?";

    /** Opens the question. */
    async function askToApprove(user: ReturnType<typeof userEvent.setup>) {
      await user.click(screen.getByRole("button", { name: "Approve" }));
      return screen.getByRole("dialog", { name: questionName });
    }
    const confirm = (user: ReturnType<typeof userEvent.setup>) =>
      user.click(within(screen.getByRole("dialog", { name: questionName })).getByRole("button", { name: "Approve" }));

    it("offers Approve before Reject, and nothing is asked until one is pressed", async () => {
      renderDrawer();
      await drawer();
      const buttons = within(screen.getByRole("dialog")).getAllByRole("button", { name: /^(Approve|Reject)$/ });
      expect(buttons.map((b) => b.textContent)).toEqual(["Approve", "Reject"]);
      expect(approveButton()).toBeEnabled();
      expect(dialogNamed(questionName)).not.toBeInTheDocument();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("asks first, naming the coins, the claimant and the wallet, and Cancel leaves the claim alone", async () => {
      const { user } = renderDrawer();
      await drawer();
      const dialog = await askToApprove(user);
      expect(dialog).toHaveTextContent("10 coins go to Sam Shopper's wallet …8F3A.");
      expect(dialog).toHaveTextContent("Approvals are final");
      expect(http.authedPost).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(dialogNamed(questionName)).not.toBeInTheDocument());
      expect(http.authedPost).not.toHaveBeenCalled();
      await waitFor(() => expect(approveButton()).toHaveFocus());
      expect(standing()).toHaveTextContent("Waiting for a decision");
    });

    it("Escape closes the question, not the drawer", async () => {
      const { user, onClose } = renderDrawer();
      await drawer();
      await askToApprove(user);
      await user.keyboard("{Escape}");
      await waitFor(() => expect(dialogNamed(questionName)).not.toBeInTheDocument());
      expect(onClose).not.toHaveBeenCalled();
    });

    it("approves the claim, then shows who approved it and that the coins are on the way, with focus", async () => {
      const { user, onClose } = renderDrawer();
      await drawer();
      await askToApprove(user);
      await confirm(user);

      await waitFor(() => expect(standing()).toHaveTextContent("Approved by Nimal Perera on 8 Dec 2026."));
      expect(standing()).toHaveTextContent("Coins on the way.");
      expect(within(screen.getByRole("dialog")).getByText("Approved")).toBeInTheDocument();
      await waitFor(() => expect(dialogNamed(questionName)).not.toBeInTheDocument());
      await waitFor(() => expect(standing()).toHaveFocus());
      expect(approveButton()).not.toBeInTheDocument();
      expect(rejectButton()).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("says how many coins were paid, to which wallet and when, when the answer says they arrived", async () => {
      http.authedPost.mockReset().mockImplementation(async () => (server.claim = approvedAndPaid));
      const { user } = renderDrawer();
      await drawer();
      await askToApprove(user);
      await confirm(user);

      await waitFor(() => expect(standing()).toHaveTextContent("Approved by Nimal Perera on 8 Dec 2026."));
      expect(standing()).toHaveTextContent("10 coins paid to …8F3A on 8 Dec 2026.");
      expect(standing()).not.toHaveTextContent("Coins on the way.");
      expect(approveButton()).not.toBeInTheDocument();
      expect(rejectButton()).not.toBeInTheDocument();
    });

    it("sends the version of the claim as it was opened", async () => {
      server.claim = { ...waiting, version: 3 };
      const { user } = renderDrawer();
      await drawer();
      await askToApprove(user);
      await confirm(user);

      await waitFor(() => expect(posts()).toEqual([rewardsServiceUrls.approvalApproval("RW-0012")]));
      expect(http.authedPost).toHaveBeenCalledWith(rewardsServiceUrls.approvalApproval("RW-0012"), "token", {
        version: 3,
      });
    });

    it("shows the answer at once, without asking for the claim again, and refreshes lists and payout", async () => {
      const { user, client } = renderDrawer();
      for (const key of [...LIST_KEYS, ...PAYOUT_KEYS]) client.setQueryData(key, { pages: [], pageParams: [] });
      await drawer();
      await askToApprove(user);
      await confirm(user);
      await screen.findByText("Approved by Nimal Perera on 8 Dec 2026.");

      expect(client.getQueryData(CLAIM_KEY)).toEqual(approvedNow);
      expect(gets()).toEqual([rewardsServiceUrls.approvalClaim("RW-0012")]);
      for (const key of [...LIST_KEYS, ...PAYOUT_KEYS]) expect(isStale(client, key)).toBe(true);
    });

    it("shows no toast and no alert for a decision", async () => {
      const { user } = renderDrawer();
      await drawer();
      await askToApprove(user);
      await confirm(user);
      await screen.findByText("Approved by Nimal Perera on 8 Dec 2026.");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    describe("the payout that follows", () => {
      /**
       * The clock runs on as it does in life, so the dialogs and the clicks go on working, and a test can also move
       * it forward by a minute at a time. The date stays where the other cases leave it.
       */
      const startClock = () => {
        vi.useFakeTimers({
          toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"],
          shouldAdvanceTime: true,
        });
        vi.setSystemTime(NOW);
      };
      const advance = (ms: number) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(ms);
        });
      /** Approves the claim, and waits for the drawer to show the approval: the claim has been read once. */
      async function approve(user: ReturnType<typeof userEvent.setup>) {
        await drawer();
        await askToApprove(user);
        await confirm(user);
        await screen.findByText("Approved by Nimal Perera on 8 Dec 2026.");
        expect(standing()).toHaveTextContent("Coins on the way.");
        expect(gets()).toHaveLength(1);
      }

      it("reads the claim once more about 45 seconds on, so it turns to paid without a reload", async () => {
        startClock();
        const { user } = renderDrawer();
        await approve(user);

        // The retry job has paid it meanwhile.
        server.claim = approvedAndPaid;
        await advance(30_000);
        expect(gets()).toHaveLength(1);
        expect(standing()).toHaveTextContent("Coins on the way.");

        await advance(20_000);
        await waitFor(() => expect(standing()).toHaveTextContent("10 coins paid to …8F3A on 8 Dec 2026."));
        expect(standing()).not.toHaveTextContent("Coins on the way.");
        expect(gets()).toHaveLength(2);
      });

      it("marks Decided by Me stale too, so its row behind the drawer turns paid as well", async () => {
        startClock();
        const { user, client } = renderDrawer();
        await approve(user);
        // The approval itself marked the list stale; this is what the read 45 seconds on must do again.
        const decided = ["rewards", "nimal", "approvals", "decided", "", ""];
        client.setQueryData(decided, { pages: [], pageParams: [] });
        expect(client.getQueryState(decided)?.isInvalidated).toBe(false);

        await advance(30_000);
        expect(client.getQueryState(decided)?.isInvalidated).toBe(false);
        await advance(20_000);
        expect(client.getQueryState(decided)?.isInvalidated).toBe(true);
      });

      it("reads it once, and not again and again", async () => {
        startClock();
        const { user } = renderDrawer();
        await approve(user);

        await advance(5 * 60_000);
        expect(gets()).toHaveLength(2);
      });

      it("does not read it after the drawer is closed", async () => {
        startClock();
        const { user, unmount, client } = renderDrawer();
        await approve(user);

        unmount();
        await advance(2 * 60_000);
        expect(gets()).toHaveLength(1);
        // With the drawer gone nothing watches the claim, so a read that was not cancelled would only mark it stale.
        expect(client.getQueryState(CLAIM_KEY)?.isInvalidated).toBe(false);
      });

      it("does not read it for an approval that was refused", async () => {
        startClock();
        http.authedPost.mockReset().mockRejectedValue(refusal(500, "Rewards is busy."));
        const { user } = renderDrawer();
        await drawer();
        await askToApprove(user);
        await confirm(user);
        await within(screen.getByRole("dialog", { name: questionName })).findByText("Rewards is busy.");

        await advance(5 * 60_000);
        expect(gets()).toHaveLength(1);
      });
    });

    it("keeps the claim as it was, and the question open, for a failure that stored nothing", async () => {
      http.authedPost.mockReset().mockRejectedValue(refusal(500, "Rewards is busy."));
      const { user, client } = renderDrawer();
      for (const key of LIST_KEYS) client.setQueryData(key, { pages: [], pageParams: [] });
      await drawer();
      const dialog = await askToApprove(user);
      await confirm(user);

      expect(await within(dialog).findByText("Rewards is busy.")).toBeInTheDocument();
      expect(gets()).toHaveLength(1);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(false);
      expect(screen.getByRole("dialog", { name: questionName })).toBeInTheDocument();
    });

    describe("when another approver decided first", () => {
      /** The other approver decided while the question was open; the claim is read again once the refusal comes. */
      async function loseTo(claim: RewardsApprovalClaim, error: Error) {
        const view = renderDrawer();
        for (const key of LIST_KEYS) view.client.setQueryData(key, { pages: [], pageParams: [] });
        await drawer();
        await askToApprove(view.user);
        server.claim = claim;
        http.authedPost.mockReset().mockRejectedValue(error);
        await confirm(view.user);
        return view;
      }
      const alreadyRejected = () =>
        refusal(409, "This claim was already rejected by Nimal Perera.", "already_decided");
      const rejectedFirst = { ...rejected, decision: { ...rejected.decision!, at: noon(2026, 12, 8) } };

      it("second approval shows who decided first, in the drawer's alert, and the claim as it now is", async () => {
        await loseTo(rejectedFirst, alreadyRejected());

        expect(await screen.findByText("This claim was already rejected by Nimal Perera.")).toBeInTheDocument();
        expect(await screen.findByText("Rejected by Nimal Perera on 8 Dec 2026.")).toBeInTheDocument();
        const message = screen.getByText("This claim was already rejected by Nimal Perera.");
        expect(message.closest('[role="alert"]')).toHaveClass("MuiAlert-standardInfo");
        await waitFor(() => expect(dialogNamed(questionName)).not.toBeInTheDocument());
        expect(approveButton()).not.toBeInTheDocument();
        expect(rejectButton()).not.toBeInTheDocument();
        expect(gets()).toEqual([
          rewardsServiceUrls.approvalClaim("RW-0012"),
          rewardsServiceUrls.approvalClaim("RW-0012"),
        ]);
        await waitFor(() => expect(standing()).toHaveFocus());
      });

      it("marks all three lists stale, as a decision of one's own does", async () => {
        const { client } = await loseTo(rejectedFirst, alreadyRejected());
        await screen.findByText("Rejected by Nimal Perera on 8 Dec 2026.");
        for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
      });

      it("shows an approval by someone else as theirs, with where the coins are", async () => {
        await loseTo(
          approvedAndPaid,
          refusal(409, "This claim was already approved by Nimal Perera.", "already_decided"),
        );

        expect(await screen.findByText("This claim was already approved by Nimal Perera.")).toBeInTheDocument();
        expect(await screen.findByText("Approved by Nimal Perera on 8 Dec 2026.")).toBeInTheDocument();
        expect(standing()).toHaveTextContent("10 coins paid to …8F3A on 8 Dec 2026.");
        expect(approveButton()).not.toBeInTheDocument();
      });
    });

    it("says the claim changed for a stale version, and a second try sends the version it now has", async () => {
      const { user } = renderDrawer();
      await drawer();
      await askToApprove(user);
      // Someone edited the claim while the question was open: still waiting, a newer version.
      server.claim = { ...waiting, version: 2 };
      http.authedPost.mockReset().mockRejectedValue(refusal(409, "Server words.", "state_conflict"));
      await confirm(user);

      expect(
        await screen.findByText("This claim changed since you opened it. Reload it and try again."),
      ).toBeInTheDocument();
      await waitFor(() => expect(dialogNamed(questionName)).not.toBeInTheDocument());
      expect(gets()).toHaveLength(2);
      http.authedPost.mockReset().mockImplementation(async () => (server.claim = approvedNow));
      await askToApprove(user);
      await confirm(user);
      await screen.findByText("Approved by Nimal Perera on 8 Dec 2026.");
      expect(http.authedPost).toHaveBeenCalledWith(rewardsServiceUrls.approvalApproval("RW-0012"), "token", {
        version: 2,
      });
    });

    it("reads the claim again after a 404, which is no longer the reader's, and says it cannot be found", async () => {
      const { user, client } = renderDrawer();
      for (const key of LIST_KEYS) client.setQueryData(key, { pages: [], pageParams: [] });
      await drawer();
      await askToApprove(user);
      server.fail = failure(404, "The requested resource was not found!");
      http.authedPost.mockReset().mockRejectedValue(refusal(404, "The requested resource was not found!"));
      await confirm(user);

      expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
      await waitFor(() => expect(dialogNamed(questionName)).not.toBeInTheDocument());
      expect(approveButton()).not.toBeInTheDocument();
      expect(screen.queryByRole("status", { name: "Where it stands" })).not.toBeInTheDocument();
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
    });

    it("puts focus on the not-found notice after an approval answers 404, with no generic backend message beside it", async () => {
      const { user } = renderDrawer();
      await drawer();
      await askToApprove(user);
      server.fail = failure(404, "The requested resource was not found!");
      http.authedPost.mockReset().mockRejectedValue(refusal(404, "The requested resource was not found!"));
      await confirm(user);

      const notice = (await screen.findByText(NOT_FOUND)).closest('[role="alert"]') as HTMLElement;
      expect(screen.queryByText("The requested resource was not found!")).not.toBeInTheDocument();
      await waitFor(() => expect(dialogNamed(questionName)).not.toBeInTheDocument());
      await waitFor(() => expect(notice).toHaveFocus());
      expect(document.body).not.toHaveFocus();
    });

    describe("when the approval got no answer, so it may have been stored", () => {
      const lost = () => new TypeError("Failed to fetch");

      it("says it could not tell, and shows the claim as it now stands: approved, coins on the way", async () => {
        const { user, client } = renderDrawer();
        for (const key of [...LIST_KEYS, ...PAYOUT_KEYS]) client.setQueryData(key, { pages: [], pageParams: [] });
        await drawer();
        await askToApprove(user);
        // The request was stored, but its answer was lost on the way back.
        server.claim = approvedNow;
        http.authedPost.mockReset().mockRejectedValue(lost());
        await confirm(user);

        expect(await screen.findByText(APPROVAL_UNCLEAR_COPY)).toBeInTheDocument();
        expect(await screen.findByText("Approved by Nimal Perera on 8 Dec 2026.")).toBeInTheDocument();
        expect(standing()).toHaveTextContent("Coins on the way.");
        const message = screen.getByText(APPROVAL_UNCLEAR_COPY);
        expect(message.closest('[role="alert"]')).toHaveClass("MuiAlert-standardInfo");
        await waitFor(() => expect(dialogNamed(questionName)).not.toBeInTheDocument());
        expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument();
        expect(approveButton()).not.toBeInTheDocument();
        expect(rejectButton()).not.toBeInTheDocument();
        expect(gets()).toHaveLength(2);
        for (const key of [...LIST_KEYS, ...PAYOUT_KEYS]) expect(isStale(client, key)).toBe(true);
        await waitFor(() => expect(standing()).toHaveFocus());
      });

      it("offers Approve again when the read says the claim still waits, so nothing was stored", async () => {
        const { user } = renderDrawer();
        await drawer();
        await askToApprove(user);
        http.authedPost.mockReset().mockRejectedValue(new HttpError("x", 504, "<html>Gateway Timeout</html>"));
        await confirm(user);

        expect(await screen.findByText(APPROVAL_UNCLEAR_COPY)).toBeInTheDocument();
        await waitFor(() => expect(dialogNamed(questionName)).not.toBeInTheDocument());
        expect(standing()).toHaveTextContent("Waiting for a decision");
        expect(approveButton()).toBeEnabled();
        expect(gets()).toHaveLength(2);
      });

      it("drops the notice once the reader decides again, so it is never above a later decision", async () => {
        const { user } = renderDrawer();
        await drawer();
        await askToApprove(user);
        http.authedPost.mockReset().mockRejectedValue(new HttpError("x", 504, "<html>Gateway Timeout</html>"));
        await confirm(user);
        expect(await screen.findByText(APPROVAL_UNCLEAR_COPY)).toBeInTheDocument();
        await waitFor(() => expect(dialogNamed(questionName)).not.toBeInTheDocument());
        expect(approveButton()).toBeEnabled();

        // The claim still waits, so the reader approves again, and this time it goes through.
        http.authedPost.mockReset().mockImplementation(async () => (server.claim = approvedNow));
        await askToApprove(user);
        expect(screen.queryByText(APPROVAL_UNCLEAR_COPY)).not.toBeInTheDocument();
        await confirm(user);

        expect(await screen.findByText("Approved by Nimal Perera on 8 Dec 2026.")).toBeInTheDocument();
        expect(screen.queryByText(APPROVAL_UNCLEAR_COPY)).not.toBeInTheDocument();
      });

      it("drops the notice when the reader opens the Reject question instead", async () => {
        const { user } = renderDrawer();
        await drawer();
        await askToApprove(user);
        http.authedPost.mockReset().mockRejectedValue(lost());
        await confirm(user);
        expect(await screen.findByText(APPROVAL_UNCLEAR_COPY)).toBeInTheDocument();
        await waitFor(() => expect(dialogNamed(questionName)).not.toBeInTheDocument());

        await user.click(screen.getByRole("button", { name: "Reject" }));
        expect(screen.getByRole("dialog", { name: "Reject RW-0012?" })).toBeInTheDocument();
        expect(screen.queryByText(APPROVAL_UNCLEAR_COPY)).not.toBeInTheDocument();
      });

      it("holds both buttons back when the claim cannot be read again either, and says so", async () => {
        const { user } = renderDrawer();
        await drawer();
        await askToApprove(user);
        server.fail = failure(503, "Rewards is busy.");
        http.authedPost.mockReset().mockRejectedValue(lost());
        await confirm(user);

        expect(await screen.findByText(APPROVAL_UNCLEAR_COPY)).toBeInTheDocument();
        expect(await screen.findByText(/Couldn't refresh this claim\. Rewards is busy\./)).toBeInTheDocument();
        expect(approveButton()).not.toBeInTheDocument();
        expect(rejectButton()).not.toBeInTheDocument();
      });
    });
  });

  describe("the Approve button", () => {
    it("is under the same condition as Reject: not on a decided, own or missing claim", async () => {
      // Decided: the reader may not decide it, whatever else is in the answer.
      server.claim = { ...approved, canDecide: false };
      renderDrawer();
      await drawer();
      expect(approveButton()).not.toBeInTheDocument();
      cleanup();

      // Own: 403 own_claim.
      server.fail = failure(403, "You can't decide your own claim.", "own_claim");
      renderDrawer();
      expect(await screen.findByText("This is your own claim, so someone else decides it.")).toBeInTheDocument();
      expect(approveButton()).not.toBeInTheDocument();
      cleanup();

      // Missing: 404.
      server.fail = failure(404, "Claim not found", undefined, "RW-0099");
      renderDrawer("RW-0099");
      expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
      expect(approveButton()).not.toBeInTheDocument();
    });

    it.each([
      ["an approved claim", approved],
      ["a rejected claim", rejected],
      ["a withdrawn claim", withdrawn],
      ["a decided claim whatever its canDecide says", { ...approved, canDecide: true }],
      ["a waiting claim the reader may not decide", { ...waiting, canDecide: false }],
    ])("is not offered on %s", async (_name, shown) => {
      server.claim = shown;
      renderDrawer();
      await drawer();
      expect(approveButton()).not.toBeInTheDocument();
    });

    it("is not offered while the claim loads, when it failed to load, or for a bad claim number", async () => {
      server.fail = failure(503, "Rewards is busy.");
      renderDrawer();
      expect(approveButton()).not.toBeInTheDocument();
      expect(await screen.findByText(/Couldn't load this claim/)).toBeInTheDocument();
      expect(approveButton()).not.toBeInTheDocument();
      cleanup();

      renderDrawer("RW-12x");
      expect(approveButton()).not.toBeInTheDocument();
    });

    it("is held back while the last read of the claim failed, and returns once it is read again", async () => {
      const { user, client } = renderDrawer();
      await drawer();
      expect(approveButton()).toBeInTheDocument();

      server.fail = failure(503, "Rewards is busy.");
      await act(() => client.invalidateQueries({ queryKey: CLAIM_KEY }));
      expect(await screen.findByText(/Couldn't refresh this claim/)).toBeInTheDocument();
      expect(approveButton()).not.toBeInTheDocument();

      server.fail = undefined;
      await user.click(screen.getByRole("button", { name: "Retry" }));
      await waitFor(() => expect(screen.queryByText(/Couldn't refresh this claim/)).not.toBeInTheDocument());
      expect(approveButton()).toBeInTheDocument();
    });
  });

  describe("an approved claim opened by its address", () => {
    it("says the coins are on the way while its payment is pending", async () => {
      server.claim = approvedNow;
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("Approved by Nimal Perera on 8 Dec 2026.");
      expect(standing()).toHaveTextContent("Coins on the way.");
    });

    it("says how many coins were paid, to which wallet and when, once the payment is paid", async () => {
      server.claim = approvedAndPaid;
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("10 coins paid to …8F3A on 8 Dec 2026.");
    });

    it("says only that the claim was paid when the payment carries no time", async () => {
      server.claim = { ...approvedNow, payment: { status: "PAID", paidAt: null } };
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("10 coins paid to …8F3A.");
    });

    it("says nothing of payment for a claim with none, or one that was not approved", async () => {
      server.claim = approved;
      renderDrawer();
      await drawer();
      expect(standing()).not.toHaveTextContent(/on the way|coins paid/);
      cleanup();

      // Even a rejected claim that carries a payment says nothing of it.
      server.claim = { ...rejected, payment: { status: "PENDING", paidAt: null } };
      renderDrawer();
      await drawer();
      expect(standing()).not.toHaveTextContent(/on the way|coins paid/);
    });
  });

  describe("the Reject button", () => {
    it("no Reject on a decided, own or missing claim", async () => {
      // Decided: the reader may not decide it, whatever else is in the answer.
      server.claim = { ...approved, canDecide: false };
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("Approved by Nimal Perera");
      expect(rejectButton()).not.toBeInTheDocument();
      cleanup();

      // Own: 403 own_claim.
      server.fail = failure(403, "You can't decide your own claim.", "own_claim");
      renderDrawer();
      expect(await screen.findByText("This is your own claim, so someone else decides it.")).toBeInTheDocument();
      expect(rejectButton()).not.toBeInTheDocument();
      cleanup();

      // Missing: 404.
      server.fail = failure(404, "Claim not found", undefined, "RW-0099");
      renderDrawer("RW-0099");
      expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
      expect(rejectButton()).not.toBeInTheDocument();
    });

    it.each([
      ["an approved claim", approved],
      ["a rejected claim", rejected],
      ["a withdrawn claim", withdrawn],
    ])("is not offered on %s", async (_name, decided) => {
      server.claim = decided;
      renderDrawer();
      await drawer();
      expect(rejectButton()).not.toBeInTheDocument();
    });

    it("is not offered on a claim the reader may not decide (canDecide false), though it still waits", async () => {
      server.claim = { ...waiting, canDecide: false };
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("Waiting for a decision");
      expect(rejectButton()).not.toBeInTheDocument();
    });

    it("is not offered on a decided claim whatever its canDecide says", async () => {
      server.claim = { ...approved, canDecide: true };
      renderDrawer();
      await drawer();
      expect(rejectButton()).not.toBeInTheDocument();
    });

    it("is not offered while the claim loads, when it failed to load, or for a bad claim number", async () => {
      server.fail = failure(503, "Rewards is busy.");
      renderDrawer();
      expect(rejectButton()).not.toBeInTheDocument();
      expect(await screen.findByText(/Couldn't load this claim/)).toBeInTheDocument();
      expect(rejectButton()).not.toBeInTheDocument();
      cleanup();

      renderDrawer("RW-12x");
      expect(rejectButton()).not.toBeInTheDocument();
    });

    it("is held back while the last read of the claim failed, and returns once it is read again", async () => {
      const { user, client } = renderDrawer();
      await drawer();
      expect(rejectButton()).toBeInTheDocument();

      // The claim is kept, but what it shows is no longer known to be current, so it is not decided on.
      server.fail = failure(503, "Rewards is busy.");
      await act(() => client.invalidateQueries({ queryKey: CLAIM_KEY }));
      expect(await screen.findByText(/Couldn't refresh this claim/)).toBeInTheDocument();
      expect(standing()).toHaveTextContent("Waiting for a decision");
      expect(rejectButton()).not.toBeInTheDocument();

      server.fail = undefined;
      await user.click(screen.getByRole("button", { name: "Retry" }));
      await waitFor(() => expect(screen.queryByText(/Couldn't refresh this claim/)).not.toBeInTheDocument());
      expect(rejectButton()).toBeInTheDocument();
    });
  });
});
