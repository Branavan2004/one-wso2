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

import type { OrgChartEntity } from "../api/peopleOpsTypes";

export type StatusFilter = "active" | "inactive" | "all";

/**
 * Resolves a head's email to their display name, for search.
 *
 * The table shows heads as people (avatar + name), so typing a name someone
 * can SEE has to match — searching "Sachin" while looking at a row labelled
 * "Sachin Ranasinghe" and getting nothing is the kind of small betrayal that
 * makes a search feel broken. Emails still match, because the underlying
 * value is still an email.
 */
export type HeadNameLookup = (email: string) => string | undefined;

/**
 * Client-side search + status filter for an org entity list.
 *
 * Client-side because these lists are tens of rows and arrive whole — the
 * endpoints have no search or pagination. Kept out of the component so the
 * matching rules are testable directly.
 *
 * Search covers the entity name, the head's email, and — when `headName` can
 * resolve one — the head's display name. Case-insensitive, and trimmed so a
 * stray space doesn't empty the table.
 */
export function filterOrgEntities(
  entities: OrgChartEntity[],
  search: string,
  status: StatusFilter,
  headName?: HeadNameLookup,
): OrgChartEntity[] {
  const query = search.trim().toLowerCase();

  const matched = entities.filter((entity) => {
    if (status === "active" && !entity.isActive) return false;
    if (status === "inactive" && entity.isActive) return false;
    if (!query) return true;

    if (entity.name.toLowerCase().includes(query)) return true;

    const email = entity.headEmail ?? "";
    if (email.toLowerCase().includes(query)) return true;

    // Only when the roster has loaded and knows this address. Absent, search
    // simply falls back to matching emails rather than failing.
    const name = email ? headName?.(email) : undefined;
    return Boolean(name && name.toLowerCase().includes(query));
  });

  // Active first, then inactive. Under the "All" filter the two would
  // otherwise interleave alphabetically, which buries the entities anyone
  // can actually assign to among archived ones.
  //
  // Only the active flag is compared, so the backend's ORDER BY name
  // survives inside each group — Array.prototype.sort is required to be
  // stable, so equal elements keep their relative order.
  return matched.sort((a, b) => Number(b.isActive) - Number(a.isActive));
}

/** A column the table can sort by, as the People App's header-click sort. */
export type OrgEntitySortKey = "name" | "head" | "employees" | "status";
export type OrgEntitySort = { key: OrgEntitySortKey; direction: "asc" | "desc" } | null;

const byText = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" });

/**
 * Rows ordered by one column, or left as they came (`null`).
 *
 * The head column shows a person, so it sorts by their name, falling back to
 * the email; an entity nobody heads sorts last in either direction rather
 * than filling the top of a descending list with blanks.
 */
export function sortOrgEntities(
  rows: OrgChartEntity[],
  sort: OrgEntitySort,
  headName?: HeadNameLookup,
): OrgChartEntity[] {
  if (!sort) return rows;
  const sign = sort.direction === "asc" ? 1 : -1;
  const headOf = (e: OrgChartEntity) => (e.headEmail ? (headName?.(e.headEmail) ?? e.headEmail) : "");

  return [...rows].sort((a, b) => {
    switch (sort.key) {
      case "name":
        return sign * byText(a.name, b.name);
      case "employees":
        return sign * (a.activeEmployeeCount - b.activeEmployeeCount);
      case "status":
        return sign * (Number(b.isActive) - Number(a.isActive));
      case "head": {
        const [ha, hb] = [headOf(a), headOf(b)];
        if (!ha || !hb) return Number(!ha) - Number(!hb);
        return sign * byText(ha, hb);
      }
    }
  });
}
