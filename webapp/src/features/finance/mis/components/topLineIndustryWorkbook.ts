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
import type { TopLinePeriod } from "../util/misTopLinePeriods";
import type { IndustryCell, IndustryColumn, IndustryTableModel, IndustryView } from "./topLineIndustryTable";

// What ARR By Industry writes to CSV, Excel and PDF, built from the same table
// model the screen draws so the file cannot disagree with it. Numbers stay
// numbers; the screen's thousands and rounding are presentation.

/** ARR is printed in thousands; a count of accounts is not money and is never scaled. */
export const industryScale = (view: IndustryView) => (view === "arr" ? MIS_SCALES.THOUSANDS : MIS_SCALES.UNITS);

export const INDUSTRY_VIEW_LABELS: Readonly<Record<IndustryView, string>> = {
  arr: "ARR (USD '000)",
  accounts: "No. of Accounts",
};

const NAME_COLUMN_WIDTH = 34;
const FIGURE_COLUMN_WIDTH = 14;

// A percent column is named for its period, so a file read by a pivot table or a data
// frame has no two columns called "%".
const headerOf = (column: IndustryColumn): string =>
  column.type === "value" ? column.period.label : `${column.period.label} ${column.label}`;

const numFmtFor = (column: IndustryColumn, view: IndustryView): string =>
  column.type === "value"
    ? view === "arr"
      ? MIS_NUMBER_FORMATS.CURRENCY
      : MIS_NUMBER_FORMATS.COUNT
    : MIS_NUMBER_FORMATS.PERCENTAGE;

export function industryWorkbook(model: IndustryTableModel, view: IndustryView): MisWorkbookSpec {
  const cells = (cellsOf: readonly IndustryCell[]) =>
    cellsOf.map((cell, index) => ({ value: cell.value, numFmt: numFmtFor(model.columns[index], view) }));

  const rows: MisWorkbookRow[] = [
    { cells: [{ value: view === "arr" ? "ARR by industry, in USD." : "Number of accounts, by industry." }] },
    { cells: [] },
    { bold: true, cells: [{ value: "Industry" }, ...model.columns.map((column) => ({ value: headerOf(column) }))] },
    ...model.rows.map((row) => ({ cells: [{ value: row.industry }, ...cells(row.cells)] })),
    { bold: true, cells: [{ value: "Total" }, ...cells(model.total)] },
  ];

  return {
    sheets: [
      {
        name: misSheetName("ARR By Industry"),
        columns: [{ width: NAME_COLUMN_WIDTH }, ...model.columns.map(() => ({ width: FIGURE_COLUMN_WIDTH }))],
        rows,
      },
    ],
  };
}

export function industryExportHeading(input: {
  periods: readonly TopLinePeriod[];
  view: IndustryView;
  saleType: string;
  region: string;
}): Pick<MisPdfHeading, "title" | "lines" | "unitCaption"> {
  return {
    title: "ARR By Industry",
    lines: [
      INDUSTRY_VIEW_LABELS[input.view],
      `Periods: ${input.periods.map((period) => period.label).join(", ")}`,
      `Sale Type: ${input.saleType} · Region: ${input.region}`,
    ],
    unitCaption: input.view === "arr",
  };
}
