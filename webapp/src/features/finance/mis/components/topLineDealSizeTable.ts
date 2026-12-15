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


import { endOfYear, pacificCivilDate, type MisCivilDate } from "../util/misPacificTime";
import { formatArrThousands, formatCount, formatPercent } from "../util/misTopLineFigures";
import { topLinePeriods } from "../util/misTopLinePeriods";
import { snapshotDatesFor, type BucketPeriod, type BucketSnapshotDate } from "./topLineBucketPeriods";
import type { BucketCell } from "./topLineBucketsTable";
import { ARR_BANDS, EMPLOYEE_BUCKETS, type DealSizeSummary } from "./topLineDealSize";

// Deal Size VS Customer Size: for the newest closed period and the financial year
// before it, how ARR and the customers behind it break down by contract size
// against the employee count of the customer holding it.

/** Newest first, as the source sheet stacks them. Each also carries the 31 December its category comparison reads against. */
export function dealSizePeriods(today: MisCivilDate = pacificCivilDate()): BucketPeriod[] {
  return topLinePeriods(1, today).map(({ key, label, asOf }) => ({
    key,
    label,
    asOf,
    comparedTo: endOfYear(asOf.year - 1),
  }));
}

/**
 * Every distinct day the periods read, oldest first. Exit reads only each period's
 * own book; every other category also needs the one it compares to, and the Moesif
 * window when a period spans it. Switching between those never changes the set.
 */
export function dealSizeSnapshotDates(periods: readonly BucketPeriod[], category: string): BucketSnapshotDate[] {
  return snapshotDatesFor(periods, { ownDaysOnly: category === "Exit" });
}

export interface DealSizeRow {
  label: string;
  kind: "band" | "total" | "percent" | "acv";
  cells: BucketCell[];
}

export interface DealSizeSection {
  title: string;
  measure: "arr" | "count";
  rows: DealSizeRow[];
}

export interface DealSizeTableModel {
  /** The employee buckets, then Total. */
  columns: string[];
  sections: DealSizeSection[];
}

const blank: BucketCell = { text: "", value: null };

/** One period's table: contract size by employee count, with the customer counts beneath. */
export function dealSizeTableModel(summary: DealSizeSummary): DealSizeTableModel {
  const { cells, bandTotals, bucketTotals, total } = summary;
  const bucketKeys = EMPLOYEE_BUCKETS.map((bucket) => bucket.key);

  const arr = (value: number): BucketCell => ({ text: formatArrThousands(value), value });
  const count = (value: number): BucketCell => ({ text: formatCount(value), value });
  const share = (part: number, whole: number, nonZero: boolean): BucketCell => {
    const fraction = (nonZero ? whole !== 0 : whole > 0) ? part / whole : 0;
    return { text: formatPercent(fraction * 100), value: fraction };
  };

  const section = (title: string, measure: "arr" | "count"): DealSizeSection => {
    const read = (figure: { arr: number; customers: number }) => (measure === "arr" ? figure.arr : figure.customers);
    const cell = measure === "arr" ? arr : count;
    const rows: DealSizeRow[] = [
      ...ARR_BANDS.map((band): DealSizeRow => ({
        label: band.label,
        kind: "band",
        cells: [...bucketKeys.map((key) => cell(read(cells[band.key][key]))), cell(read(bandTotals[band.key]))],
      })),
      { label: "Total", kind: "total", cells: [...bucketKeys.map((key) => cell(read(bucketTotals[key]))), cell(read(total))] },
      {
        label: "%",
        kind: "percent",
        cells: [...bucketKeys.map((key) => share(read(bucketTotals[key]), read(total), measure === "arr")),
          share(read(total), read(total), measure === "arr"),
        ],
      },
    ];
    if (measure === "arr") {
      const average = (figure: { arr: number; customers: number }): BucketCell =>
        figure.customers > 0 ? arr(figure.arr / figure.customers) : blank;
      rows.push({ label: "Avg ARR per customer (ACV)", kind: "acv", cells: [...bucketKeys.map((key) => average(bucketTotals[key])), average(total)] });
    }
    return { title, measure, rows };
  };

  return {
    columns: [...EMPLOYEE_BUCKETS.map((bucket) => bucket.label), "Total"],
    sections: [section("ARR by contract size in $'000'", "arr"), section("ARR Customer count", "count")],
  };
}
