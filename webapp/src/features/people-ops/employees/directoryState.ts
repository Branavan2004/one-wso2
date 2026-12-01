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

// The All Employees list's state — search, filters, sort and page — and its
// place in the address.
//
// Filters, sort and page live in the address rather than in component state,
// so that Back from an employee's record returns to exactly the list someone
// left, and a filtered list can be shared as a link. The search doesn't: it
// can hold a NIC, phone number or personal email, which an address carries
// into browser history, shared links and server logs. It's kept in memory
// for as long as the tab is open (see rememberSearch), so Back still restores it.
//
// Only what differs from the defaults is written, so the plain list has a
// plain address, and anything a stale or hand-edited link gets wrong is
// dropped rather than sent: a bad id, page size or sort field would otherwise
// become a request the backend refuses.

import { isSortableField, type SortableField } from "@features/my/my-team/util/teamSearch";
import { EmployeeStatus, type EmployeeSearchPayload, type Filters } from "../api/peopleOpsTypes";

export const DIRECTORY_PAGE_SIZES = [10, 25, 50] as const;
export type DirectoryPageSize = (typeof DIRECTORY_PAGE_SIZES)[number];

export interface DirectorySort {
  field: SortableField;
  order: "ASC" | "DESC";
}

export interface DirectoryState {
  /** What's in the search, untrimmed — it's trimmed when sent. */
  search: string;
  filters: Filters;
  /** Zero-based; the address shows it from 1. */
  page: number;
  pageSize: DirectoryPageSize;
  sort: DirectorySort;
}

/** People App's current-employee scope; with future joiners excluded, the backend drops New joiner. */
export const DEFAULT_DIRECTORY_STATUSES: EmployeeStatus[] = [
  EmployeeStatus.Active,
  EmployeeStatus.MarkedLeaver,
  EmployeeStatus.NewJoiner,
];

export const DEFAULT_DIRECTORY_STATE: DirectoryState = {
  search: "",
  filters: {
    employeeStatuses: DEFAULT_DIRECTORY_STATUSES,
    excludeFutureStartDate: true,
  },
  page: 0,
  pageSize: 10,
  sort: { field: "employeeId", order: "ASC" },
};

// The search last committed on the list, kept for as long as the tab is open:
// leaving for a record and coming Back finds it again, and a reload starts
// clean. A module variable rather than sessionStorage, which would also hold
// it after the tab is reloaded.
let lastSearch = "";

/** The search the list last committed, or "" in a fresh tab. */
export function recallSearch(): string {
  return lastSearch;
}

/** Keeps the list's search for when it's opened again in this tab. */
export function rememberSearch(search: string): void {
  lastSearch = search;
}

// Single-id filters and the address key each is written under.
const ID_PARAMS = [
  ["businessUnitId", "bu"],
  ["teamId", "team"],
  ["subTeamId", "subTeam"],
  ["unitId", "unit"],
  ["careerFunctionId", "cf"],
  ["designationId", "designation"],
  ["companyId", "company"],
  ["officeId", "office"],
] as const satisfies readonly (readonly [keyof Filters, string])[];

const ALL_STATUSES = Object.values(EmployeeStatus);

function positiveInt(raw: string | null): number | undefined {
  if (raw === null || !/^\d+$/.test(raw)) return undefined;
  const n = Number(raw);
  return n > 0 ? n : undefined;
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && [...a].sort().join("\n") === [...b].sort().join("\n");
}

export function readDirectoryState(params: URLSearchParams): DirectoryState {
  const filters: Filters = {};

  for (const [key, param] of ID_PARAMS) {
    const id = positiveInt(params.get(param));
    if (id !== undefined) filters[key] = id;
  }

  const types = (params.get("type") ?? "")
    .split(",")
    .map((part) => positiveInt(part))
    .filter((id): id is number => id !== undefined);
  if (types.length > 0) filters.employmentTypeIds = types;

  const manager = params.get("manager")?.trim();
  if (manager) filters.managerEmail = manager;
  const gender = params.get("gender")?.trim();
  if (gender) filters.gender = gender;

  // "any" is the deliberate empty list — every status, Left included.
  const status = params.get("status");
  if (status === "any") {
    filters.employeeStatuses = [];
  } else {
    const chosen = (status ?? "")
      .split(",")
      .filter((s): s is EmployeeStatus => (ALL_STATUSES as string[]).includes(s));
    filters.employeeStatuses = chosen.length > 0 ? chosen : DEFAULT_DIRECTORY_STATUSES;
  }

  filters.excludeFutureStartDate = params.get("future") !== "include";

  const page = positiveInt(params.get("page"));
  const size = Number(params.get("size"));
  const sortField = params.get("sort");
  const dir = params.get("dir");

  // The search never comes from the address: an old link's `q` is ignored.
  return {
    search: "",
    filters,
    page: page ? page - 1 : 0,
    pageSize: (DIRECTORY_PAGE_SIZES as readonly number[]).includes(size)
      ? (size as DirectoryPageSize)
      : DEFAULT_DIRECTORY_STATE.pageSize,
    sort:
      sortField && isSortableField(sortField)
        ? { field: sortField, order: dir === "desc" ? "DESC" : "ASC" }
        : DEFAULT_DIRECTORY_STATE.sort,
  };
}

