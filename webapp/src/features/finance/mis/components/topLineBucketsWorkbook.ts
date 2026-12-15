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


import { MIS_NUMBER_FORMATS, misSheetName, type MisWorkbookRow, type MisWorkbookSpec } from "../export/misWorkbook";
import type { MisPdfHeading } from "../export/misPdf";
import { MIS_SCALES } from "../util/misViewVocabulary";
import type { BucketPeriod } from "./topLineBucketPeriods";
import {
  UNAVAILABLE,
  type BucketCell,
  type BucketRow,
  type BucketValueMode,
  type BucketsTableModel,
  type NetMovementModel,
} from "./topLineBucketsTable";

// What ARR Customer Buckets writes to CSV, Excel and PDF, built from the same
// models the screen draws so the file cannot disagree with it. Numbers stay
// numbers: the screen's thousands and rounding are presentation.

const NAME_COLUMN_WIDTH = 34;
const FIGURE_COLUMN_WIDTH = 14;

function numFmtFor(row: BucketRow, measure: "arr" | "count", valueMode: BucketValueMode): string {
  if (row.kind === "yoy") return MIS_NUMBER_FORMATS.PERCENTAGE;
  if (row.kind === "acv") return MIS_NUMBER_FORMATS.CURRENCY;
  if (valueMode === "percent") return MIS_NUMBER_FORMATS.PERCENTAGE;
  return measure === "arr" ? MIS_NUMBER_FORMATS.CURRENCY : MIS_NUMBER_FORMATS.COUNT;
}

/** An unavailable cell is written as the dash the screen shows; a cell that is empty by design stays blank. */
const figures = (cells: readonly BucketCell[], numFmt: string) =>
  cells.map((cell) => ({ value: cell.text === UNAVAILABLE ? UNAVAILABLE : cell.value, numFmt }));

/** What the figures are, said the way the screen says it: dollars and counts, or a share of the total. */
const measureDescription = (category: string, valueMode: BucketValueMode, unit: string): string =>
  valueMode === "percent"
    ? `${category}: each band as a share of its period's total, by contract size. Average ARR per customer is in ${unit}`
    : `${category}: ARR in ${unit} and customer counts, by contract size`;

export function bucketsWorkbook(input: {
  table: BucketsTableModel;
  movement: NetMovementModel;
  valueMode: BucketValueMode;
  category: string;
}): MisWorkbookSpec {
  const { table, movement, valueMode, category } = input;
  const section = (title: string): MisWorkbookRow => ({ bold: true, cells: [{ value: title }] });

  const rows: MisWorkbookRow[] = [
    { cells: [{ value: `${measureDescription(category, valueMode, "USD")}.` }] },
    { cells: [] },
    { bold: true, cells: [{ value: "ARR Band" }, ...table.periods.map((period) => ({ value: period.label }))] },
    ...table.sections.flatMap((part) => [
      section(part.title),
      ...part.rows.map((row) => ({
        bold: row.kind === "total",
        cells: [{ value: row.label }, ...figures(row.cells, numFmtFor(row, part.measure, valueMode))],
      })),
    ]),
    section("Net ARR Movement"),
    ...movement.rows.map((row) => ({
      bold: row.kind === "total",
      cells: [{ value: row.label }, ...figures(row.cells, MIS_NUMBER_FORMATS.CURRENCY)],
    })),
  ];

  return {
    sheets: [
      {
        name: misSheetName("ARR Customer Buckets"),
        columns: [{ width: NAME_COLUMN_WIDTH }, ...table.periods.map(() => ({ width: FIGURE_COLUMN_WIDTH }))],
        rows,
      },
    ],
  };
}

export function bucketsExportHeading(input: {
  periods: readonly BucketPeriod[];
  category: string;
  valueMode: BucketValueMode;
  filters: readonly string[];
}): Pick<MisPdfHeading, "title" | "lines" | "scale"> {
  return {
    title: "ARR Customer Buckets",
    lines: [
      measureDescription(input.category, input.valueMode, "USD '000"),
      `Periods: ${input.periods.map((period) => period.label).join(", ")}`,
      input.filters.join(" · "),
    ],
    scale: MIS_SCALES.THOUSANDS,
  };
}
