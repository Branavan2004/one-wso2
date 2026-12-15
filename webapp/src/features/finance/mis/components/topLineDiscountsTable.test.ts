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
import { rowsAfterCaption } from "../export/misCsv";
import { misPdfTable } from "../export/misPdf";
import { MIS_NUMBER_FORMATS } from "../export/misWorkbook";
import { MIS_SCALES } from "../util/misViewVocabulary";
import { discountPeriods, sectionsInResponse, summarizeDiscountResponse, type DiscountYearRow } from "./topLineDiscounts";
import { discountsTableModel, yoyPairsOf } from "./topLineDiscountsTable";
import { discountsExportHeading, discountsWorkbook } from "./topLineDiscountsWorkbook";

// The Discounts Provided table and the file it writes, from the MIS app's
// `DiscountsProvided` and its tests.

const periods = discountPeriods({ year: 2026, month: 10, day: 13 });
const segment = (totalBookings: number, discount: number) => ({
  totalBookings,
  discount,
  bookingsAfterDiscount: totalBookings - discount,
});
const rows: DiscountYearRow[] = [
  { year: 2023, software: segment(1_000_000, 100_000), cloud: segment(200_000, 20_000), pso: segment(100_000, 10_000) },
  { year: 2024, software: segment(2_000_000, 400_000), cloud: segment(400_000, 40_000), pso: segment(100_000, 20_000) },
  { year: 2025, software: segment(3_000_000, 300_000), cloud: segment(600_000, 60_000), pso: segment(150_000, 15_000) },
  { year: 2026, software: segment(1_000_000, 50_000), cloud: segment(100_000, 5_000), pso: segment(50_000, 5_000) },
];
const model = (expanded: Record<string, boolean> = {}, data: DiscountYearRow[] = rows) =>
  discountsTableModel({
    periods,
    summary: summarizeDiscountResponse(periods, data),
    sections: sectionsInResponse(data),
    expandedGroups: expanded,
  });

describe("yoyPairsOf", () => {
  it("pairs each closed year with the one before, and never the year in progress", () => {
    expect(yoyPairsOf(periods).map(({ prev, curr }) => [prev.label, curr.label])).toEqual([
      ["2023 FY", "2024 FY"],
      ["2024 FY", "2025 FY"],
    ]);
  });
});

describe("discountsTableModel", () => {
  it("heads a column per period then a YoY column per pair, labelled like 23' vs 24'", () => {
    expect(model().columns.map((c) => c.label)).toEqual(["2023 FY", "2024 FY", "2025 FY", "2026 YTD", "23' vs 24'", "24' vs 25'"]);
  });

  it("shows Software + Cloud as one folded section with their sum, then PSO", () => {
    const { blocks } = model();
    expect(blocks.map((b) => b.label)).toEqual(["Software + Cloud", "PSO"]);
    expect(blocks[0].rows[0].cells[0]).toEqual({ text: "$1,200", value: 1_200_000, tone: null });
  });

  it("unfolds to the separate Software and Cloud blocks, nested, and folds back", () => {
    const open = model({ "group-software-cloud": true }).blocks;
    expect(open.map((b) => [b.label, b.nested])).toEqual([
      ["Software + Cloud", false],
      ["Software", true],
      ["Cloud", true],
      ["PSO", false],
    ]);
    expect(model({}).blocks).toHaveLength(2);
  });

  it("never unfolds a group that cannot fold, even if its id is marked", () => {
    const pso: DiscountYearRow[] = rows.map(({ year, pso: p }) => ({ year, pso: p }));
    expect(model({ "group-pso": true }, pso).blocks.map((b) => b.label)).toEqual(["PSO"]);
  });

  it("gives a block Total bookings, Discount, Bookings aft dis and Discount %", () => {
    expect(model().blocks[0].rows.map((r) => r.label)).toEqual(["Total bookings", "Discount", "Bookings aft dis", "Discount %"]);
  });

  it("works Discount % out of the discount over the bookings, as a fraction, and a dash when there is no base", () => {
    const percent = model().blocks[0].rows[3];
    expect(percent.cells[0].value).toBeCloseTo(120_000 / 1_200_000);
    expect(percent.cells[0].text).toBe("10.0%");
    const none = model({}, [{ year: 2023, software: segment(0, 0) }]).blocks[0].rows[3];
    expect(none.cells[0].text).toBe("–");
    expect(none.cells[0].value).toBe("–");
  });

  it("shows a dash, not a percentage, for a discount over no bookings or a negative total", () => {
    const percentAt = (total: number, discount: number) =>
      model({}, [{ year: 2023, software: segment(total, discount) }]).blocks[0].rows[3].cells[0];
    expect(percentAt(0, 5_000)).toEqual({ text: "–", value: "–", tone: null });
    expect(percentAt(-1_000, 500)).toEqual({ text: "–", value: "–", tone: null });
    expect(percentAt(1_000, 500).text).toBe("50.0%");
  });

  it("leaves a YoY cell under a Discount % row empty", () => {
    expect(model().blocks[0].rows[3].cells.slice(4)).toEqual([
      { text: "", value: null, tone: null },
      { text: "", value: null, tone: null },
    ]);
  });

  it("reads more bookings as good news and more discount as bad", () => {
    const [bookings, discount] = model().blocks[0].rows;
    // 2023 → 2024: bookings 1.2M → 2.4M (+100%), discount 120K → 440K (+267%).
    expect(bookings.cells[4]).toMatchObject({ text: "100%", tone: "up" });
    expect(discount.cells[4]).toMatchObject({ text: "267%", tone: "down" });
    // 2024 → 2025: discount 440K → 360K, which is an improvement.
    expect(discount.cells[5]).toMatchObject({ text: "-18%", tone: "up" });
  });

  it("leaves YoY blank, and neutral, when the earlier year had nothing to grow from", () => {
    const empty = model({}, [{ year: 2024, software: segment(100, 10) }]).blocks[0].rows[0];
    expect(empty.cells[4]).toEqual({ text: "", value: null, tone: null });
  });

  it("shows only Software + Cloud for Recurring, and only PSO for Non-Recurring", () => {
    expect(model({}, rows.map(({ year, software, cloud }) => ({ year, software, cloud }))).blocks.map((b) => b.label)).toEqual(["Software + Cloud"]);
    expect(model({}, rows.map(({ year, pso }) => ({ year, pso }))).blocks.map((b) => b.label)).toEqual(["PSO"]);
  });

  it("has no blocks when no section came back", () => {
    expect(model({}, []).blocks).toEqual([]);
  });
});

