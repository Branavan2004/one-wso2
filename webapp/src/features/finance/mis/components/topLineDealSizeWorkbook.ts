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
import type { DealSizeRow, DealSizeTableModel } from "./topLineDealSizeTable";

// What Deal Size VS Customer Size writes to CSV, Excel and PDF: one sheet, since CSV
// and PDF carry only the first. A Period column names each block, built from the same
// models the screen draws. Numbers stay numbers.

const PERIOD_COLUMN_WIDTH = 12;
const NAME_COLUMN_WIDTH = 34;
const FIGURE_COLUMN_WIDTH = 13;

function numFmtFor(row: DealSizeRow, measure: "arr" | "count"): string {
  if (row.kind === "percent") return MIS_NUMBER_FORMATS.PERCENTAGE;
  if (row.kind === "acv") return MIS_NUMBER_FORMATS.CURRENCY;
  return measure === "arr" ? MIS_NUMBER_FORMATS.CURRENCY : MIS_NUMBER_FORMATS.COUNT;
}

export function dealSizeWorkbook(input: {
  /** A period that did not load has no table, and no rows. */
  periods: readonly { label: string; table: DealSizeTableModel | undefined }[];
  category: string;
}): MisWorkbookSpec {
  const loaded = input.periods.flatMap(({ label, table }) => (table ? [{ label, table }] : []));
  if (loaded.length === 0) return { sheets: [] };

  const periodRows = ({ label, table }: { label: string; table: DealSizeTableModel }): MisWorkbookRow[] =>
    table.sections.flatMap((section) => [
      { bold: true, cells: [{ value: label }, { value: section.title }] },
      ...section.rows.map((row) => ({
        bold: row.kind === "total",
        cells: [
          { value: label },
          { value: row.label },
          ...row.cells.map((cell) => ({ value: cell.value, numFmt: numFmtFor(row, section.measure) })),
        ],
      })),
    ]);

  const { columns } = loaded[0].table;
  return {
    sheets: [
      {
        name: misSheetName("Deal Size VS Customer Size"),
        columns: [
          { width: PERIOD_COLUMN_WIDTH },
          { width: NAME_COLUMN_WIDTH },
          ...columns.map(() => ({ width: FIGURE_COLUMN_WIDTH })),
        ],
        rows: [
          { cells: [{ value: `${input.category}: ARR by contract size and customer size, in USD.` }] },
          { cells: [] },
          {
            bold: true,
            cells: ["Period", "Customer size by no. employees", ...columns].map((value) => ({ value })),
          },
          ...loaded.flatMap(periodRows),
        ],
      },
    ],
  };
}

export function dealSizeExportHeading(input: {
  periods: readonly { label: string }[];
  category: string;
  filters: readonly string[];
}): Pick<MisPdfHeading, "title" | "lines" | "scale"> {
  return {
    title: "Deal Size VS Customer Size",
    lines: [
      `${input.category}: ARR in USD '000, by contract size`,
      `Periods: ${input.periods.map((period) => period.label).join(", ")}`,
      input.filters.join(" · "),
    ],
    scale: MIS_SCALES.THOUSANDS,
  };
}
