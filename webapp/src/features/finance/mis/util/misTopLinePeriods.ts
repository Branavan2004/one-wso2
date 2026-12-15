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

// The period ladder every Top Line Analysis view reads from, so the views can be
// compared row for row. Every period here is closed: none is read "as of today",
// so a figure never moves while its period is still open.
//
// Periods are Pacific civil dates, not the viewer's local `Date`: the year a period
// lands in is decided in California, and a reader in Colombo has to be shown the
// same one.

import { endOfMonth, endOfYear, pacificCivilDate, type MisCivilDate } from "./misPacificTime";

export type TopLinePeriodKind = "fy" | "quarter";

export interface TopLinePeriod {
  /** `2025-FY` or `2026-Q3`. */
  key: string;
  /** `2025 FY` or `2026 Q3`. */
  label: string;
  kind: TopLinePeriodKind;
  /** The day the period's book is read. */
  asOf: MisCivilDate;
}

export interface TopLineQuarter {
  key: string;
  kind: "quarter";
  year: number;
  /** 1–4. */
  quarter: number;
  asOf: MisCivilDate;
  /** The last day of the quarter before, which a quarter-over-quarter figure reads against. */
  comparedTo: MisCivilDate;
}

const quarterEnd = (year: number, quarter: number): MisCivilDate => endOfMonth(year, quarter * 3);

const quarterOf = ({ month }: MisCivilDate): number => Math.ceil(month / 3);

const previousQuarter = (year: number, quarter: number) =>
  quarter === 1 ? { year: year - 1, quarter: 4 } : { year, quarter: quarter - 1 };

/** `count` financial years, newest first, starting at `newestYear`, each read at 31 December. */
function yearLadder(newestYear: number, count: number): TopLinePeriod[] {
  return Array.from({ length: Math.max(0, count) }, (_, back) => {
    const year = newestYear - back;
    return { key: `${year}-FY`, label: `${year} FY`, kind: "fy" as const, asOf: endOfYear(year) };
  });
}

/** The last `count` closed financial years, newest first. */
export function closedYearPeriods(count = 1, today: MisCivilDate = pacificCivilDate()): TopLinePeriod[] {
  return yearLadder(today.year - 1, count);
}

/**
 * The newest closed period followed by `closedYears` earlier closed financial
 * years, newest first, as the source sheets stack them.
 *
 * The newest is the last closed quarter read at its final day, except in Q1:
 * that quarter is Q4, whose close is the year's close, so the financial year
 * stands in for it rather than showing the same snapshot twice.
 */
export function topLinePeriods(closedYears = 1, today: MisCivilDate = pacificCivilDate()): TopLinePeriod[] {
  const last = previousQuarter(today.year, quarterOf(today));
  if (last.quarter === 4) return yearLadder(last.year, closedYears + 1);
  return [
    {
      key: `${last.year}-Q${last.quarter}`,
      label: `${last.year} Q${last.quarter}`,
      kind: "quarter",
      asOf: quarterEnd(last.year, last.quarter),
    },
    ...yearLadder(today.year - 1, closedYears),
  ];
}

/** The last `count` closed quarters, newest first, each carrying the quarter end it compares to. */
export function closedQuarterPeriods(count = 1, today: MisCivilDate = pacificCivilDate()): TopLineQuarter[] {
  const quarters: TopLineQuarter[] = [];
  let cursor = previousQuarter(today.year, quarterOf(today));
  for (let i = 0; i < count; i += 1) {
    const prior = previousQuarter(cursor.year, cursor.quarter);
    quarters.push({
      key: `${cursor.year}-Q${cursor.quarter}`,
      kind: "quarter",
      year: cursor.year,
      quarter: cursor.quarter,
      asOf: quarterEnd(cursor.year, cursor.quarter),
      comparedTo: quarterEnd(prior.year, prior.quarter),
    });
    cursor = prior;
  }
  return quarters;
}
