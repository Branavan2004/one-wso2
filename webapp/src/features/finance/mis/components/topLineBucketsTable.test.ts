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
import { bucketPeriods } from "./topLineBucketPeriods";
import {
  ALL_CUSTOMER_SIZES,
  bucketsTableModel,
  netMovementModel,
  summarizeArrBuckets,
  unavailableByPeriod,
  unavailableNotice,
  subRegionsByRegion,
  summarizeBucketPeriods,
  type PeriodSummaries,
} from "./topLineBucketsTable";
import { MEASURE_FIELD, type DealSizeAccount } from "./topLineDealSize";

const today = { year: 2026, month: 10, day: 13 };
const periods = bucketPeriods("annual", today); // 2022 – 2025

const shrinking = (arr: number): DealSizeAccount[] => [{ id: "a1", employeeCount: "11-50", arrGrandTotal: arr }];
const booksOf = (byDate: Record<string, number>) =>
  Object.fromEntries(Object.entries(byDate).map(([date, arr]) => [date, shrinking(arr)]));

const summariesFor = (byDate: Record<string, number>): PeriodSummaries[] =>
  summarizeBucketPeriods({ periods, books: booksOf(byDate), measureField: MEASURE_FIELD.ALL_BU });

const shrinkingBooks = {
  "2021-12-31": 300_000,
  "2022-12-31": 300_000,
  "2023-12-31": 300_000,
  "2024-12-31": 200_000,
  "2025-12-31": 150_000,
};

const model = (summaries: PeriodSummaries[], over: Partial<Parameters<typeof bucketsTableModel>[0]> = {}) =>
  bucketsTableModel({
    periods,
    summaries,
    category: "Exit",
    customerSize: ALL_CUSTOMER_SIZES,
    valueMode: "absolute",
    view: "annual",
    ...over,
  });

const row = (m: ReturnType<typeof model>, section: number, label: string) =>
  m.sections[section].rows.find((r) => r.label === label)!;

describe("summarizeBucketPeriods when a Moesif window book is missing", () => {
  const withMoesif = (windowEnd: boolean) => ({
    ...booksOf({ "2021-12-31": 300_000, "2022-12-31": 300_000, "2023-12-31": 300_000, "2024-12-31": 200_000, "2025-12-31": 250_000 }),
    "2025-04-01": [{ id: "a1", employeeCount: "11-50", arrGrandTotal: 0, moesifBuTotal: 0 }],
    ...(windowEnd ? { "2025-06-30": [{ id: "a1", employeeCount: "11-50", arrGrandTotal: 230_000, moesifBuTotal: 30_000 }] } : {}),
  });
  const summaries = (windowEnd: boolean) =>
    summarizeBucketPeriods({ periods, books: withMoesif(windowEnd), measureField: MEASURE_FIELD.ALL_BU });
  const fy2025 = periods.findIndex((period) => period.asOf.year === 2025);

  it("leaves New, Acquired and Expansion unavailable for a period that spans the window", () => {
    const [fy] = summaries(false).slice(fy2025);
    expect(fy.New).toBeUndefined();
    expect(fy.Acquired).toBeUndefined();
    expect(fy.Expansion).toBeUndefined();
  });

  it("keeps Exit, Reduction, Lost and the periods clear of the window", () => {
    const all = summaries(false);
    expect(all[fy2025].Exit).toBeDefined();
    expect(all[fy2025].Reduction).toBeDefined();
    expect(all[fy2025].Lost).toBeDefined();
    expect(all[fy2025 - 1].New).toBeDefined();
  });

  it("shows the figures once the window book arrives", () => {
    expect(summaries(true)[fy2025].Expansion).toBeDefined();
  });

  it("does not need the window books for the Software measure", () => {
    const software = summarizeBucketPeriods({
      periods,
      books: withMoesif(false),
      measureField: MEASURE_FIELD.ALL_SOFTWARE,
    });
    expect(software[fy2025].Expansion).toBeDefined();
  });
});

describe("summarizeBucketPeriods", () => {
  it("leaves a category out when the book it compares to did not load", () => {
    const [first] = summarizeBucketPeriods({
      periods,
      books: { "2022-12-31": shrinking(1) },
      measureField: MEASURE_FIELD.ALL_BU,
    });
    expect(first.Exit).toBeDefined();
    expect(first.New).toBeUndefined();
  });

  it("leaves every category out when the period's own book did not load", () => {
    const [first] = summarizeBucketPeriods({ periods, books: {}, measureField: MEASURE_FIELD.ALL_BU });
    expect(first).toEqual({});
  });
});

