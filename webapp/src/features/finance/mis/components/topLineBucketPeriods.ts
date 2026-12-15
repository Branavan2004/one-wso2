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


import { endOfYear, type MisCivilDate } from "../util/misPacificTime";
import { closedQuarterPeriods, closedYearPeriods } from "../util/misTopLinePeriods";
import { MOESIF_BOOK, civilDateKey } from "./topLineDealSize";

// The columns of ARR Customer Buckets and the books they need. Every column is
// closed, and each carries the book its ARR Category comparison reads against.

export type BucketView = "annual" | "quarterly";

export const BUCKET_VIEWS: readonly { value: BucketView; label: string }[] = [
  { value: "annual", label: "Annual" },
  { value: "quarterly", label: "Quarterly" },
];

export const ANNUAL_YEARS = 4;
export const QUARTERLY_PERIODS = 8;

export interface BucketPeriod {
  key: string;
  /** The sheet's own labels: `2025`, or `3Q2025`. */
  label: string;
  asOf: MisCivilDate;
  comparedTo: MisCivilDate;
}

/** The last four closed calendar years, oldest first, each compared to the 31 December before it. */
function annualPeriods(today?: MisCivilDate): BucketPeriod[] {
  return closedYearPeriods(ANNUAL_YEARS, today)
    .reverse()
    .map(({ key, asOf }) => ({ key, label: String(asOf.year), asOf, comparedTo: endOfYear(asOf.year - 1) }));
}

/** The last eight closed quarters, oldest first, each compared to the quarter end before it. */
function quarterlyPeriods(today?: MisCivilDate): BucketPeriod[] {
  return closedQuarterPeriods(QUARTERLY_PERIODS, today)
    .reverse()
    .map(({ key, year, quarter, asOf, comparedTo }) => ({ key, label: `${quarter}Q${year}`, asOf, comparedTo }));
}

export const bucketPeriods = (view: BucketView, today?: MisCivilDate): BucketPeriod[] =>
  view === "quarterly" ? quarterlyPeriods(today) : annualPeriods(today);

export interface BucketSnapshotDate {
  /** `yyyy-MM-dd`. */
  key: string;
  date: MisCivilDate;
}

/**
 * Every distinct day the periods read, oldest first. One column's day is the next
 * one's comparison, so M columns need M + 1 books rather than 2M. A column that
 * spans the Moesif window also needs the window's two ends. A category that reads
 * only each period's own book (Exit) asks for `ownDaysOnly`.
 */
export function snapshotDatesFor(
  periods: readonly BucketPeriod[],
  { ownDaysOnly = false }: { ownDaysOnly?: boolean } = {},
): BucketSnapshotDate[] {
  const byKey = new Map<string, MisCivilDate>();
  const add = (date: MisCivilDate) => byKey.set(civilDateKey(date), date);

  const windowStart = civilDateKey(MOESIF_BOOK.windowStart);
  const windowEnd = civilDateKey(MOESIF_BOOK.windowEnd);
  for (const period of periods) {
    add(period.asOf);
    if (ownDaysOnly) continue;
    add(period.comparedTo);
    if (civilDateKey(period.asOf) > windowStart && civilDateKey(period.comparedTo) < windowEnd) {
      add(MOESIF_BOOK.windowStart);
      add(MOESIF_BOOK.windowEnd);
    }
  }

  return [...byKey.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, date]) => ({ key, date }));
}
