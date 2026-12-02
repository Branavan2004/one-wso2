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

// Master Data's Career Functions and Leadership Attributes, as the People App
// has them. The rules are the real ones; only the network is faked.

import { useSyncExternalStore } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CareerFunction, Designation } from "../masterdata/careerFunctions";
import type { LeadershipAttribute } from "../masterdata/leadershipAttributes";

vi.mock("@api/useUserInfo", () => ({
  useUserInfo: () => ({ data: { privileges: [987, 999] }, isPending: false, isError: false, refetch: () => {} }),
}));
vi.mock("../api/useEmployeeReport", () => ({ isPeopleBackendConfigured: () => true }));

const data = vi.hoisted(() => ({
  careerFunctions: [] as CareerFunction[],
  designations: [] as Designation[],
  attributes: [] as LeadershipAttribute[],
  saveCareerFunction: vi.fn(),
  saveDesignation: vi.fn(),
  saveAttribute: vi.fn(),
}));
const list = <T,>(rows: T[]) => ({ data: rows, isPending: false, isSuccess: true, isError: false, refetch: vi.fn() });
// Designations a test replaces mid-way re-render whoever reads them, as React
// Query does after a save. A re-render from the top wouldn't reach them: the
// React Compiler keeps the page's inner element.
const designationReaders = new Set<() => void>();
const replaceDesignations = (next: Designation[]) =>
  act(() => {
    data.designations = next;
    designationReaders.forEach((notify) => notify());
  });