describe("discountsWorkbook", () => {
  const sheet = discountsWorkbook({ ...model({ "group-software-cloud": true, "group-pso": true }), filters: ["Opp Type: All"] }).sheets[0];
  const body = rowsAfterCaption(sheet.rows);
  const find = (label: string, nth = 0) => body.filter((row) => row.cells[0].value === label)[nth];

  it("heads the same columns the screen shows", () => {
    expect(body[0].cells.map((c) => c.value)).toEqual(["Segment", "2023 FY", "2024 FY", "2025 FY", "2026 YTD", "23' vs 24'", "24' vs 25'"]);
  });

  it("writes every section out in full when given the model with every group unfolded", () => {
    expect(body.filter((r) => r.bold && r.cells.length === 1).map((r) => r.cells[0].value)).toEqual([
      "Software + Cloud", "Software", "Cloud", "PSO",
    ]);
  });

  it("keeps dollars as numbers in a currency format, and percentages as fractions", () => {
    expect(find("Total bookings")?.cells[1]).toEqual({ value: 1_200_000, numFmt: MIS_NUMBER_FORMATS.CURRENCY });
    expect(find("Discount %")?.cells[1]).toEqual({ value: 0.1, numFmt: MIS_NUMBER_FORMATS.PERCENTAGE_ONE_DECIMAL });
    expect(find("Total bookings")?.cells[5].numFmt).toBe(MIS_NUMBER_FORMATS.PERCENTAGE_WHOLE);
  });

  it("writes the same dash the screen shows where a Discount % has no base", () => {
    const noBase = discountsWorkbook({ ...model({ "group-pso": true }, [{ year: 2023, software: segment(0, 0) }]), filters: [] });
    const percent = rowsAfterCaption(noBase.sheets[0].rows).find((row) => row.cells[0].value === "Discount %");
    expect(percent?.cells[1].value).toBe("–");
  });

  it("shows the PDF the screen's rounding: a Discount % to one decimal and a YoY to a whole number", () => {
    const pdf = misPdfTable({ sheets: [sheet] }, MIS_SCALES.THOUSANDS);
    const row = (label: string) => pdf.body.find((cells) => cells[0] === label);
    expect(row("Discount %")?.[1]).toBe("10.0%");
    expect(row("Discount")?.[5]).toBe("267%");
  });
});

describe("discountsExportHeading", () => {
  it("names the periods and the filters", () => {
    const heading = discountsExportHeading({ periods, filters: ["Opp Type: All", "Region: NA"] });
    expect(heading.title).toBe("Discounts Provided");
    expect(heading.lines.join("\n")).toContain("2023 FY, 2024 FY, 2025 FY, 2026 YTD");
    expect(heading.lines.join("\n")).toContain("Opp Type: All · Region: NA");
  });

  it("leaves the units to the PDF's own caption and sets no scale of its own", () => {
    const heading = discountsExportHeading({ periods, filters: [] });
    expect(heading.lines[0]).toBe("Bookings and discount by segment");
    expect(heading).not.toHaveProperty("scale");
  });
});
