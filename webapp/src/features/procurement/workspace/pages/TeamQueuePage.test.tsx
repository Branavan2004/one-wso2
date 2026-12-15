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
import { MemoryRouter, Route, Routes } from "react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { QueueItem } from "../../types";
import TeamQueuePage from "./TeamQueuePage";

const row = (id: string, patch: Partial<QueueItem> = {}): QueueItem => ({
  id,
  reference: `PR-2026-0000${id}`,
  title: `Title ${id}`,
  category: "NON-IT",
  status: "approved",
  priority: null,
  assignee: "",
  requester: { id: "alex@example.com", name: "Alex Morgan", email: "alex@example.com" },
  updatedAt: "2026-10-28T09:12:00.000Z",
  ...patch,
});

const asked = vi.hoisted(() => vi.fn());
const pages = vi.hoisted(() => ({ asked: vi.fn(), hasMore: false, fail: false }));
const identity = vi.hoisted(() => ({ value: {} as Record<string, unknown>, refetch: vi.fn() }));
const lookups = vi.hoisted(() => ({ fail: false, refetch: vi.fn() }));
vi.mock("../../api/useProcurement", () => ({
  useTeamQueue: (page: unknown, filter: unknown, active: boolean = true) => {
    asked(filter, active);
    pages.asked(page);
    if (pages.fail && (page as { offset: number }).offset > 0) {
      return { data: undefined, isPending: false, isError: true, error: new Error("Page failed."), isPlaceholderData: false, refetch: vi.fn() };
    }
    return {
      data: {
        items: [
          row("1"),
          row("2", { status: "assigned", priority: "P1", assignee: "pat@example.com" }),
          row("3", { status: "assigned", priority: "P3", assignee: "sam@example.com" }),
        ],
        hasMore: pages.hasMore,
      },
      isPending: false,
      isError: false,
      isPlaceholderData: false,
    };
  },
  useProcurementMe: () => identity.value,
  useProcurementLookups: () =>
    lookups.fail
      ? { data: undefined, isError: true, error: new Error("Lists unavailable."), refetch: lookups.refetch }
      : {
          data: {
            businessUnits: [{ value: "BU-1", label: "Engineering" }],
            regions: [{ value: "RG-1", label: "Asia Pacific" }],
          },
          isError: false,
        },
}));

