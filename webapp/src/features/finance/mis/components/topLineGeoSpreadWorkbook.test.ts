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
import { MIS_SCALES } from "../util/misViewVocabulary";
import { MIS_NUMBER_FORMATS } from "../export/misWorkbook";
import { summarizeGeoSpread } from "./topLineGeoSpread";
import { geoSpreadExportHeading, geoSpreadWorkbook } from "./topLineGeoSpreadWorkbook";

const summary = summarizeGeoSpread([
  { billingCountry: "Japan", partnerType: "Direct", arrGrandTotal: 250 },
  { billingCountry: "Brazil", partnerType: "Channel", arrGrandTotal: 250 },
  { billingCountry: "Germany", partnerType: "Direct", arrGrandTotal: 300 },
  { billingCountry: "Germany", partnerType: "Channel", arrGrandTotal: 200 },
  { billingCountry: "N/A", partnerType: "Direct", arrGrandTotal: 40 },
]);
const workbook = geoSpreadWorkbook({
  periods: [{ label: "2026 Q3", summary }, { label: "2025 FY", summary: undefined }],
  region: "All Regions",
  scope: "Global",
});

describe("geoSpreadWorkbook", () => {
  it("writes one sheet, so CSV and PDF, which read only the first, lose no period", () => {
    expect(workbook.sheets.map((sheet) => sheet.name)).toEqual(["Customer Geo Spread"]);
  });

  const body = rowsAfterCaption(workbook.sheets[0].rows);
  const countryHeader = body.findIndex((row) => row.cells[1]?.value === "Country");
  const totals = body.slice(0, countryHeader - 1);
  const countryRows = body.slice(countryHeader + 1);

  it("heads the columns and gives a row per sales model, in the sheet's order", () => {
    expect(body[0].cells.map((c) => c.value)).toEqual(["Period", "Sales model", "Countries", "ARR", "% of Global ARR"]);
    expect(body.slice(1, 4).map((row) => row.cells[1].value)).toEqual([
      "100% Direct sales", "Direct Sales + Partner sales", "100% Partner sales",
    ]);
  });

  it("names the period on every row, and writes none for one that did not load", () => {
    expect(new Set([...totals.slice(1), ...countryRows].map((row) => row.cells[0].value))).toEqual(new Set(["2026 Q3"]));
  });

  it("keeps dollars and counts as numbers and shares as fractions", () => {
    expect(body[3].cells.slice(2)).toEqual([
      { value: 1, numFmt: MIS_NUMBER_FORMATS.COUNT },
      { value: 250, numFmt: MIS_NUMBER_FORMATS.CURRENCY },
      { value: 0.25, numFmt: MIS_NUMBER_FORMATS.PERCENTAGE },
    ]);
  });

  it("follows a bold Global row with the ARR that has no billing country, which the total leaves out", () => {
    expect(totals[4].bold).toBe(true);
    expect(totals[4].cells.map((c) => c.value)).toEqual(["2026 Q3", "Global", 3, 1000, 1]);
    expect(totals[5].cells.map((c) => c.value)).toEqual(["2026 Q3", "No billing country (not in the total)", null, 40, null]);
  });

  it("writes no row for missing country ARR when there is none", () => {
    const clean = summarizeGeoSpread([{ billingCountry: "Japan", partnerType: "Direct", arrGrandTotal: 10 }]);
    const rows = rowsAfterCaption(geoSpreadWorkbook({ periods: [{ label: "2026 Q3", summary: clean }], region: "All Regions", scope: "Global" }).sheets[0].rows);
    expect(rows.some((row) => String(row.cells[1]?.value).startsWith("No billing country"))).toBe(false);
  });

  it("lists each country under the totals with its sales model, ARR and share, largest first", () => {
    expect(body[countryHeader].bold).toBe(true);
    expect(body[countryHeader].cells.map((c) => c.value)).toEqual(["Period", "Country", "Sales model", "ARR", "% of Global ARR"]);
    expect(countryRows.map((row) => row.cells.map((c) => c.value))).toEqual([
      ["2026 Q3", "Germany", "Direct Sales + Partner sales", 500, 0.5],
      ["2026 Q3", "Japan", "100% Direct sales", 250, 0.25],
      ["2026 Q3", "Brazil", "100% Partner sales", 250, 0.25],
    ]);
    expect(countryRows[0].cells[3]).toEqual({ value: 500, numFmt: MIS_NUMBER_FORMATS.CURRENCY });
  });

  it("writes periods in the order given, so the file reads as the screen does", () => {
    const both = geoSpreadWorkbook({
      periods: [{ label: "2025 FY", summary }, { label: "2026 Q3", summary }],
      region: "All Regions",
      scope: "Global",
    });
    const rows = rowsAfterCaption(both.sheets[0].rows);
    const periodsDown = rows.filter((row) => row.bold && row.cells[1].value === "Global").map((row) => row.cells[0].value);
    expect(periodsDown).toEqual(["2025 FY", "2026 Q3"]);
  });

  it("carries every period that loaded into the CSV and the PDF table, not only the first", () => {
    const both = geoSpreadWorkbook({
      periods: [{ label: "2026 Q3", summary }, { label: "2025 FY", summary }],
      region: "All Regions",
      scope: "Global",
    });
    const csv = misWorkbookCsv(both);
    expect(csv).toContain("2026 Q3,Global");
    expect(csv).toContain("2025 FY,Global");
    const table = misPdfTable(both, MIS_SCALES.UNITS);
    expect(table.body.map((row) => row[0])).toContain("2025 FY");
  });

  it("writes no sheet when no period loaded", () => {
    expect(geoSpreadWorkbook({ periods: [{ label: "2026 Q3", summary: undefined }], region: "All Regions", scope: "Global" }).sheets).toEqual([]);
  });
});

describe("geoSpreadExportHeading", () => {
  it("names the periods and the region", () => {
    const heading = geoSpreadExportHeading({ periods: [{ label: "2026 Q3" }, { label: "2025 FY" }], region: "EMEA" });
    expect(heading.lines.join("\n")).toContain("2026 Q3, 2025 FY");
    expect(heading.lines.join("\n")).toContain("Sales Region: EMEA");
  });

  it("names the region, not Global, on the total row and share column of a region cut", () => {
    const apac = rowsAfterCaption(
      geoSpreadWorkbook({ periods: [{ label: "2026 Q3", summary }], region: "APAC", scope: "APAC" }).sheets[0].rows,
    );
    expect(apac[0].cells.at(-1)?.value).toBe("% of APAC ARR");
    expect(apac.find((row) => row.bold && row.cells[0].value === "2026 Q3")?.cells[1].value).toBe("APAC");
  });
});
