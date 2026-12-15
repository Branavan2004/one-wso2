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
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { HttpError } from "@api/http";
import type { RewardsApprovalItem, RewardsMe } from "@features/rewards/api/rewardsTypes";
import { approvalItem, fullCatalog, me, treasury } from "@features/rewards/testing/fixtures";
import { dayOf } from "@features/rewards/util/claimView";
import { APPROVALS_TABS, rewardsAdminPaths, type ApprovalsTab } from "../rewardsAdminItems";

// The hooks have their own tests: here they answer what each case needs, and the page is read through them.
const hooks = vi.hoisted(() => ({
  useApprovals: vi.fn(),
  useTreasury: vi.fn(),
  catalog: {} as unknown,
  me: {} as unknown,
}));
vi.mock("../api/useApprovals", () => ({ useApprovals: hooks.useApprovals }));
vi.mock("../api/usePayments", () => ({ useTreasury: hooks.useTreasury }));
vi.mock("@features/rewards/api/useCatalog", () => ({ useCatalog: () => hooks.catalog }));
vi.mock("@features/rewards/api/useRewardsUserInfo", () => ({ useRewardsUserInfo: () => hooks.me }));

import ApprovalsPage from "./ApprovalsPage";

/** The moment the page reads the waiting times against: five days after the fixture claims were sent. */
const NOW = new Date("2026-12-08T09:30:00Z");

const noon = (year: number, month: number, day: number): string => new Date(year, month - 1, day, 12).toISOString();

const refetch = vi.fn();
const fetchNextPage = vi.fn();

/** What the approvals query answers: a loaded first page, unless a case says otherwise. */
function answer(items: readonly RewardsApprovalItem[], overrides: Record<string, unknown> = {}) {
  return {
    data: { items, total: items.length },
    isPending: false,
    isError: false,
    error: null,
    isFetching: false,
    isPlaceholderData: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage,
    refetch,
    ...overrides,
  };
}

/** Holds the approvals query's answer for the next cases to render. */
const approvals = (items: readonly RewardsApprovalItem[], overrides: Record<string, unknown> = {}) =>
  hooks.useApprovals.mockReturnValue(answer(items, overrides));

/** What the treasury query answers: a treasury with enough coins, unless a case says otherwise. */
const treasuryAnswers = (data: ReturnType<typeof treasury> | undefined, overrides: Record<string, unknown> = {}) =>
  hooks.useTreasury.mockReturnValue({
    data,
    isPending: data === undefined,
    isError: false,
    error: null,
    ...overrides,
  });

const asPerson = (overrides: Partial<RewardsMe>) => {
  hooks.me = { data: me(overrides), isPending: false, isError: false };
};
const withCatalog = () => {
  hooks.catalog = { data: fullCatalog(), isPending: false, isError: false, error: null };
};

const waitingLead = approvalItem();
const waitingOrganizer = approvalItem({
  claimNo: "RW-0010",
  employee: { name: "Kamal Silva", email: "kamal.silva@example.com" },
  activity: {
    id: "volunteer",
    name: "Take part in a CSR, community, environmental or blood donation activity",
    category: "Sustainability",
    subcategory: "Volunteering",
  },
  coins: 5,
  approver: { kind: "ORGANIZER", name: "Amaya Silva", house: null },
  sentAt: "2026-12-07T10:00:00Z",
});
const rejected = approvalItem({
  claimNo: "RW-0007",
  status: "REJECTED",
  decision: {
    outcome: "REJECTED",
    reason: "Certificate is not job-related",
    byName: "Nimal Perera",
    at: noon(2026, 12, 6),
  },
});
const approved = approvalItem({
  claimNo: "RW-0008",
  status: "APPROVED",
  decision: { outcome: "APPROVED", reason: null, byName: "Nimal Perera", at: noon(2026, 12, 5) },
});

/** The address the page is at, so a case can see what a click wrote to it. */
function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
}
const where = (): string => screen.getByTestId("where").textContent ?? "";