vi.mock("../api/useMasterDataLists", () => ({
  useAllCareerFunctions: () => list(data.careerFunctions),
  useAllDesignations: () =>
    list(
      useSyncExternalStore(
        (notify) => {
          designationReaders.add(notify);
          return () => designationReaders.delete(notify);
        },
        () => data.designations,
      ),
    ),
  useAllLeadershipAttributes: () => list(data.attributes),
  useSaveCareerFunction: () => ({ mutateAsync: data.saveCareerFunction }),
  useSaveDesignation: () => ({ mutateAsync: data.saveDesignation }),
  useSaveLeadershipAttribute: () => ({ mutateAsync: data.saveAttribute }),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: CareerFunctionsPage } = await import("./CareerFunctionsPage");
const { default: LeadershipAttributesPage } = await import("./LeadershipAttributesPage");

const show = (page: React.ReactNode) =>
  render(
    <NotificationsProvider>
      <MemoryRouter>{page}</MemoryRouter>
    </NotificationsProvider>,
  );

const dialogGone = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

beforeEach(() => {
  data.careerFunctions = [
    { id: 1, careerFunction: "Engineering", isActive: true, activeEmployeeCount: 12 },
    { id: 2, careerFunction: "Archived", isActive: false, activeEmployeeCount: 0 },
  ];
  data.designations = [
    { id: 10, designation: "Senior Engineer", jobBand: 7, careerFunctionId: 1, isActive: true, activeEmployeeCount: 5 },
    { id: 11, designation: "Engineer", jobBand: 5, careerFunctionId: 1, isActive: true, activeEmployeeCount: 7 },
    { id: 12, designation: "Old Title", jobBand: null, careerFunctionId: null, isActive: true, activeEmployeeCount: 2 },
  ];
  data.attributes = [
    { id: 1, name: "Leadership Group", isActive: true, holderCount: 4 },
    { id: 2, name: "Alumni", isActive: false, holderCount: 0 },
  ];
  for (const fn of [data.saveCareerFunction, data.saveDesignation, data.saveAttribute]) fn.mockReset().mockResolvedValue(undefined);
});

// The first width cap above an element, or null when it can use the page's full width.
const widthCap = (el: HTMLElement) => {
  for (let e = el.parentElement; e; e = e.parentElement) {
    const cap = getComputedStyle(e).maxWidth;
    if (cap && cap !== "none") return cap;
  }
  return null;
};

describe("Career Functions", () => {
  it("opens the first active career function, its designations up its job bands", () => {
    show(<CareerFunctionsPage />);
    expect(screen.getByRole("heading", { name: "Engineering" })).toBeInTheDocument();
    expect(screen.getByText("2 designations · 12 employees")).toBeInTheDocument();
    expect(screen.getByText("5–7")).toBeInTheDocument();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getAllByRole("cell")[0].textContent)).toEqual(["Engineer", "Senior Engineer"]);
  });

  it("names its search boxes and its count column as the other pages do", () => {
    show(<CareerFunctionsPage />);
    expect(screen.getByPlaceholderText("Search functions")).toHaveAccessibleName("Search career functions");
    expect(screen.getByPlaceholderText("Search designations")).toHaveAccessibleName("Search designations");
    expect(screen.queryByText("Emp.")).toBeNull();
  });

  it("sorts designations from a column heading, reversing on a second click and going back to page 1", async () => {
    data.designations = Array.from({ length: 27 }, (_, i) => ({
      id: 100 + i,
      designation: `Title ${String(i + 1).padStart(2, "0")}`,
      jobBand: i + 1,
      careerFunctionId: 1,
      isActive: true,
      activeEmployeeCount: 27 - i,
    }));
    const titles = () => screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0].textContent);
    const heading = (name: string) => screen.getByRole("columnheader", { name });
    show(<CareerFunctionsPage />);
    expect(titles()[0]).toBe("Title 01");
    await userEvent.click(screen.getByRole("button", { name: /next page/i }));

    await userEvent.click(screen.getByRole("button", { name: "Employees" }));
    expect(heading("Employees")).toHaveAttribute("aria-sort", "ascending");
    expect(titles()[0]).toBe("Title 27");
    expect(screen.getByText("1–25 of 27")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Employees" }));
    expect(heading("Employees")).toHaveAttribute("aria-sort", "descending");
    expect(titles()[0]).toBe("Title 01");

    await userEvent.click(screen.getByRole("button", { name: "Designation" }));
    await userEvent.click(screen.getByRole("button", { name: "Designation" }));
    expect(heading("Designation")).toHaveAttribute("aria-sort", "descending");
    expect(heading("Employees")).not.toHaveAttribute("aria-sort");
    expect(titles()[0]).toBe("Title 27");
  });

  // An edit that moves the last page's designations to another career
  // function: the table would otherwise sit empty under a pager on page 1.
  it("goes back to the last page with rows when an edit shrinks the list", async () => {
    data.designations = Array.from({ length: 27 }, (_, i) => ({
      id: 100 + i,
      designation: `Title ${String(i + 1).padStart(2, "0")}`,
      jobBand: i + 1,
      careerFunctionId: 1,
      isActive: true,
      activeEmployeeCount: 0,
    }));
    const titles = () => screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0].textContent);
    show(<CareerFunctionsPage />);
    await userEvent.click(screen.getByRole("button", { name: /next page/i }));
    expect(titles()).toEqual(["Title 26", "Title 27"]);

    replaceDesignations(data.designations.map((d) => (d.id >= 125 ? { ...d, careerFunctionId: null } : d)));
    expect(titles()).toHaveLength(25);
    expect(titles()[0]).toBe("Title 01");
    expect(screen.getByText("1–25 of 25")).toBeInTheDocument();
  });

  // Designations from before every one needed a career function.
  it("lists unassigned designations on their own, without adding to them", async () => {
    show(<CareerFunctionsPage />);
    await userEvent.click(screen.getByRole("button", { name: /Unassigned/ }));
    expect(screen.getByText("Old Title")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add designation" })).toBeNull();
  });

  // The People App let one be added under a retired career function.
  it("won't add a designation to a retired career function", async () => {
    show(<CareerFunctionsPage />);
    await userEvent.click(screen.getByRole("button", { name: /^Archived/ }));
    expect(screen.getByRole("button", { name: "Add designation" })).toBeDisabled();
  });

  it("adds a designation to the career function that's open", async () => {
    show(<CareerFunctionsPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Add designation" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByRole("textbox", { name: /Designation name/ }), "Lead Engineer");
    await user.type(within(dialog).getByRole("textbox", { name: "Job band" }), "8");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(data.saveDesignation).toHaveBeenCalledWith({
      body: { designation: "Lead Engineer", jobBand: 8, careerFunctionId: 1 },
    });
    expect(await screen.findByText("Designation created")).toBeInTheDocument();
  });

  it("won't repeat an active designation's name in the same career function", async () => {
    show(<CareerFunctionsPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Add designation" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByRole("textbox", { name: /Designation name/ }), "engineer");
    expect(within(dialog).getByText("An active designation with this name already exists in this career function.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Create" })).toBeDisabled();
  });

  it("can't switch off a career function that still has active employees", async () => {
    show(<CareerFunctionsPage />);
    await userEvent.click(screen.getByRole("button", { name: "Edit Engineering" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("switch")).toBeDisabled();
    const refusal = "This career function has 12 active employees or new joiners and cannot be deactivated.";
    expect(within(dialog).getByText(refusal)).toBeInTheDocument();
  });

  it("renames a career function, sending only the name", async () => {
    show(<CareerFunctionsPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit Engineering" }));
    const name = within(screen.getByRole("dialog")).getByRole("textbox", { name: /Career function name/ });
    await user.clear(name);
    await user.type(name, "Software Engineering");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(data.saveCareerFunction).toHaveBeenCalledWith({ id: 1, body: { careerFunction: "Software Engineering" } });
    await dialogGone();
  });
});

describe("Leadership Attributes", () => {
  it("lists each with its holders, retired ones after the active", () => {
    show(<LeadershipAttributesPage />);
    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Leadership Group")).toBeInTheDocument();
    expect(within(rows[0]).getByText("4")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Retired")).toBeInTheDocument();
  });

  it("uses the page's full width, as Career Functions does", () => {
    show(<LeadershipAttributesPage />);
    expect(widthCap(screen.getByRole("table"))).toBeNull();
  });

  it("lists them on white, not the page's grey", () => {
    show(<LeadershipAttributesPage />);
    const frame = screen.getByRole("table").closest<HTMLElement>(".MuiTableContainer-root")!;
    expect(getComputedStyle(frame).backgroundColor).toBe("rgb(255, 255, 255)");
  });

  it("holds a new name to the backend's rule and to being unique, retired ones included", async () => {
    show(<LeadershipAttributesPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Add leadership attribute" }));
    const dialog = screen.getByRole("dialog");
    const name = within(dialog).getByRole("textbox", { name: /Leadership attribute name/ });
    await user.type(name, "=cmd");
    expect(within(dialog).getByText("Must start with a letter and use only letters, numbers, spaces, &, -, ' and .")).toBeInTheDocument();
    await user.clear(name);
    await user.type(name, "alumni");
    expect(within(dialog).getByText("A leadership attribute with this name already exists.")).toBeInTheDocument();
    await user.clear(name);
    await user.type(name, "Mentor");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(data.saveAttribute).toHaveBeenCalledWith({ body: { name: "Mentor" } });
    expect(await screen.findByText("Leadership attribute created")).toBeInTheDocument();
  });

  it("can't retire one someone still holds", async () => {
    show(<LeadershipAttributesPage />);
    await userEvent.click(screen.getByRole("button", { name: "Edit Leadership Group" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("switch")).toBeDisabled();
    expect(within(dialog).getByText("Held by 4 current employees. Remove it from them before retiring it.")).toBeInTheDocument();
  });

  it("brings a retired one back", async () => {
    show(<LeadershipAttributesPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit Alumni" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("switch"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(data.saveAttribute).toHaveBeenCalledWith({ id: 2, body: { isActive: true } });
  });
});
