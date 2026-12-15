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
import { MIS_NUMBER_FORMATS } from "../export/misWorkbook";
import { MIS_SCALES } from "../util/misViewVocabulary";
import { industryPeriods, industryTableModel, summarizeByIndustry } from "./topLineIndustryTable";
import { industryExportHeading, industryScale, industryWorkbook } from "./topLineIndustryWorkbook";

// What ARR By Industry writes out. The numbers stay numbers, so Finance can sum
// them; the screen's thousands and rounding are presentation, not data.

const periods = industryPeriods({ year: 2026, month: 10, day: 13 });
const book = (arrs: number[]) =>
  summarizeByIndustry(arrs.map((arr, index) => ({ naicsIndustry: index === 0 ? "Utilities" : "Retail Trade", arrGrandTotal: arr })), ["Utilities", "Retail Trade"]);
const model = (view: "arr" | "accounts" = "arr") =>
  industryTableModel({
    periods,
    summaries: [book([100_000, 300_000]), book([200_000, 300_000]), book([200_000, 600_000]), book([100_000, 900_000])],
    taxonomy: ["Utilities", "Retail Trade"],
    view,
    sort: null,
  });

describe("industryWorkbook", () => {
  const sheet = industryWorkbook(model(), "arr").sheets[0];
  const body = rowsAfterCaption(sheet.rows);

  it("opens with a caption and a blank row, then the headers the screen shows", () => {
    expect(sheet.rows[0].cells.filter((c) => c.value).length).toBe(1);
    expect(sheet.rows[1].cells.every((c) => c.value == null || c.value === "")).toBe(true);
    expect(body[0].cells.map((c) => c.value)).toEqual([
      "Industry",
      "2023 FY", "2023 FY %",
      "2024 FY", "2024 FY %", "2024 FY YoY %",
      "2025 FY", "2025 FY %", "2025 FY YoY %",
      "2026 Q3", "2026 Q3 %",
    ]);
  });

  it("keeps dollars as numbers in a currency format, and percentages as fractions", () => {
    const retail = body.find((row) => row.cells[0].value === "Retail Trade")!;
    expect(retail.cells[1]).toEqual({ value: 300_000, numFmt: MIS_NUMBER_FORMATS.CURRENCY });
    expect(retail.cells[2]).toEqual({ value: 0.75, numFmt: MIS_NUMBER_FORMATS.PERCENTAGE });
    expect(retail.cells[5]).toEqual({ value: 0, numFmt: MIS_NUMBER_FORMATS.PERCENTAGE });
  });

  it("writes counts as counts in the accounts view", () => {
    const rows = rowsAfterCaption(industryWorkbook(model("accounts"), "accounts").sheets[0].rows);
    expect(rows[1].cells[1]).toEqual({ value: 1, numFmt: MIS_NUMBER_FORMATS.COUNT });
  });

  it("ends with a bold Total row", () => {
    const total = body.at(-1)!;
    expect(total.bold).toBe(true);
    expect(total.cells[0].value).toBe("Total");
    expect(total.cells[1].value).toBe(400_000);
  });

  it("writes a dash for a period with no figure, and leaves a YoY with nothing to compare blank", () => {
    const failed = industryTableModel({
      periods,
      summaries: [undefined, book([1, 1]), book([1, 1]), book([1, 1])],
      taxonomy: ["Utilities", "Retail Trade"],
      view: "arr",
      sort: null,
    });
    const first = rowsAfterCaption(industryWorkbook(failed, "arr").sheets[0].rows)[1];
    expect(first.cells[1].value).toBe("–");
    expect(first.cells[2].value).toBe("–");
    expect(first.cells[5].value).toBeNull();
  });

  it("is a CSV a spreadsheet can sum", () => {
    const csv = misWorkbookCsv(industryWorkbook(model(), "arr"));
    expect(csv.split("\r\n")[1]).toContain("Utilities,100000,");
  });
});

describe("industryExportHeading", () => {
  it("names the tab, the view, the periods and the filters", () => {
    const heading = industryExportHeading({ periods, view: "arr", saleType: "Channel", region: "EU" });
    expect(heading.title).toBe("ARR By Industry");
    expect(heading.lines).toEqual([
      "ARR (USD '000)",
      "Periods: 2023 FY, 2024 FY, 2025 FY, 2026 Q3",
      "Sale Type: Channel · Region: EU",
    ]);
  });

  it("prints thousands for ARR and leaves counts alone", () => {
    expect(industryScale("arr")).toBe(MIS_SCALES.THOUSANDS);
    expect(industryScale("accounts")).toBe(MIS_SCALES.UNITS);
  });

  it("captions units for ARR only, since a count of accounts is not money", () => {
    expect(industryExportHeading({ periods, view: "arr", saleType: "All", region: "Global" }).unitCaption).toBe(true);
    expect(industryExportHeading({ periods, view: "accounts", saleType: "All", region: "Global" }).unitCaption).toBe(false);
  });
});