export function writeDirectoryParams(state: DirectoryState): URLSearchParams {
  const params = new URLSearchParams();
  const { filters } = state;

  for (const [key, param] of ID_PARAMS) {
    const id = filters[key];
    if (typeof id === "number") params.set(param, String(id));
  }
  if (filters.employmentTypeIds?.length) params.set("type", filters.employmentTypeIds.join(","));
  if (filters.managerEmail) params.set("manager", filters.managerEmail);
  if (filters.gender) params.set("gender", filters.gender);

  const statuses = filters.employeeStatuses ?? DEFAULT_DIRECTORY_STATUSES;
  if (statuses.length === 0) params.set("status", "any");
  else if (!sameList(statuses, DEFAULT_DIRECTORY_STATUSES)) params.set("status", statuses.join(","));

  if (filters.excludeFutureStartDate === false) params.set("future", "include");
  if (state.page > 0) params.set("page", String(state.page + 1));
  if (state.pageSize !== DEFAULT_DIRECTORY_STATE.pageSize) params.set("size", String(state.pageSize));

  const { sort } = state;
  const defaultSort = DEFAULT_DIRECTORY_STATE.sort;
  if (sort.field !== defaultSort.field || sort.order !== defaultSort.order) {
    params.set("sort", sort.field);
    params.set("dir", sort.order === "DESC" ? "desc" : "asc");
  }
  return params;
}

/**
 * How many filters differ from the defaults — the badge and whether anything
 * is narrowing the list. The defaults themselves don't count: the People App
 * counted them, so its badge read "2" on a list nobody had touched.
 */
export function activeDirectoryFilterCount(filters: Filters): number {
  let count = 0;
  for (const [key] of ID_PARAMS) if (typeof filters[key] === "number") count += 1;
  if (filters.employmentTypeIds?.length) count += 1;
  if (filters.managerEmail) count += 1;
  if (filters.gender) count += 1;
  if (!sameList(filters.employeeStatuses ?? DEFAULT_DIRECTORY_STATUSES, DEFAULT_DIRECTORY_STATUSES)) count += 1;
  if (filters.excludeFutureStartDate === false) count += 1;
  return count;
}

/** What each org parent invalidates when it's removed. */
const CHILDREN: Partial<Record<keyof Filters, (keyof Filters)[]>> = {
  businessUnitId: ["teamId", "subTeamId", "unitId"],
  teamId: ["subTeamId", "unitId"],
  subTeamId: ["unitId"],
  careerFunctionId: ["designationId"],
  companyId: ["officeId"],
};

/** The filters with one put back to its default — and, for a parent, what sat under it. */
export function withoutFilter(filters: Filters, key: keyof Filters): Filters {
  const next: Filters = { ...filters };
  if (key === "employeeStatuses") next.employeeStatuses = DEFAULT_DIRECTORY_STATUSES;
  else if (key === "excludeFutureStartDate") next.excludeFutureStartDate = true;
  else delete next[key];
  for (const child of CHILDREN[key] ?? []) delete next[child];
  return next;
}

/** The org-wide search behind the list. */
export function directorySearchPayload(state: DirectoryState): EmployeeSearchPayload {
  const search = state.search.trim();
  return {
    ...(search ? { searchString: search } : {}),
    filters: state.filters,
    pagination: { limit: state.pageSize, offset: state.page * state.pageSize },
    sort: { sortField: state.sort.field, sortOrder: state.sort.order },
    // Every employee, not the caller's own reports — an admin who is also a
    // lead still sees the whole organisation here, as in the People App.
    leadOnly: false,
  };
}
