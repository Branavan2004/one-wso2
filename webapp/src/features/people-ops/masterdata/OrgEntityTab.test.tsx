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

import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrgChartEntity } from "../api/peopleOpsTypes";

const teams: OrgChartEntity[] = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  name: `Team ${String(i + 1).padStart(2, "0")}`,
  headEmail: "",
  isActive: true,
  activeEmployeeCount: i,
}));

// What the backend currently returns; a test can change it to act out a save.
const backend = vi.hoisted(() => ({ teams: [] as OrgChartEntity[] }));

vi.mock("../api/useOrgChartEntities", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/useOrgChartEntities")>()),
  useOrgChartEntities: () => ({ data: backend.teams, isPending: false, isError: false, refetch: vi.fn() }),
  useCreateOrgChartEntity: () => ({ mutateAsync: vi.fn() }),
  useUpdateOrgChartEntity: () => ({ mutateAsync: vi.fn() }),
  useEmployeesBasicInfo: () => ({ data: [], isPending: false, isLoading: false, isError: false }),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: OrgEntityTab } = await import("./OrgEntityTab");

const tab = () => (
  <NotificationsProvider>
    <OrgEntityTab kind="team" />
  </NotificationsProvider>
);
const show = () => render(tab());

beforeEach(() => {
  backend.teams = teams;
});

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);

describe("OrgEntityTab paging", () => {
  it("shows ten rows a page, as the People App does", () => {
    show();
    expect(names()).toHaveLength(10);
    expect(screen.getByText("1–10 of 12")).toBeInTheDocument();
  });

  it("offers 10, 25 or 50 rows a page, as the other lists do", () => {
    show();
    fireEvent.mouseDown(screen.getByRole("combobox", { name: /rows per page/i }));
    const sizes = within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent);
    expect(sizes).toEqual(["10", "25", "50"]);
  });

  it("moves to the next page", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /next page/i }));
    expect(names()).toEqual(["Team 11", "Team 12"]);
  });

  it("goes back to the first page when the search changes", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /next page/i }));
    fireEvent.change(screen.getByLabelText("Search teams"), { target: { value: "Team" } });
    expect(screen.getByText("1–10 of 12")).toBeInTheDocument();
  });

  // Deactivating the last page's teams while filtered to Active: the page
  // would otherwise sit empty under a pager reading "11–10 of 10".
  it("goes back to the last page with rows when a save shrinks the list", () => {
    const { rerender } = show();
    fireEvent.click(screen.getByRole("button", { name: /next page/i }));
    expect(names()).toEqual(["Team 11", "Team 12"]);

    backend.teams = teams.map((t) => (t.id > 10 ? { ...t, isActive: false } : t));
    rerender(tab());
    expect(names()).toHaveLength(10);
    expect(names()[0]).toBe("Team 01");
    expect(screen.getByText("1–10 of 10")).toBeInTheDocument();
  });
});

describe("OrgEntityTab table", () => {
  it("is on white, not the page's grey", () => {
    show();
    const frame = screen.getByRole("table").closest<HTMLElement>(".MuiTableContainer-root")!;
    expect(getComputedStyle(frame).backgroundColor).toBe("rgb(255, 255, 255)");
  });
});

describe("OrgEntityTab editing", () => {
  // As in the People App, the edit dialog names what's being edited.
  it("names the entity in the edit dialog's title", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Edit Team 03" }));
    expect(screen.getByText("Edit team: Team 03")).toBeInTheDocument();
  });
});

describe("OrgEntityTab sorting", () => {
  it("sorts by a column from its header, and reverses on a second click", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Employees" }));
    expect(names()[0]).toBe("Team 01");
    fireEvent.click(screen.getByRole("button", { name: "Employees" }));
    expect(names()[0]).toBe("Team 12");
  });
});
