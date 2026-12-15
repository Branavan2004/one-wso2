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
import {
  dealSizePeriods,
  dealSizeSnapshotDates,
  dealSizeTableModel,
} from "./topLineDealSizeTable";
import { MEASURE_FIELD, summarizeDealSize } from "./topLineDealSize";

// Deal Size VS Customer Size's periods, books and tables, ported from the MIS
// app's `dealSizeVsCustomerSizeApi.test.js`.

const q3 = { year: 2026, month: 10, day: 13 };
const q1 = { year: 2027, month: 1, day: 15 };

describe("dealSizePeriods", () => {
  it("is the last closed quarter, then the year before it, newest first", () => {
    expect(dealSizePeriods(q3).map((p) => p.label)).toEqual(["2026 Q3", "2025 FY"]);
  });

  it("is the year just closed, then the year before, in Q1", () => {
    expect(dealSizePeriods(q1).map((p) => p.label)).toEqual(["2026 FY", "2025 FY"]);
  });

  it("compares each period to the 31 December before its year", () => {
    const [quarter, year] = dealSizePeriods(q3);
    expect(quarter.comparedTo).toEqual({ year: 2025, month: 12, day: 31 });
    expect(year.comparedTo).toEqual({ year: 2024, month: 12, day: 31 });
  });
});

describe("dealSizeSnapshotDates", () => {
  const periods = dealSizePeriods(q3);

  it("needs only the periods' own days for Exit", () => {
    expect(dealSizeSnapshotDates(periods, "Exit").map((d) => d.key)).toEqual(["2025-12-31", "2026-09-30"]);
  });

  it("adds the comparison days, and the Moesif window the 2025 year spans, for the rest", () => {
    expect(dealSizeSnapshotDates(periods, "New").map((d) => d.key)).toEqual([
      "2024-12-31", "2025-04-01", "2025-06-30", "2025-12-31", "2026-09-30",
    ]);
  });
});

describe("dealSizeTableModel", () => {
  const account = (id: string, arr: number, employeeCount: string) => ({ id, arrGrandTotal: arr, employeeCount });
  const summary = summarizeDealSize(
    [account("a", 60_000, "11-50"), account("b", 20_000, "11-50"), account("c", 400_000, "10001+")],
    [],
    { category: "Exit", measureField: MEASURE_FIELD.ALL_BU },
  );
  const model = dealSizeTableModel(summary);
  const row = (section: number, label: string) => model.sections[section].rows.find((r) => r.label === label)!;

  it("has a column per employee bucket and a Total", () => {
    expect(model.columns).toEqual([
      "Unknown", "11-50", "51-200", "201-500", "501-1000", "1001-5000", "5001-10000", "10001+", "Total",
    ]);
  });

  it("shows each band across the buckets, with its own total last", () => {
    const band = row(0, "ARR: >$50k <$100K");
    expect(band.cells[1]).toEqual({ text: "$60", value: 60_000 });
    expect(band.cells[8]).toEqual({ text: "$60", value: 60_000 });
  });

  it("totals each bucket and the whole", () => {
    const total = row(0, "Total");
    expect(total.cells[1].value).toBe(80_000);
    expect(total.cells[7].value).toBe(400_000);
    expect(total.cells[8].value).toBe(480_000);
  });

  it("gives each bucket's share of the total, and 100% for the whole", () => {
    const share = row(0, "%");
    expect(share.cells[7].value).toBeCloseTo(400_000 / 480_000);
    expect(share.cells[8]).toEqual({ text: "100%", value: 1 });
  });

  it("reads 0% across the % row, the Total column included, when the total is 0", () => {
    const empty = dealSizeTableModel(summarizeDealSize([], [], { category: "Exit", measureField: MEASURE_FIELD.ALL_BU }));
    for (const section of empty.sections) {
      const share = section.rows.find((r) => r.kind === "percent");
      expect(share?.cells.map((cell) => cell.text)).toEqual(Array(share?.cells.length).fill("0%"));
    }
  });

  it("gives the average ARR per customer, blank where a bucket has none", () => {
    const acv = row(0, "Avg ARR per customer (ACV)");
    expect(acv.cells[1].value).toBe(40_000);
    expect(acv.cells[2]).toEqual({ text: "", value: null });
    expect(acv.cells[8].value).toBe(160_000);
  });

  it("repeats the grid as customer counts, with a share row but no ACV", () => {
    const counts = model.sections[1];
    expect(counts.rows.map((r) => r.label)).toEqual([
      "ARR: <$50K", "ARR: >$50k <$100K", "ARR: >$100k <$300K", "ARR: >$300k <$1M", "ARR: >$1M", "Total", "%",
    ]);
    expect(row(1, "Total").cells[8].value).toBe(3);
    expect(row(1, "%").cells[1].value).toBeCloseTo(2 / 3);
  });

  it("keeps a Reduction's ARR negative", () => {
    const reduction = summarizeDealSize([account("a", 100_000, "11-50")], [account("a", 400_000, "11-50")], {
      category: "Reduction",
      measureField: MEASURE_FIELD.ALL_BU,
    });
    expect(dealSizeTableModel(reduction).sections[0].rows.find((r) => r.label === "Total")!.cells[8].value).toBe(-300_000);
  });
});
