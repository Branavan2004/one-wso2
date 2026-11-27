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

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Employee, EmployeeSearchPayload } from "../api/peopleOpsTypes";

// People Ops admin, through the real capability mapping and gate.
vi.mock("@api/useUserInfo", () => ({
  useUserInfo: () => ({ data: { privileges: [987, 999] }, isPending: false, isError: false, refetch: () => {} }),
}));

const backend = vi.hoisted(() => ({
  payloads: [] as EmployeeSearchPayload[],
  rows: [] as Partial<Employee>[],
  total: 0,
}));
vi.mock("../api/useEmployeeReport", () => ({
  isPeopleBackendConfigured: () => true,
  useEmployeeSearch: (payload: EmployeeSearchPayload) => {
    backend.payloads.push(payload);
    // The one-row "Total" request answers with the whole count.
    const total = payload.pagination.limit === 1 ? 940 : backend.total;
    return { data: { employees: backend.rows, totalCount: total }, isLoading: false, isError: false, refetch: vi.fn() };
  },
}));
vi.mock("@features/my/api/useOrgReference", () => ({
  ORG_REFERENCE_KEY: ["people", "org"],
  useOrgReference: () => ({
    businessUnits: [{ id: 3, label: "Engineering" }],
    teams: [],
    subTeams: [],
    units: [],
    careerFunctions: [],
    designations: [],
    companies: [],
    offices: [],
    employmentTypes: [],
    managers: [],
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("../api/useLeadershipGroups", () => ({
  useLeadershipGroups: () => ({ data: [], isLoading: false, isError: false }),
}));

const { default: AllEmployeesPage } = await import("./AllEmployeesPage");

function Where() {
  const { search } = useLocation();
  return <output aria-label="where">{search}</output>;
}

// A record page with Back, so a click that pushed two history entries shows:
// Back would land on the record again instead of the list.
function RecordPage() {
  const navigate = useNavigate();
  return (
    <>
      <p>record page</p>
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
    </>
  );
}

const show = (url = "/people-ops/employees") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/people-ops/employees"
          element={
            <>
              <AllEmployeesPage />
              <Where />
            </>
          }
        />
        <Route path="/people-ops/employees/:employeeId" element={<RecordPage />} />
      </Routes>
    </MemoryRouter>,
  );

const lastPayload = () => backend.payloads.filter((p) => p.pagination.limit !== 1).at(-1)!;
const where = () => screen.getByRole("status", { name: "where" }).textContent;

const person = (id: string, first: string): Partial<Employee> => ({
  employeeId: id,
  firstName: first,
  lastName: "Perera",
  workEmail: `${first.toLowerCase()}@wso2.com`,
  employeeThumbnail: null,
  team: "Platform",
  designation: "Engineer",
  externalDesignation: null,
  startDate: "2021-03-07",
  employmentType: "Permanent",
  employeeStatus: "Active" as Employee["employeeStatus"],
});

beforeEach(() => {
  backend.payloads.length = 0;
  backend.rows = [person("LK100001", "Asha"), person("LK100002", "Ravi")];
  backend.total = 2;
});
afterEach(() => {
  vi.useRealTimers();
});

describe("All Employees", () => {
  it("lists the whole organisation, ten a page, as the People App does", () => {
    show();
    expect(screen.getByRole("link", { name: "Asha Perera" })).toBeInTheDocument();
    expect(lastPayload()).toMatchObject({ leadOnly: false, pagination: { limit: 10, offset: 0 } });
  });

  it("shows the People App's columns, Team included", () => {
    show();
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual([
      "Employee ID",
      "Employee",
      "Email",
      "Team",
      "Designation",
      "External designation",
      "Start date",
      "Employment type",
      "Status",
    ]);
  });

  // Once: the row leaves the link's own click alone, so Back is one step.
  it("opens an employee's record from their name, and Back returns to the list", () => {
    show();
    fireEvent.click(screen.getByRole("link", { name: "Asha Perera" }));
    expect(screen.getByText("record page")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("link", { name: "Asha Perera" })).toBeInTheDocument();
  });

  // As in the People App and the report tables.
  const ashaRow = () => screen.getByRole("link", { name: "Asha Perera" }).closest("tr") as HTMLElement;

  it("opens an employee's record from anywhere on their row", () => {
    show();
    fireEvent.click(within(ashaRow()).getByText("Engineer"));
    expect(screen.getByText("record page")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("link", { name: "Asha Perera" })).toBeInTheDocument();
  });

  // A modified or middle click is meant for a new tab or window.
  it("leaves a modified or middle click on a row alone", () => {
    show();
    fireEvent.click(within(ashaRow()).getByText("Engineer"), { metaKey: true });
    fireEvent.click(within(ashaRow()).getByText("Engineer"), { ctrlKey: true });
    fireEvent.click(within(ashaRow()).getByText("Engineer"), { button: 1 });
    expect(screen.queryByText("record page")).toBeNull();
  });

  it("reads a list from its address, so Back from a record returns to it", () => {
    show("/people-ops/employees?q=perera&page=2&sort=startDate&dir=desc");
    expect(lastPayload()).toMatchObject({
      searchString: "perera",
      pagination: { limit: 10, offset: 10 },
      sort: { sortField: "startDate", sortOrder: "DESC" },
    });
    expect(screen.getByLabelText("Search employees")).toHaveValue("perera");
  });

  it("puts a search in the address once typing pauses", () => {
    vi.useFakeTimers();
    show();
    fireEvent.change(screen.getByLabelText("Search employees"), { target: { value: "asha" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(where()).toContain("q=asha");
    expect(lastPayload().searchString).toBe("asha");
  });

  // Only a hand-edited link holds one; the list opens as usual rather than failing.
  it("opens the usual list from a link whose search the backend would refuse", () => {
    show("/people-ops/employees?q=%3Cjane%3E");
    expect(screen.getByLabelText("Search employees")).toHaveValue("");
    expect(backend.payloads.some((p) => "searchString" in p)).toBe(false);
    expect(screen.getByText("Asha Perera")).toBeInTheDocument();
  });

  it("explains search text the backend would refuse, and doesn't send it", () => {
    vi.useFakeTimers();
    show();
    fireEvent.change(screen.getByLabelText("Search employees"), { target: { value: "asha (" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getByText("Letters, numbers, spaces and @ . _ - ' + only.")).toBeInTheDocument();
    expect(backend.payloads.some((p) => p.searchString?.includes("("))).toBe(false);
  });

  it("sorts from a column header, and reverses on a second click", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Start date" }));
    expect(lastPayload().sort).toEqual({ sortField: "startDate", sortOrder: "ASC" });
    fireEvent.click(screen.getByRole("button", { name: "Start date" }));
    expect(lastPayload().sort).toEqual({ sortField: "startDate", sortOrder: "DESC" });
    expect(where()).toContain("sort=startDate");
  });

  // The backend refuses this sort field with a 400 (a People App bug).
  it("doesn't offer to sort by external designation", () => {
    show();
    expect(screen.queryByRole("button", { name: "External designation" })).toBeNull();
  });

  it("goes back to the first page when the sort changes", () => {
    show("/people-ops/employees?page=3");
    fireEvent.click(screen.getByRole("button", { name: "Start date" }));
    expect(lastPayload().pagination.offset).toBe(0);
  });

  it("counts the whole organisation, and what the filters leave", () => {
    backend.total = 2;
    show("/people-ops/employees?q=perera");
    const counts = screen.getByRole("group", { name: "Counts" });
    expect(within(counts).getByText("940")).toBeInTheDocument();
    expect(within(counts).getByText("2")).toBeInTheDocument();
  });

  it("shows a filter as a chip that can be removed", () => {
    show("/people-ops/employees?bu=3");
    const chip = screen.getByText("Business unit: Engineering");
    expect(lastPayload().filters.businessUnitId).toBe(3);
    fireEvent.click(within(chip.closest(".MuiChip-root") as HTMLElement).getByTestId("CancelIcon"));
    expect(lastPayload().filters.businessUnitId).toBeUndefined();
  });

  it("offers to clear a search that found nobody", () => {
    backend.rows = [];
    backend.total = 0;
    show("/people-ops/employees?q=nobody");
    const empty = screen.getByText("No one matches this search.").parentElement as HTMLElement;
    fireEvent.click(within(empty).getByRole("button", { name: "Clear search" }));
    expect(where()).not.toContain("q=");
  });
});
