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
import { bucketPeriods } from "./topLineBucketPeriods";
import {
  ALL_CUSTOMER_SIZES,
  bucketsTableModel,
  netMovementModel,
  summarizeBucketPeriods,
  type BucketValueMode,
} from "./topLineBucketsTable";
import { bucketsExportHeading, bucketsWorkbook } from "./topLineBucketsWorkbook";
import { MEASURE_FIELD } from "./topLineDealSize";

// What ARR Customer Buckets writes out. Numbers stay numbers so Finance can sum
// them; the screen's thousands and rounding are presentation.

const periods = bucketPeriods("annual", { year: 2026, month: 10, day: 13 });
const books = Object.fromEntries(
  ["2021", "2022", "2023", "2024", "2025"].map((year, index) => [
    `${year}-12-31`,
    [{ id: "a", employeeCount: "11-50", arrGrandTotal: 300_000 - index * 50_000 }],
  ]),
);
const summaries = summarizeBucketPeriods({ periods, books, measureField: MEASURE_FIELD.ALL_BU });

const workbook = (valueMode: BucketValueMode = "absolute") =>
  bucketsWorkbook({
    table: bucketsTableModel({ periods, summaries, category: "Exit", customerSize: ALL_CUSTOMER_SIZES, valueMode, view: "annual" }),
    movement: netMovementModel(periods, summaries, ALL_CUSTOMER_SIZES),
    valueMode,
    category: "Exit",
  });

describe("bucketsWorkbook", () => {
  const body = rowsAfterCaption(workbook().sheets[0].rows);
  const find = (label: string, nth = 0) => body.filter((row) => row.cells[0].value === label)[nth];

  it("opens with a caption and a blank row, then the periods the screen shows", () => {
    const rows = workbook().sheets[0].rows;
    expect(rows[0].cells.filter((c) => c.value).length).toBe(1);
    expect(rows[1].cells.length).toBe(0);
    expect(body[0].cells.map((c) => c.value)).toEqual(["ARR Band", "2022", "2023", "2024", "2025"]);
  });

  it("keeps dollars as numbers in a currency format", () => {
    expect(find("ARR: >$100k <$300K")?.cells[1]).toEqual({ value: 250_000, numFmt: MIS_NUMBER_FORMATS.CURRENCY });
  });

  it("writes customer counts as counts, in their own section", () => {
    const counts = body.findIndex((row) => row.cells[0].value === "ARR Customer count");
    expect(counts).toBeGreaterThan(0);
    expect(body[counts + 1].cells[1].numFmt).toBe(MIS_NUMBER_FORMATS.COUNT);
  });

  it("writes YoY as a fraction in a percentage format, empty where there is none", () => {
    const yoy = find("YoY growth %");
    expect(yoy?.cells[1]).toEqual({ value: null, numFmt: MIS_NUMBER_FORMATS.PERCENTAGE });
    expect(yoy?.cells[2].value).toBeCloseTo(-0.2);
  });

  it("writes shares as fractions in percent mode but leaves ACV in dollars", () => {
    const rows = rowsAfterCaption(workbook("percent").sheets[0].rows);
    const band = rows.find((row) => row.cells[0].value === "ARR: >$100k <$300K")!;
    expect(band.cells[1]).toEqual({ value: 1, numFmt: MIS_NUMBER_FORMATS.PERCENTAGE });
    const acv = rows.find((row) => row.cells[0].value === "Avg ARR per customer (ACV)")!;
    expect(acv.cells[1].numFmt).toBe(MIS_NUMBER_FORMATS.CURRENCY);
  });

  it("bolds each Total and ends with the Net ARR Movement block", () => {
    expect(find("Total")?.bold).toBe(true);
    expect(body.at(-1)?.cells[0].value).toBe("Net");
    expect(body.at(-1)?.bold).toBe(true);
    expect(body.at(-3)?.cells[0].value).toBe("New + Expansion");
  });

  it("writes an unavailable cell as the dash the screen shows, and leaves a by-design blank empty", () => {
    const partial = summarizeBucketPeriods({ periods, books: { "2022-12-31": books["2022-12-31"] }, measureField: MEASURE_FIELD.ALL_BU });
    const spec = bucketsWorkbook({
        table: bucketsTableModel({ periods, summaries: partial, category: "Exit", customerSize: ALL_CUSTOMER_SIZES, valueMode: "absolute", view: "annual" }),
        movement: netMovementModel(periods, partial, ALL_CUSTOMER_SIZES),
        valueMode: "absolute",
        category: "Exit",
      });
    const rows = rowsAfterCaption(spec.sheets[0].rows);
    expect(misWorkbookCsv(spec)).toContain("Total,");
    expect(misWorkbookCsv(spec).split("\r\n").find((line) => line.startsWith("Total,"))).toContain("–");
    const total = rows.find((row) => row.cells[0].value === "Total")!;
    expect(total.cells[1].value).not.toBe("–");
    expect(total.cells[2].value).toBe("–");
    expect(rows.at(-1)?.cells[1].value).toBe("–");
    const yoy = rows.find((row) => row.cells[0].value === "YoY growth %")!;
    expect(yoy.cells[1].value).toBeNull();
  });

  it("turns into CSV without losing the figures", () => {
    expect(misWorkbookCsv(workbook())).toContain("ARR: >$100k <$300K");
  });
});

describe("bucketsExportHeading", () => {
  it("names the category, the periods and the filters", () => {
    const heading = bucketsExportHeading({
      periods,
      category: "Exit",
      valueMode: "absolute",
      filters: ["Region: Global", "Sale Type: Software"],
    });
    expect(heading.title).toBe("ARR Customer Buckets");
    expect(heading.lines.join("\n")).toContain("2022, 2023, 2024, 2025");
    expect(heading.lines.join("\n")).toContain("Region: Global · Sale Type: Software");
  });

  it("says what the figures are in each mode, rather than calling a share ARR", () => {
    const absolute = bucketsExportHeading({ periods, category: "New", valueMode: "absolute", filters: [] });
    const percent = bucketsExportHeading({ periods, category: "New", valueMode: "percent", filters: [] });
    expect(absolute.lines[0]).toBe("New: ARR in USD '000 and customer counts, by contract size");
    expect(percent.lines[0]).toContain("share of its period's total");
    expect(percent.lines[0]).not.toContain("ARR in USD '000");
  });

  it("puts the same description on the first line of the sheet", () => {
    const first = (mode: "absolute" | "percent") => workbook(mode).sheets[0].rows[0].cells[0].value;
    expect(first("absolute")).toBe("Exit: ARR in USD and customer counts, by contract size.");
    expect(first("percent")).toContain("share of its period's total");
  });
});
