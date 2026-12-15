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

/**
 * "Decided by you" on My Approvals (D195): the caller's own decisions, read
 * from the server a page at a time, so it stays quick however long the
 * history grows.
 */

export type DecidedPeriod = "30" | "90" | "year" | "";
export type DecidedDecision = "" | "APPROVED" | "RETURNED";
export type DecidedSort = "decided" | "quote";

/** Opens on the last 90 days: what is usually wanted, and quick. */
export const DEFAULT_DECIDED_PERIOD: DecidedPeriod = "90";
export const DECIDED_PAGE = 50;

export const DECIDED_PERIODS: readonly { readonly value: DecidedPeriod; readonly label: string }[] = [
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "year", label: "This year" },
  { value: "", label: "Any time" },
];

export const DECIDED_DECISIONS: readonly { readonly value: DecidedDecision; readonly label: string }[] = [
  { value: "", label: "All decisions" },
  { value: "APPROVED", label: "Approved" },
  { value: "RETURNED", label: "Returned" },
];

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The first day a period covers (YYYY-MM-DD); "" for any time. */
export function decidedSince(period: DecidedPeriod, today: Date = new Date()): string {
  switch (period) {
    case "30":
    case "90": {
      const d = new Date(today);
      d.setDate(d.getDate() - Number(period));
      return iso(d);
    }
    case "year":
      return iso(new Date(today.getFullYear(), 0, 1));
    default:
      return "";
  }
}

export interface DecidedFilters {
  readonly period: DecidedPeriod;
  readonly decision: DecidedDecision;
  readonly region: string;
  readonly search: string;
  readonly sort: DecidedSort;
  readonly order: "asc" | "desc";
  /** 0-based. */
  readonly page: number;
}

/** The API query for a page of "Decided by you". */
export function decidedQuery(f: DecidedFilters, today: Date = new Date()): Record<string, string> {
  return {
    decision: f.decision,
    region: f.region,
    since: decidedSince(f.period, today),
    q: f.search.trim(),
    sort: f.sort,
    order: f.order,
    limit: String(DECIDED_PAGE),
    offset: String(f.page * DECIDED_PAGE),
  };
}