function renderPage(tab: ApprovalsTab = "mine", search = "", drawer = false) {
  const path = (t: ApprovalsTab) => rewardsAdminPaths.approvalsTab(t);
  render(
    <MemoryRouter initialEntries={[`${path(tab)}${drawer ? "/RW-0012" : ""}${search}`]}>
      <Where />
      <Routes>
        {APPROVALS_TABS.map(({ tab: t }) => (
          <Route key={t} path={path(t)} element={<ApprovalsPage tab={t} />}>
            <Route path=":claimNo" element={<p>The drawer would open here.</p>} />
          </Route>
        ))}
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

const lastFilters = () => hooks.useApprovals.mock.lastCall?.[1];
const bar = () => screen.queryByRole("group", { name: "Filter claims" });
const select = (name: string) => screen.getByRole("combobox", { name });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  hooks.useApprovals.mockReset();
  hooks.useTreasury.mockReset();
  refetch.mockReset();
  fetchNextPage.mockReset();
  asPerson({ roles: ["people_ops"] });
  withCatalog();
  approvals([waitingLead, waitingOrganizer]);
  treasuryAnswers(treasury());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the Approvals page", () => {
  describe("the heading and the tabs", () => {
    it("has the overline, exactly one h1, and one help line for the tab", () => {
      renderPage();
      expect(screen.getByText("Rewards")).toBeInTheDocument();
      const headings = screen.getAllByRole("heading", { level: 1 });
      expect(headings).toHaveLength(1);
      expect(headings[0]).toHaveTextContent("Approvals");
      expect(screen.getByText("Claims waiting for your decision, oldest first.")).toBeInTheDocument();
    });

    it("words the help line of each tab", () => {
      renderPage("waiting");
      expect(
        screen.getByText(
          "Every claim waiting for a decision, oldest first, and who it waits for. Step in for someone who is away.",
        ),
      ).toBeInTheDocument();
      cleanup();
      renderPage("decided");
      expect(screen.getByText("Claims you approved or rejected, newest first.")).toBeInTheDocument();
    });

    it("names the tab in the browser title, and leaves it to the drawer while a claim is open", () => {
      renderPage();
      expect(document.title).toBe("Approvals · Rewards · One App");
      cleanup();
      renderPage("mine", "", true);
      expect(document.title).not.toContain("Approvals");
    });

    it("offers all three tabs to People Operations, each a link to its own address", () => {
      renderPage();
      const tabs = within(screen.getByRole("tablist", { name: "Approvals" })).getAllByRole("tab");
      expect(tabs.map((t) => t.textContent)).toEqual(["My Approvals", "All Waiting", "Decided by Me"]);
      expect(tabs.map((t) => t.getAttribute("href"))).toEqual([
        "/people-ops/rewards/approvals",
        "/people-ops/rewards/approvals/waiting",
        "/people-ops/rewards/approvals/decided",
      ]);
      expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
    });

    it("lights the tab that is open", () => {
      renderPage("decided");
      expect(screen.getByRole("tab", { name: "Decided by Me" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByRole("tab", { name: "My Approvals" })).toHaveAttribute("aria-selected", "false");
    });

    it("leaves All Waiting out for a named approver", () => {
      asPerson({ roles: [], namedApprover: true });
      renderPage();
      const tabs = within(screen.getByRole("tablist", { name: "Approvals" })).getAllByRole("tab");
      expect(tabs.map((t) => t.textContent)).toEqual(["My Approvals", "Decided by Me"]);
      expect(screen.queryByRole("tab", { name: "All Waiting" })).not.toBeInTheDocument();
    });

    it("leaves All Waiting out for a House organizer too", () => {
      asPerson({ roles: ["house_organizer"] });
      renderPage();
      expect(screen.queryByRole("tab", { name: "All Waiting" })).not.toBeInTheDocument();
      expect(screen.getByRole("tab", { name: "My Approvals" })).toBeInTheDocument();
    });
  });

  describe("the claims", () => {
    it("shows a waiting claim's number, claimant, activity, dates, coins and how long it has waited", () => {
      renderPage();
      const table = screen.getByRole("table", { name: "Claims waiting for you" });
      expect(
        within(table)
          .getAllByRole("columnheader")
          .map((h) => h.textContent),
      ).toEqual(["Claim", "Employee", "Activity", "Completed", "Sent", "Coins", "Waiting"]);
      const row = within(table).getByRole("link", { name: "RW-0012" }).closest("tr")!;
      expect(within(row).getByText("Sam Shopper")).toBeInTheDocument();
      expect(within(row).getByText("sam.shopper@example.com")).toBeInTheDocument();
      expect(within(row).getByText("External certification passed (job-related)")).toBeInTheDocument();
      expect(within(row).getByText("Learning › Certifications")).toBeInTheDocument();
      expect(within(row).getByText("2 Dec 2026")).toBeInTheDocument();
      expect(within(row).getByText(dayOf(waitingLead.sentAt))).toBeInTheDocument();
      expect(within(row).getByText("10")).toBeInTheDocument();
      expect(within(row).getByText("5 days")).toBeInTheDocument();
    });

    it("words a claim sent a few hours ago as under a day", () => {
      renderPage();
      const row = screen.getByRole("link", { name: "RW-0010" }).closest("tr")!;
      expect(within(row).getByText("Under a day")).toBeInTheDocument();
    });

    it("names the claimant by their email only once when the token gave no name", () => {
      approvals([approvalItem({ employee: { name: null, email: "sam.shopper@example.com" } })]);
      renderPage();
      expect(screen.getAllByText("sam.shopper@example.com")).toHaveLength(1);
    });

    it("shows the hackathon's name under its activity", () => {
      approvals([approvalItem({ eventName: "Ballerina Hack 2026" })]);
      renderPage();
      expect(screen.getByText("Ballerina Hack 2026")).toBeInTheDocument();
    });

    it("adds who it waits for on All Waiting", () => {
      approvals([waitingLead, waitingOrganizer]);
      renderPage("waiting");
      const table = screen.getByRole("table", { name: "All waiting claims" });
      expect(
        within(table)
          .getAllByRole("columnheader")
          .map((h) => h.textContent),
      ).toEqual(["Claim", "Employee", "Activity", "Completed", "Sent", "Coins", "Waiting", "Routed to"]);
      const row = within(table).getByRole("link", { name: "RW-0012" }).closest("tr")!;
      expect(within(row).getByText("Nimal Perera (lead)")).toBeInTheDocument();
      const other = within(table).getByRole("link", { name: "RW-0010" }).closest("tr")!;
      expect(within(other).getByText("Amaya Silva (organizer)")).toBeInTheDocument();
    });

    it("shows what was decided, and why a claim was rejected, on Decided by Me", () => {
      approvals([rejected, approved]);
      renderPage("decided");
      const table = screen.getByRole("table", { name: "Claims you decided" });
      expect(
        within(table)
          .getAllByRole("columnheader")
          .map((h) => h.textContent),
      ).toEqual(["Claim", "Employee", "Activity", "Coins", "Decision", "Reason"]);
      const no = within(table).getByRole("link", { name: "RW-0007" }).closest("tr")!;
      expect(within(no).getByText("Rejected")).toBeInTheDocument();
      expect(within(no).getByText(dayOf(noon(2026, 12, 6)))).toBeInTheDocument();
      expect(no).toHaveTextContent("Reason: Certificate is not job-related");
      const yes = within(table).getByRole("link", { name: "RW-0008" }).closest("tr")!;
      expect(within(yes).getByText("Approved")).toBeInTheDocument();
      expect(yes).not.toHaveTextContent("Reason:");
    });

    it("says under an Approved chip where its coins are, without naming the wallet", () => {
      const onTheWay = approvalItem({
        claimNo: "RW-0011",
        status: "APPROVED",
        decision: { outcome: "APPROVED", reason: null, byName: "Nimal Perera", at: noon(2026, 12, 5) },
        payment: { status: "PENDING", paidAt: null },
      });
      const paid = approvalItem({
        claimNo: "RW-0009",
        status: "APPROVED",
        coins: 10,
        decision: { outcome: "APPROVED", reason: null, byName: "Nimal Perera", at: noon(2026, 12, 4) },
        payment: { status: "PAID", paidAt: noon(2026, 12, 5) },
      });
      approvals([onTheWay, paid, approved, rejected]);
      renderPage("decided");
      const table = screen.getByRole("table", { name: "Claims you decided" });
      const rowOf = (claimNo: string) => within(table).getByRole("link", { name: claimNo }).closest("tr")!;

      expect(within(rowOf("RW-0011")).getByText("Approved")).toBeInTheDocument();
      expect(within(rowOf("RW-0011")).getByText("Coins on the way.")).toBeInTheDocument();
      expect(within(rowOf("RW-0009")).getByText("Approved")).toBeInTheDocument();
      expect(within(rowOf("RW-0009")).getByText("10 coins paid.")).toBeInTheDocument();
      expect(table).not.toHaveTextContent("…");
      // A claim with no payment (approved before payments, or not approved) says nothing of coins.
      expect(rowOf("RW-0008")).not.toHaveTextContent(/on the way|coins paid/);
      expect(rowOf("RW-0007")).not.toHaveTextContent(/on the way|coins paid/);
    });

    it("says nothing of coins for an approved claim whose payment is not known", () => {
      approvals([approved]);
      renderPage("decided");
      expect(screen.getByRole("table", { name: "Claims you decided" })).not.toHaveTextContent(/on the way|coins paid/);
    });

    it("opens a claim over its own tab, carrying the filters and the way back", () => {
      renderPage("mine", "?category=learning");
      const link = screen.getByRole("link", { name: "RW-0012" });
      expect(link).toHaveAttribute("href", "/people-ops/rewards/approvals/RW-0012?category=learning");
    });

    it("opens a claim from All Waiting and Decided by Me over their own tab", () => {
      renderPage("waiting");
      expect(screen.getByRole("link", { name: "RW-0012" })).toHaveAttribute(
        "href",
        "/people-ops/rewards/approvals/waiting/RW-0012",
      );
      cleanup();
      approvals([rejected]);
      renderPage("decided", "?category=learning");
      expect(screen.getByRole("link", { name: "RW-0007" })).toHaveAttribute(
        "href",
        "/people-ops/rewards/approvals/decided/RW-0007",
      );
    });

    it("renders the drawer's outlet beside the list", () => {
      renderPage("mine", "", true);
      expect(screen.getByText("The drawer would open here.")).toBeInTheDocument();
      expect(screen.getByRole("table")).toBeInTheDocument();
    });
  });

  describe("the filters", () => {
    it("offers every claimable category and the activities of the one picked", async () => {
      const user = renderPage();
      expect(select("Category")).toHaveTextContent("All categories");
      expect(select("Activity")).toHaveTextContent("All activities");
      await user.click(select("Category"));
      const categories = within(screen.getByRole("listbox")).getAllByRole("option");
      // Tenure is added automatically, so nobody claims it and it is not offered.
      expect(categories.map((o) => o.textContent)).toEqual([
        "All categories",
        "House",
        "Learning",
        "Sustainability",
        "Culture",
        "Achievements",
      ]);
      await user.click(screen.getByRole("option", { name: "Learning" }));
      await user.click(select("Activity"));
      expect(
        within(screen.getByRole("listbox"))
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual([
        "All activities",
        "External certification passed (job-related)",
        "Take part in a hackathon",
        "Win a hackathon",
      ]);
    });

    it("puts the pick in the address and asks for it", async () => {
      const user = renderPage();
      expect(lastFilters()).toEqual({});
      await user.click(select("Category"));
      await user.click(screen.getByRole("option", { name: "Learning" }));
      expect(where()).toBe("/people-ops/rewards/approvals?category=learning");
      expect(hooks.useApprovals).toHaveBeenLastCalledWith("mine", { categoryId: "learning" });

      await user.click(select("Activity"));
      await user.click(screen.getByRole("option", { name: "External certification passed (job-related)" }));
      expect(where()).toBe("/people-ops/rewards/approvals?category=learning&activity=external-certification");
      expect(hooks.useApprovals).toHaveBeenLastCalledWith("mine", {
        categoryId: "learning",
        activityId: "external-certification",
      });
      expect(select("Category")).toHaveTextContent("Learning");
      expect(select("Activity")).toHaveTextContent("External certification passed (job-related)");
    });

    it("filters All Waiting the same way", async () => {
      const user = renderPage("waiting");
      await user.click(select("Category"));
      await user.click(screen.getByRole("option", { name: "Learning" }));
      expect(where()).toBe("/people-ops/rewards/approvals/waiting?category=learning");
      expect(hooks.useApprovals).toHaveBeenLastCalledWith("waiting", { categoryId: "learning" });
    });

    it("clears an activity that the new category does not hold", async () => {
      const user = renderPage("mine", "?category=learning&activity=external-certification");
      expect(select("Activity")).toHaveTextContent("External certification passed (job-related)");
      await user.click(select("Category"));
      await user.click(screen.getByRole("option", { name: "Sustainability" }));
      expect(where()).toBe("/people-ops/rewards/approvals?category=sustainability");
      expect(hooks.useApprovals).toHaveBeenLastCalledWith("mine", { categoryId: "sustainability" });
      expect(select("Activity")).toHaveTextContent("All activities");
    });

    it("keeps an activity that the new category holds", async () => {
      const user = renderPage("mine", "?activity=external-certification");
      await user.click(select("Category"));
      await user.click(screen.getByRole("option", { name: "Learning" }));
      expect(where()).toBe("/people-ops/rewards/approvals?category=learning&activity=external-certification");
    });

    it("goes back to All, and leaves the address clean", async () => {
      const user = renderPage("mine", "?category=learning");
      await user.click(select("Category"));
      await user.click(screen.getByRole("option", { name: "All categories" }));
      expect(where()).toBe("/people-ops/rewards/approvals");
      expect(lastFilters()).toEqual({});
    });

    it("reads an activity the catalog has retired as All, in the select and in the request", () => {
      renderPage("mine", "?activity=retired-thing");
      expect(select("Activity")).toHaveTextContent("All activities");
      expect(hooks.useApprovals).toHaveBeenLastCalledWith("mine", {});
    });

    it("reads a category the catalog does not offer as All, and its activity with it", () => {
      renderPage("mine", "?category=tenure&activity=external-certification");
      expect(select("Category")).toHaveTextContent("All categories");
      expect(select("Activity")).toHaveTextContent("All activities");
      expect(hooks.useApprovals).toHaveBeenLastCalledWith("mine", {});
    });

    it("asks with no filter while the catalog loads, and shows no filter bar", () => {
      hooks.catalog = { data: undefined, isPending: true, isError: false, error: null };
      renderPage("mine", "?category=learning");
      expect(bar()).not.toBeInTheDocument();
      expect(hooks.useApprovals).toHaveBeenLastCalledWith("mine", {});
      expect(screen.getByRole("link", { name: "RW-0012" })).toBeInTheDocument();
    });

    it("asks with no filter when the catalog failed, and still shows the claims", () => {
      hooks.catalog = { data: undefined, isPending: false, isError: true, error: new Error("down") };
      renderPage("waiting", "?category=learning&activity=external-certification");
      expect(bar()).not.toBeInTheDocument();
      expect(hooks.useApprovals).toHaveBeenLastCalledWith("waiting", {});
      expect(screen.getByRole("link", { name: "RW-0012" })).toBeInTheDocument();
    });

    describe("when the catalog failed", () => {
      const catalogRefetch = vi.fn();
      const catalogFailed = (overrides: Record<string, unknown> = {}) => {
        hooks.catalog = {
          data: undefined,
          isPending: false,
          isError: true,
          isFetching: false,
          error: new HttpError("/catalog", 503, JSON.stringify({ message: "The catalog is down." })),
          refetch: catalogRefetch,
          ...overrides,
        };
      };

      beforeEach(() => catalogRefetch.mockReset());

      it("says so where the bar would be, with the server's words, and the claims still load unfiltered", () => {
        catalogFailed();
        renderPage("mine", "?category=learning");
        const notice = screen.getByRole("alert");
        expect(notice).toHaveTextContent("Couldn't load the filters.");
        expect(notice).toHaveTextContent("The catalog is down.");
        expect(bar()).not.toBeInTheDocument();
        expect(hooks.useApprovals).toHaveBeenLastCalledWith("mine", {});
        expect(screen.getByRole("link", { name: "RW-0012" })).toBeInTheDocument();
      });

      it("puts the notice between the help line and the claims", () => {
        catalogFailed();
        renderPage("waiting");
        const notice = screen.getByRole("alert");
        const help = screen.getByText(/^Every claim waiting for a decision/);
        const table = screen.getByRole("table");
        expect(help.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(notice.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      });

      it("asks the catalog again with Retry, and waits while it does", async () => {
        catalogFailed();
        const user = renderPage();
        await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
        expect(catalogRefetch).toHaveBeenCalledTimes(1);
        expect(refetch).not.toHaveBeenCalled();
        cleanup();
        catalogFailed({ isFetching: true });
        renderPage();
        expect(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" })).toBeDisabled();
      });

      it("keeps the bar, and says nothing, when only a refresh of a catalog already held failed", () => {
        catalogFailed({ data: fullCatalog() });
        renderPage();
        expect(screen.queryByText(/Couldn't load the filters/)).not.toBeInTheDocument();
        expect(bar()).toBeInTheDocument();
      });

      it("says nothing on Decided by Me, which has no filters", () => {
        catalogFailed();
        approvals([rejected]);
        renderPage("decided");
        expect(screen.queryByText(/Couldn't load the filters/)).not.toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      });
    });

    it("shows the filter bar on My Approvals and All Waiting, never on Decided by Me", () => {
      renderPage("mine");
      expect(bar()).toBeInTheDocument();
      cleanup();
      renderPage("waiting");
      expect(bar()).toBeInTheDocument();
      cleanup();
      renderPage("decided");
      expect(bar()).not.toBeInTheDocument();
    });

    it("sends no filters for Decided by Me, whatever the address says", () => {
      approvals([rejected]);
      renderPage("decided", "?category=learning&activity=external-certification");
      expect(hooks.useApprovals).toHaveBeenLastCalledWith("decided", {});
    });
  });

  describe("when there is nothing to list", () => {
    it.each([
      ["mine", "Nothing is waiting for you."],
      ["waiting", "No claims are waiting."],
      ["decided", "You haven't decided any claims yet."],
    ] as const)("says so on %s", (tab, text) => {
      approvals([]);
      renderPage(tab);
      expect(screen.getByText(text)).toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
    });

    it("says no waiting claim matches when a filter is on, and keeps the filters to change", () => {
      approvals([]);
      renderPage("mine", "?category=learning");
      expect(screen.getByText("No waiting claims match these filters.")).toBeInTheDocument();
      expect(screen.queryByText("Nothing is waiting for you.")).not.toBeInTheDocument();
      expect(select("Category")).toHaveTextContent("Learning");
    });

    it("does not call it filtered when the filter in the address is one the catalog lacks", () => {
      approvals([]);
      renderPage("waiting", "?category=retired-thing");
      expect(screen.getByText("No claims are waiting.")).toBeInTheDocument();
    });
  });

  describe("load more", () => {
    it("shows none when every claim is loaded", () => {
      renderPage();
      expect(screen.queryByRole("button", { name: /Load more/ })).not.toBeInTheDocument();
    });

    it("asks for the next page", async () => {
      approvals([waitingLead], { hasNextPage: true });
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "Load more" }));
      expect(fetchNextPage).toHaveBeenCalledTimes(1);
    });

    it("says it is loading while the next page comes, and cannot be pressed twice", () => {
      approvals([waitingLead], { hasNextPage: true, isFetchingNextPage: true });
      renderPage();
      expect(screen.getByRole("button", { name: "Loading…" })).toBeDisabled();
    });
  });

  describe("while a list is on its way", () => {
    it("shows a busy placeholder while the first page loads", () => {
      hooks.useApprovals.mockReturnValue(answer([], { data: undefined, isPending: true }));
      renderPage();
      expect(screen.getByRole("status", { name: "Loading the claims" })).toHaveAttribute("aria-busy", "true");
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
    });

    it("dims the earlier filter's claims, marks them busy and hides Load more while the next filter loads", () => {
      approvals([waitingLead], { isPlaceholderData: true, hasNextPage: true });
      renderPage("mine", "?category=learning");
      const region = screen.getByRole("region", { name: "Claims waiting for you" });
      expect(region).toHaveAttribute("aria-busy", "true");
      expect(region).toHaveStyle({ opacity: "0.6" });
      expect(screen.queryByRole("button", { name: /Load more/ })).not.toBeInTheDocument();
    });

    it("shows the loading block, not the empty copy as fact, while another filter loads over an empty list", () => {
      approvals([], { isPlaceholderData: true });
      renderPage("mine", "?category=learning");
      expect(screen.getByRole("status", { name: "Loading the claims" })).toHaveAttribute("aria-busy", "true");
      expect(screen.queryByText("Nothing is waiting for you.")).not.toBeInTheDocument();
      expect(screen.queryByText("No waiting claims match these filters.")).not.toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
    });

    it("says the list is empty once the filter's own answer is in", () => {
      approvals([], { isPlaceholderData: false });
      renderPage("mine", "?category=learning");
      expect(screen.getByText("No waiting claims match these filters.")).toBeInTheDocument();
      expect(screen.queryByRole("status", { name: "Loading the claims" })).not.toBeInTheDocument();
    });

    it("is not busy once its own claims are in", () => {
      renderPage();
      const region = screen.getByRole("region", { name: "Claims waiting for you" });
      expect(region).toHaveAttribute("aria-busy", "false");
    });
  });

  describe("when the claims cannot be had", () => {
    it("says so with the server's words, and Retry asks again", async () => {
      const error = new HttpError("/approvals/queue", 403, JSON.stringify({ message: "Not for you." }));
      hooks.useApprovals.mockReturnValue(answer([], { data: undefined, isError: true, error }));
      const user = renderPage();
      const notice = screen.getByRole("alert");
      expect(notice).toHaveTextContent("Couldn't load the claims.");
      expect(notice).toHaveTextContent("Not for you.");
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      await user.click(within(notice).getByRole("button", { name: "Retry" }));
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it("keeps the heading, the tabs and the filters", () => {
      hooks.useApprovals.mockReturnValue(
        answer([], { data: undefined, isError: true, error: new HttpError("/approvals/queue", 500, "{}") }),
      );
      renderPage();
      expect(screen.getByRole("heading", { level: 1, name: "Approvals" })).toBeInTheDocument();
      expect(screen.getByRole("tablist", { name: "Approvals" })).toBeInTheDocument();
      expect(bar()).toBeInTheDocument();
    });

    it("keeps the claims it has when a refresh fails, and says so", async () => {
      const error = new HttpError("/approvals/queue", 503, "{}");
      approvals([waitingLead], { isError: true, error });
      const user = renderPage();
      expect(screen.getByRole("alert")).toHaveTextContent("Couldn't refresh the claims.");
      expect(screen.getByRole("link", { name: "RW-0012" })).toBeInTheDocument();
      await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
      expect(refetch).toHaveBeenCalledTimes(1);
      expect(fetchNextPage).not.toHaveBeenCalled();
    });

    it("keeps the claims it has when the next page fails, and Retry asks for that page", async () => {
      const error = new HttpError("/approvals/queue", 503, "{}");
      approvals([waitingLead], { isError: true, error, hasNextPage: true, isFetchNextPageError: true });
      const user = renderPage();
      expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load more claims.");
      expect(screen.getByRole("link", { name: "RW-0012" })).toBeInTheDocument();
      await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
      expect(fetchNextPage).toHaveBeenCalledTimes(1);
      expect(refetch).not.toHaveBeenCalled();
    });
  });

  describe("the low treasury banner", () => {
    it("warns People Operations with the balance, and links to Payments", () => {
      treasuryAnswers(treasury({ low: true, balance: "950" }));
      renderPage();
      const banner = screen.getByRole("status");
      expect(banner).toHaveTextContent("The Rewards treasury is running low: 950 coins left.");
      expect(within(banner).getByRole("link", { name: "See Payments" })).toHaveAttribute(
        "href",
        "/people-ops/rewards/payments",
      );
    });

    it("warns without a balance when it has none to name", () => {
      treasuryAnswers(treasury({ low: true, balance: null }));
      renderPage();
      expect(screen.getByRole("status")).toHaveTextContent(/^The Rewards treasury is running low\./);
      expect(screen.getByRole("status")).not.toHaveTextContent("coins left");
    });

    it("says payments are on hold when the treasury wallet is not Rewards' own, with the same link", () => {
      treasuryAnswers(treasury({ pinState: "mismatch", balance: null }));
      renderPage();
      const banner = screen.getByRole("status");
      expect(banner).toHaveTextContent(
        "The treasury wallet doesn't match Rewards' setup, so payments are on hold. Ask the Rewards team to check it.",
      );
      expect(within(banner).getByRole("link", { name: "See Payments" })).toHaveAttribute(
        "href",
        "/people-ops/rewards/payments",
      );
    });

    it("sits between the heading and the tabs, on every tab", () => {
      treasuryAnswers(treasury({ low: true, balance: "950" }));
      renderPage("decided");
      const banner = screen.getByRole("status");
      const tabs = screen.getByRole("tablist", { name: "Approvals" });
      const heading = screen.getByRole("heading", { level: 1, name: "Approvals" });
      expect(heading.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(banner.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("shows nothing when the treasury has enough coins", () => {
      renderPage();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "See Payments" })).not.toBeInTheDocument();
    });

    it("shows nothing when the treasury cannot be read, or has no balance to judge, or could not be checked", () => {
      treasuryAnswers(undefined, {
        isPending: false,
        isError: true,
        error: new HttpError("/admin/treasury", 503, "{}"),
      });
      renderPage();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      cleanup();
      // The guard could not check the wallet: payments wait, and the treasury card on Payments says so. The banner
      // stays for the two things that call for someone to act.
      treasuryAnswers(treasury({ pinState: "error", balance: null }));
      renderPage();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("shows nothing while the treasury loads", () => {
      treasuryAnswers(undefined);
      renderPage();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("asks for the treasury only for People Operations", () => {
      renderPage();
      expect(hooks.useTreasury).toHaveBeenLastCalledWith(true);
    });

    it("never asks a named approver for the treasury, nor shows them its banner", () => {
      asPerson({ roles: [], namedApprover: true });
      treasuryAnswers(treasury({ low: true, balance: "950" }));
      renderPage();
      expect(hooks.useTreasury).toHaveBeenCalled();
      expect(hooks.useTreasury).not.toHaveBeenCalledWith(true);
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("never asks a House organizer for the treasury either", () => {
      asPerson({ roles: ["house_organizer"] });
      renderPage();
      expect(hooks.useTreasury).not.toHaveBeenCalledWith(true);
    });

    it("never asks for it before the caller is known, and shows nothing", () => {
      hooks.me = { data: undefined, isPending: true, isError: false };
      treasuryAnswers(treasury({ low: true, balance: "950" }));
      renderPage();
      expect(hooks.useTreasury).not.toHaveBeenCalledWith(true);
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });
  });
});
