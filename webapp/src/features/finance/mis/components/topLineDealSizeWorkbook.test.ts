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
import { misWorkbookCsv, rowsAfterCaption } from "../export/misCsv";
import { misPdfTable } from "../export/misPdf";
import { MIS_NUMBER_FORMATS } from "../export/misWorkbook";
import { MIS_SCALES } from "../util/misViewVocabulary";
import { MEASURE_FIELD, summarizeDealSize } from "./topLineDealSize";
import { dealSizeTableModel } from "./topLineDealSizeTable";
import { dealSizeExportHeading, dealSizeWorkbook } from "./topLineDealSizeWorkbook";

const summary = summarizeDealSize(
  [{ id: "a", arrGrandTotal: 60_000, employeeCount: "11-50" }, { id: "b", arrGrandTotal: 20_000, employeeCount: "10001+" }],
  [],
  { category: "Exit", measureField: MEASURE_FIELD.ALL_BU },
);
const table = dealSizeTableModel(summary);
const workbook = dealSizeWorkbook({
  periods: [{ label: "2026 Q3", table }, { label: "2025 FY", table: undefined }, { label: "2024 FY", table }],
  category: "Exit",
});

describe("dealSizeWorkbook", () => {
  it("writes one sheet, so CSV and PDF, which read only the first, lose no period", () => {
    expect(workbook.sheets).toHaveLength(1);
  });

  it("carries every period that loaded, and none that did not, into the CSV and the PDF table", () => {
    const csv = misWorkbookCsv(workbook);
    expect(csv).toContain("2026 Q3,ARR by contract size");
    expect(csv).toContain("2024 FY,ARR by contract size");
    expect(csv).not.toContain("2025 FY");
    const pdf = misPdfTable(workbook, MIS_SCALES.THOUSANDS);
    const periods = new Set(pdf.body.map((row) => row[0]));
    expect(periods).toEqual(new Set(["2026 Q3", "2024 FY"]));
  });

  it("writes no sheet when no period loaded", () => {
    expect(dealSizeWorkbook({ periods: [{ label: "2026 Q3", table: undefined }], category: "Exit" }).sheets).toEqual([]);
  });

  const body = rowsAfterCaption(workbook.sheets[0].rows);
  const find = (label: string, nth = 0) => body.filter((row) => row.cells[1].value === label)[nth];

  it("opens with a caption and a blank row, then the employee buckets and Total", () => {
    expect(workbook.sheets[0].rows[1].cells.length).toBe(0);
    expect(body[0].cells.map((c) => c.value)).toEqual([
      "Period", "Customer size by no. employees", "Unknown", "11-50", "51-200", "201-500", "501-1000", "1001-5000", "5001-10000", "10001+", "Total",
    ]);
  });

  it("keeps dollars as numbers in a currency format and counts as counts", () => {
    expect(find("ARR: >$50k <$100K")?.cells[3]).toEqual({ value: 60_000, numFmt: MIS_NUMBER_FORMATS.CURRENCY });
    expect(find("ARR: >$50k <$100K", 1)?.cells[3]).toEqual({ value: 1, numFmt: MIS_NUMBER_FORMATS.COUNT });
  });

  it("writes shares as fractions and bolds each Total", () => {
    expect(find("%")?.cells[9]).toEqual({ value: 0.25, numFmt: MIS_NUMBER_FORMATS.PERCENTAGE });
    expect(find("Total")?.bold).toBe(true);
  });
});

describe("dealSizeExportHeading", () => {
  it("names the category, the periods and the filters", () => {
    const heading = dealSizeExportHeading({ periods: [{ label: "2026 Q3" }, { label: "2025 FY" }], category: "New", filters: ["Region: Global"] });
    expect(heading.title).toBe("Deal Size VS Customer Size");
    expect(heading.lines.join("\n")).toContain("2026 Q3, 2025 FY");
  });
});
