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

import { describe, expect, it } from "vitest";
import { EmployeeStatus } from "../api/peopleOpsTypes";
import {
  DEFAULT_DIRECTORY_STATE,
  activeDirectoryFilterCount,
  withoutFilter,
  directorySearchPayload,
  readDirectoryState,
  recallSearch,
  rememberSearch,
  writeDirectoryParams,
  type DirectoryState,
} from "./directoryState";

const read = (query: string) => readDirectoryState(new URLSearchParams(query));

describe("the All Employees list's defaults", () => {
  // As the People App's list opens: everyone current, future joiners left
  // out, by employee ID, ten a page.
  it("opens on current employees, future joiners excluded, by employee ID", () => {
    expect(read("")).toEqual(DEFAULT_DIRECTORY_STATE);
    expect(DEFAULT_DIRECTORY_STATE.filters.employeeStatuses).toEqual([
      EmployeeStatus.Active,
      EmployeeStatus.MarkedLeaver,
      EmployeeStatus.NewJoiner,
    ]);
    expect(DEFAULT_DIRECTORY_STATE.filters.excludeFutureStartDate).toBe(true);
    expect(DEFAULT_DIRECTORY_STATE.sort).toEqual({ field: "employeeId", order: "ASC" });
    expect(DEFAULT_DIRECTORY_STATE.pageSize).toBe(10);
    expect(DEFAULT_DIRECTORY_STATE.page).toBe(0);
  });

  it("writes nothing to the address while everything is at its default", () => {
    expect(writeDirectoryParams(DEFAULT_DIRECTORY_STATE).toString()).toBe("");
  });
});

// Kept in the address so Back from an employee's record returns to the same
// list (decision 2026-11-23), and a list can be shared as a link.
describe("the All Employees list in the address", () => {
  const changed: DirectoryState = {
    search: "perera",
    filters: {
      businessUnitId: 3,
      teamId: 12,
      careerFunctionId: 2,
      designationId: 40,
      companyId: 1,
      officeId: 9,
      employmentTypeIds: [1, 4],
      managerEmail: "lead@example.com",
      gender: "Female",
      employeeStatuses: [EmployeeStatus.Active, EmployeeStatus.Left],
      excludeFutureStartDate: false,
    },
    page: 2,
    pageSize: 25,
    sort: { field: "startDate", order: "DESC" },
  };

  it("comes back exactly as it went in, all but the search", () => {
    expect(readDirectoryState(writeDirectoryParams(changed))).toEqual({ ...changed, search: "" });
  });

  it("keeps a cleared status list apart from the default one", () => {
    const anyStatus = { ...DEFAULT_DIRECTORY_STATE, filters: { ...DEFAULT_DIRECTORY_STATE.filters, employeeStatuses: [] } };
    expect(readDirectoryState(writeDirectoryParams(anyStatus)).filters.employeeStatuses).toEqual([]);
  });

  it("shows pages from 1, as people say them", () => {
    expect(writeDirectoryParams({ ...DEFAULT_DIRECTORY_STATE, page: 2 }).get("page")).toBe("3");
  });

  // A hand-edited or stale link mustn't produce a request the backend refuses.
  it("ignores values that make no sense", () => {
    const state = read("bu=abc&team=-4&size=7&page=0&sort=externalDesignation&dir=sideways&type=1,x&status=Retired");
    expect(state.filters.businessUnitId).toBeUndefined();
    expect(state.filters.teamId).toBeUndefined();
    expect(state.pageSize).toBe(10);
    expect(state.page).toBe(0);
    expect(state.sort).toEqual({ field: "employeeId", order: "ASC" });
    expect(state.filters.employmentTypeIds).toEqual([1]);
    expect(state.filters.employeeStatuses).toEqual(DEFAULT_DIRECTORY_STATE.filters.employeeStatuses);
  });

  // A search can hold a NIC, phone or personal email, which an address carries
  // into browser history, shared links and server logs.
  it("never writes the search into the address, nor reads one from it", () => {
    const searched = { ...DEFAULT_DIRECTORY_STATE, search: "199012345678" };
    expect(writeDirectoryParams(searched).has("q")).toBe(false);
    expect(writeDirectoryParams(searched).toString()).not.toContain("199012345678");
    const old = read("q=199012345678");
    expect(old.search).toBe("");
    expect("searchString" in directorySearchPayload(old)).toBe(false);
  });
});

describe("the search, kept for the tab", () => {
  it("is found again once remembered, and starts empty", () => {
    rememberSearch("");
    expect(recallSearch()).toBe("");
    rememberSearch("perera");
    expect(recallSearch()).toBe("perera");
    rememberSearch("");
  });
});

describe("counting the filters in force", () => {
  const defaults = DEFAULT_DIRECTORY_STATE.filters;

  // The defaults aren't a filter anyone chose — the People App's badge
  // counted them and read "2" on a fresh list.
  it("counts nothing at the defaults", () => {
    expect(activeDirectoryFilterCount(defaults)).toBe(0);
  });

  it("counts each filter changed, the status list and the future-joiner switch as one each", () => {
    expect(
      activeDirectoryFilterCount({
        ...defaults,
        teamId: 2,
        employmentTypeIds: [1, 4],
        employeeStatuses: [EmployeeStatus.Left],
        excludeFutureStartDate: false,
      }),
    ).toBe(4);
  });
});

describe("removing one filter", () => {
  const defaults = DEFAULT_DIRECTORY_STATE.filters;

  it("clears what sat under a parent, which may not belong elsewhere", () => {
    const next = withoutFilter({ ...defaults, businessUnitId: 1, teamId: 2, unitId: 4 }, "businessUnitId");
    expect(next.businessUnitId).toBeUndefined();
    expect(next.teamId).toBeUndefined();
    expect(next.unitId).toBeUndefined();
  });

  it("puts the statuses and the future-joiner switch back to their defaults", () => {
    expect(withoutFilter({ ...defaults, employeeStatuses: [] }, "employeeStatuses").employeeStatuses).toEqual(
      defaults.employeeStatuses,
    );
    expect(
      withoutFilter({ ...defaults, excludeFutureStartDate: false }, "excludeFutureStartDate").excludeFutureStartDate,
    ).toBe(true);
  });
});

describe("the All Employees search request", () => {
  it("asks for the whole organisation, not the caller's team", () => {
    expect(directorySearchPayload(DEFAULT_DIRECTORY_STATE).leadOnly).toBe(false);
  });

  it("pages, sorts and filters as the list shows", () => {
    const payload = directorySearchPayload({
      ...DEFAULT_DIRECTORY_STATE,
      search: "  perera ",
      page: 3,
      pageSize: 25,
      sort: { field: "fullName", order: "DESC" },
      filters: { ...DEFAULT_DIRECTORY_STATE.filters, teamId: 12 },
    });
    expect(payload.searchString).toBe("perera");
    expect(payload.pagination).toEqual({ limit: 25, offset: 75 });
    expect(payload.sort).toEqual({ sortField: "fullName", sortOrder: "DESC" });
    expect(payload.filters).toMatchObject({ teamId: 12, excludeFutureStartDate: true });
  });

  it("leaves the search out when there is none", () => {
    expect("searchString" in directorySearchPayload({ ...DEFAULT_DIRECTORY_STATE, search: "   " })).toBe(false);
  });
});
