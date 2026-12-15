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
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ApprovalItem } from "../../types";
import ApprovalsPage from "./ApprovalsPage";

const item = (id: string): ApprovalItem => ({
  id,
  reference: `PR-2026-0000${id}`,
  title: `Title ${id}`,
  category: "NON-IT",
  status: "submitted",
  requester: { id: "alex@example.com", name: "Alex Morgan", email: "alex@example.com" },
  submittedAt: "2026-10-28T09:12:00.000Z",
  updatedAt: "2026-10-28T09:12:00.000Z",
});

const asked = vi.hoisted(() => vi.fn());
const searched = vi.hoisted(() => vi.fn());
const pages = vi.hoisted(() => ({ asked: vi.fn(), hasMore: false, fail: false }));
vi.mock("../../api/useProcurement", () => ({
  useApprovals: (page: unknown, status?: string, search?: string) => {
    asked(status);
    searched(search);
    pages.asked(page);
    if (pages.fail && (page as { offset: number }).offset > 0) {
      return { data: undefined, isPending: false, isError: true, error: new Error("Page failed."), isPlaceholderData: false, refetch: vi.fn() };
    }
    return {
      data: { items: status === "rejected" ? [] : [item("1"), item("2")], hasMore: pages.hasMore },
      isPending: false,
      isError: false,
      isPlaceholderData: false,
    };
  },
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/procurement/approvals"]}>
      <Routes>
        <Route path="/procurement/approvals" element={<ApprovalsPage />} />
        <Route path="/procurement/approvals/:requestId" element={<h1>Review page</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ApprovalsPage", () => {
  it("lists the requests waiting for the user, with who raised each", () => {
    asked.mockClear();
    renderPage();
    expect(asked).toHaveBeenCalledWith(undefined);
    expect(screen.getAllByText("Alex Morgan")).toHaveLength(2);
    expect(screen.getByText("PR-2026-00001")).toBeInTheDocument();
  });

  it("asks for the requests that match the text typed in the search box, from the first page", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByRole("textbox", { name: "Search" }), " Alex ");
    await waitFor(() => expect(searched).toHaveBeenLastCalledWith("Alex"));
    await user.clear(screen.getByRole("textbox", { name: "Search" }));
    await waitFor(() => expect(searched).toHaveBeenLastCalledWith(undefined));
  });

  it("opens the review page from a click anywhere on the row", async () => {
    renderPage();
    await userEvent.setup().click(screen.getByText("Title 2"));
    expect(screen.getByRole("heading", { name: "Review page" })).toBeInTheDocument();
  });

  it("asks for 15 rows a page, moves between pages, and goes back to the first page when a chip is picked", async () => {
    pages.hasMore = true;
    pages.asked.mockClear();
    const user = userEvent.setup();
    renderPage();
    expect(pages.asked).toHaveBeenLastCalledWith({ limit: 15, offset: 0 });
    await user.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(pages.asked).toHaveBeenLastCalledWith({ limit: 15, offset: 15 });
    await user.click(screen.getByRole("button", { name: "Approved" }));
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

  it("asks for another status when a chip is picked, and says so when there are none", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Rejected" }));
    expect(asked).toHaveBeenLastCalledWith("rejected");
    expect(screen.getByText("No requests with this status")).toBeInTheDocument();
  });
});