beforeEach(() => {
  lookups.fail = false;
  lookups.refetch.mockClear();
  asked.mockClear();
  identity.refetch.mockClear();
  identity.value = { data: { email: "Pat@example.com" }, isPending: false, isError: false, refetch: identity.refetch };
});

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/procurement/requests"]}>
      <Routes>
        <Route path="/procurement/requests" element={<TeamQueuePage />} />
        <Route path="/procurement/requests/:requestId" element={<h1>Handling page</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("TeamQueuePage", () => {
  it("lists each request with its priority and who handles it", () => {
    renderPage();
    expect(screen.getByText("Not set")).toBeInTheDocument();
    expect(screen.getByText("P1")).toBeInTheDocument();
    expect(screen.getByText("pat@example.com")).toBeInTheDocument();
    expect(screen.getByText("Nobody")).toBeInTheDocument();
  });

  it("opens the request from a click anywhere on its row", async () => {
    renderPage();
    await userEvent.setup().click(screen.getByText("Title 1"));
    expect(screen.getByRole("heading", { name: "Handling page" })).toBeInTheDocument();
  });

  it("asks the backend for the assigned requests of the user under Assigned to me", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Assigned to me" }));
    expect(asked).toHaveBeenLastCalledWith({ status: "assigned", assignee: "Pat@example.com" }, true);
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(asked).toHaveBeenLastCalledWith({ status: undefined, assignee: undefined }, true);
  });

  it("asks for the requests that match the typed text", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByRole("textbox", { name: "Search" }), "pat");
    await waitFor(() => expect(asked).toHaveBeenLastCalledWith({ status: undefined, assignee: undefined, search: "pat" }, true));
  });

  it("asks for the rejected requests under Rejected", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Rejected" }));
    expect(asked).toHaveBeenLastCalledWith({ status: "rejected", assignee: undefined, search: undefined }, true);
  });

  it("asks for the requests of the category, business unit and region picked, and clears them together", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("combobox", { name: "Category" }));
    await user.click(screen.getByRole("option", { name: "Non-IT" }));
    await user.click(screen.getByRole("combobox", { name: "Business unit" }));
    await user.click(screen.getByRole("option", { name: "Engineering" }));
    await user.click(screen.getByRole("combobox", { name: "Region" }));
    await user.click(screen.getByRole("option", { name: "Asia Pacific" }));
    expect(asked).toHaveBeenLastCalledWith(
      { status: undefined, assignee: undefined, search: undefined, category: "NON-IT", businessUnit: "BU-1", region: "RG-1" },
      true,
    );
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(asked).toHaveBeenLastCalledWith(
      { status: undefined, assignee: undefined, search: undefined, category: undefined, businessUnit: undefined, region: undefined },
      true,
    );
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it("says the business units and regions could not be loaded, with a Retry, and keeps the queue usable", async () => {
    lookups.fail = true;
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByText(/could not be loaded\. Lists unavailable\./)).toBeInTheDocument();
    expect(screen.getByText("Title 1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(lookups.refetch).toHaveBeenCalledOnce();
  });

  it("waits for who the user is before asking for Assigned to me, and does not wait for the other chips", async () => {
    identity.value = { data: undefined, isPending: true, isError: false, refetch: identity.refetch };
    const user = userEvent.setup();
    renderPage();
    expect(asked).toHaveBeenLastCalledWith({ status: undefined, assignee: undefined }, true);
    await user.click(screen.getByRole("button", { name: "Assigned to me" }));
    expect(asked).toHaveBeenLastCalledWith({ status: "assigned", assignee: undefined }, false);
  });

  it("shows no rows under Assigned to me until who the user is is known, even when the same stage was loaded before", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Assigned" }));
    expect(screen.getByText("Title 1")).toBeInTheDocument();
    identity.value = { data: undefined, isPending: true, isError: false, refetch: identity.refetch };
    await user.click(screen.getByRole("button", { name: "Assigned to me" }));
    expect(screen.queryByText("Title 1")).toBeNull();
    expect(screen.queryByText("Title 2")).toBeNull();
    expect(screen.queryByText("No requests match")).toBeNull();
  });

  it("says who the user could not be read, with a Retry, instead of an empty queue, and leaves the other chips usable", async () => {
    identity.value = { data: undefined, isPending: false, isError: true, error: new Error("Identity unavailable."), refetch: identity.refetch };
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByText("Title 1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Assigned to me" }));
    expect(screen.getByText(/Identity unavailable\./)).toBeInTheDocument();
    expect(screen.queryByText("No requests match")).toBeNull();
    expect(screen.queryByText("Title 1")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(identity.refetch).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "Assigned" }));
    expect(screen.queryByText(/Identity unavailable\./)).toBeNull();
    expect(screen.getByText("Title 1")).toBeInTheDocument();
  });

  it("asks for 15 rows a page, moves between pages, and goes back to the first page when a chip is picked", async () => {
    pages.hasMore = true;
    pages.asked.mockClear();
    const user = userEvent.setup();
    renderPage();
    expect(pages.asked).toHaveBeenLastCalledWith({ limit: 15, offset: 0 });
    await user.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(pages.asked).toHaveBeenLastCalledWith({ limit: 15, offset: 15 });
    await user.click(screen.getByRole("button", { name: "Assigned to me" }));
    expect(pages.asked).toHaveBeenLastCalledWith({ limit: 15, offset: 0 });
    pages.hasMore = false;
  });

  it("keeps the pager when a later page fails, so the person can go back a page", async () => {
    pages.hasMore = true;
    pages.fail = true;
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(screen.getByText(/Page failed\./)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Go to previous page" }));
    expect(pages.asked).toHaveBeenLastCalledWith({ limit: 15, offset: 0 });
    pages.fail = false;
    pages.hasMore = false;
  });

  it("asks for one stage when a chip is picked, and for none with All", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Assigned" }));
    expect(asked).toHaveBeenLastCalledWith({ status: "assigned", assignee: undefined }, true);
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(asked).toHaveBeenLastCalledWith({ status: undefined, assignee: undefined }, true);
  });
});