describe("bucketsTableModel", () => {
  it("shows ARR in thousands with a total, and the customers behind it", () => {
    const m = model(summariesFor(shrinkingBooks));
    expect(row(m, 0, "Total").cells[0]).toEqual({ text: "$300", value: 300_000 });
    expect(row(m, 0, "ARR: >$300k <$1M").cells[0].value).toBe(300_000);
    expect(row(m, 1, "Total").cells[0]).toEqual({ text: "1", value: 1 });
  });

  it("reads a Reduction's YoY and ACV off its size", () => {
    const m = model(summariesFor(shrinkingBooks), { category: "Reduction" });
    // 2024's Reduction is 100K, 2025's is 50K.
    expect(row(m, 0, "YoY growth %").cells[3]).toEqual({ text: "-50%", value: -0.5 });
    expect(row(m, 1, "YoY growth %").cells[3]).toEqual({ text: "0%", value: 0 });
    expect(row(m, 0, "Avg ARR per customer (ACV)").cells[2].value).toBe(100_000);
    expect(row(m, 0, "Avg ARR per customer (ACV)").cells[3].value).toBe(50_000);
  });

  it("leaves YoY blank for the first column, which has nothing a year before", () => {
    expect(row(model(summariesFor(shrinkingBooks)), 0, "YoY growth %").cells[0]).toEqual({ text: "", value: null });
  });

  it("looks four columns back for YoY in the quarterly view", () => {
    const quarters = bucketPeriods("quarterly", today);
    const books = Object.fromEntries(
      quarters.flatMap((p, i) => [
        [`${p.asOf.year}-${String(p.asOf.month).padStart(2, "0")}-${p.asOf.day}`, shrinking(100_000 + i * 10_000)],
      ]),
    );
    const summaries = summarizeBucketPeriods({ periods: quarters, books, measureField: MEASURE_FIELD.ALL_BU });
    const m = bucketsTableModel({
      periods: quarters,
      summaries,
      category: "Exit",
      customerSize: ALL_CUSTOMER_SIZES,
      valueMode: "absolute",
      view: "quarterly",
    });
    const yoy = row(m, 0, "YoY growth %").cells;
    expect(yoy.slice(0, 4).every((c) => c.text === "")).toBe(true);
    expect(yoy[4].text).toBe("40%");
  });

  it("shows each band as its share of the total in percent mode, and the total as 100%", () => {
    const m = model(summariesFor(shrinkingBooks), { valueMode: "percent" });
    expect(row(m, 0, "ARR: >$300k <$1M").cells[0]).toEqual({ text: "100%", value: 1 });
    expect(row(m, 0, "ARR: <$50K").cells[0]).toEqual({ text: "0%", value: 0 });
    expect(row(m, 0, "Total").cells[0]).toEqual({ text: "100%", value: 1 });
  });

  it("keeps ACV in dollars in percent mode", () => {
    const m = model(summariesFor(shrinkingBooks), { valueMode: "percent" });
    expect(row(m, 0, "Avg ARR per customer (ACV)").cells[0].value).toBe(300_000);
  });

  it("narrows to one employee bucket under the Customer Size filter", () => {
    const summaries = summariesFor(shrinkingBooks);
    expect(row(model(summaries, { customerSize: "11-50" }), 0, "Total").cells[0].value).toBe(300_000);
    expect(row(model(summaries, { customerSize: "51-200" }), 0, "Total").cells[0].value).toBe(0);
  });

  it("shows a dash, never zeros, for a period whose book is missing", () => {
    const books = { "2022-12-31": 1_000 };
    expect(row(model(summariesFor(books)), 0, "Total").cells[3]).toEqual({ text: "–", value: null });
    // New also needs the book before, which is missing for the first column.
    expect(row(model(summariesFor(books), { category: "New" }), 0, "Total").cells[0]).toEqual({ text: "–", value: null });
  });

  it("leaves ACV blank when no customers are behind a period", () => {
    const m = model(summariesFor({ "2021-12-31": 0, "2022-12-31": 0 }));
    expect(row(m, 0, "Avg ARR per customer (ACV)").cells[0]).toEqual({ text: "", value: null });
  });
});

describe("summarizeArrBuckets", () => {
  const figure = (arr: number) =>
    ({ total: { arr, customers: 1 }, bucketTotals: { "11-50": { arr: arr / 2, customers: 1 } } }) as never;

  it("sums New + Expansion and abs(Reduction) + Lost, then nets the two", () => {
    expect(
      summarizeArrBuckets({ New: figure(10_000), Expansion: figure(5_000), Reduction: figure(-4_000), Lost: figure(3_000) }, ALL_CUSTOMER_SIZES),
    ).toEqual({ newPlusExpansion: 15_000, reductionPlusLost: 7_000, net: 8_000 });
  });

  it("reads one customer size's figures when the Customer Size filter narrows", () => {
    const summaries = { New: figure(10_000), Expansion: figure(5_000), Reduction: figure(-4_000), Lost: figure(3_000) };
    expect(summarizeArrBuckets(summaries, "11-50")).toEqual({ newPlusExpansion: 7_500, reductionPlusLost: 3_500, net: 4_000 });
  });

  it("counts a missing category as zero", () => {
    expect(summarizeArrBuckets({}, ALL_CUSTOMER_SIZES)).toEqual({ newPlusExpansion: 0, reductionPlusLost: 0, net: 0 });
  });
});

describe("netMovementModel", () => {
  it("blanks a period when any category is missing", () => {
    const m = netMovementModel(periods, summariesFor({ "2022-12-31": 1_000 }), ALL_CUSTOMER_SIZES);
    expect(m.rows.map((r) => r.label)).toEqual(["New + Expansion", "Reduction + Lost", "Net"]);
    expect(m.rows[2].cells[0]).toEqual({ text: "–", value: null });
  });

  it("nets Reduction and Lost against New and Expansion in dollars", () => {
    const m = netMovementModel(periods, summariesFor(shrinkingBooks), ALL_CUSTOMER_SIZES);
    // 2024: 300K → 200K is a 100K Reduction.
    expect(m.rows[1].cells[2].value).toBe(100_000);
    expect(m.rows[2].cells[2].value).toBe(-100_000);
  });

  it("follows the Customer Size filter: the books hold only 11-50 accounts, so another size nets to zero", () => {
    const summaries = summariesFor(shrinkingBooks);
    expect(netMovementModel(periods, summaries, "11-50").rows[2].cells[2].value).toBe(-100_000);
    expect(netMovementModel(periods, summaries, "51-200").rows[2].cells[2].value).toBe(0);
  });
});

describe("unavailableByPeriod and unavailableNotice", () => {
  const measureField = "arrGrandTotal" as const;
  const failing = (...books: string[]) => unavailableByPeriod({ periods, failedBooks: new Set(books), measureField });

  it("names the columns a failed Moesif window book leaves without the acquisition split", () => {
    const columns = failing("2025-06-30");
    expect(columns).toEqual([{ label: "2025", categories: ["New", "Acquired", "Expansion"] }]);
    expect(unavailableNotice(columns)).toBe("Data unavailable. 2025: New, Acquired and Expansion unavailable.");
  });

  it("takes every category from a failed period-end book, in the column it ends and the next column's comparison", () => {
    const columns = failing("2023-12-31");
    expect(columns.map((column) => column.label)).toEqual(["2023", "2024"]);
    expect(columns[0].categories).toHaveLength(6);
    expect(columns[1].categories).toEqual(["New", "Acquired", "Expansion", "Reduction", "Lost"]);
    expect(unavailableNotice(columns.slice(0, 1))).toBe("Data unavailable. 2023: every category unavailable.");
  });

  it("names nothing for a failed book no column reads", () => {
    expect(failing("2019-12-31")).toEqual([]);
  });
});

describe("subRegionsByRegion", () => {
  it("collects the sub regions under each region across every book, sorted", () => {
    const seen = subRegionsByRegion([
      [{ salesRegions: "EMEA", subRegion: "UK" }, { salesRegions: "AMER", subRegion: "East" }],
      [{ salesRegions: "EMEA", subRegion: "DACH" }, { salesRegions: "EMEA", subRegion: "UK" }],
    ]);
    expect(seen.get("EMEA")).toEqual(["DACH", "UK"]);
    expect(seen.get("AMER")).toEqual(["East"]);
  });

  it("skips blanks and N/A", () => {
    const seen = subRegionsByRegion([[{ salesRegions: "EMEA", subRegion: "N/A" }, { salesRegions: "", subRegion: "UK" }, { salesRegions: "EMEA" }]]);
    expect(seen.size).toBe(0);
  });
});
