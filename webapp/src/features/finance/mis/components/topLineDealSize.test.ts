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
  ARR_BANDS,
  MEASURE_FIELD,
  bandForArr,
  bucketForEmployeeCount,
  moesifBooksNeeded,
  summarizeDealSize,
  type DealSizeAccount,
} from "./topLineDealSize";

// The ARR band by employee bucket grid and the five ARR Category rules.

const account = (id: string, arr: number, employeeCount = "51-200", extra: Partial<DealSizeAccount> = {}): DealSizeAccount => ({
  id,
  employeeCount,
  arrGrandTotal: arr,
  ...extra,
});

const options = (category: string) => ({ category, measureField: MEASURE_FIELD.ALL_BU });

describe("bucketForEmployeeCount", () => {
  it("matches the seven real bands as they are written", () => {
    expect(bucketForEmployeeCount("11-50")).toBe("11-50");
    expect(bucketForEmployeeCount("10001+")).toBe("10001+");
  });

  it("folds blanks, N/A and anything unrecognised into unknown", () => {
    for (const raw of [null, undefined, "", "  ", "N/A", "lots"]) {
      expect(bucketForEmployeeCount(raw)).toBe("unknown");
    }
  });

  it("folds the one stray 5K-10K value into 5001-10000", () => {
    expect(bucketForEmployeeCount("5K-10K")).toBe("5001-10000");
  });
});

describe("bandForArr", () => {
  it("puts each boundary in the band that starts there", () => {
    expect(bandForArr(49_999)).toBe("lt50k");
    expect(bandForArr(50_000)).toBe("50to100k");
    expect(bandForArr(300_000)).toBe("300kto1m");
    expect(bandForArr(1_000_000)).toBe("gt1m");
  });

  it("bands a Reduction by its size, not by its sign", () => {
    expect(bandForArr(-250_000)).toBe("100to300k");
  });

  it("has five bands", () => {
    expect(ARR_BANDS).toHaveLength(5);
  });
});

describe("summarizeDealSize", () => {
  it("Exit counts every account with ARR in the period's own book", () => {
    const { total, bandTotals, bucketTotals } = summarizeDealSize(
      [account("a", 60_000, "11-50"), account("b", 20_000, "11-50"), account("c", 0)],
      [],
      options("Exit"),
    );
    expect(total).toEqual({ arr: 80_000, customers: 2 });
    expect(bandTotals["50to100k"]).toEqual({ arr: 60_000, customers: 1 });
    expect(bucketTotals["11-50"]).toEqual({ arr: 80_000, customers: 2 });
  });

  it("New is an account with no ARR before and ARR now", () => {
    const { total } = summarizeDealSize([account("a", 40_000), account("b", 10_000)], [account("b", 10_000)], options("New"));
    expect(total).toEqual({ arr: 40_000, customers: 1 });
  });

  it("Expansion is the growth of an account that had ARR before", () => {
    const { total } = summarizeDealSize([account("a", 150_000)], [account("a", 100_000)], options("Expansion"));
    expect(total).toEqual({ arr: 50_000, customers: 1 });
  });

  it("Reduction is negative, still above zero, and banded by its size", () => {
    const { total, bandTotals } = summarizeDealSize([account("a", 100_000)], [account("a", 400_000)], options("Reduction"));
    expect(total).toEqual({ arr: -300_000, customers: 1 });
    expect(bandTotals["100to300k"].customers).toBe(0);
    expect(bandTotals["300kto1m"]).toEqual({ arr: -300_000, customers: 1 });
  });

  it("Lost takes the prior ARR and the employee bucket from the prior book", () => {
    const { total, bucketTotals } = summarizeDealSize([], [account("a", 70_000, "201-500")], options("Lost"));
    expect(total).toEqual({ arr: 70_000, customers: 1 });
    expect(bucketTotals["201-500"].customers).toBe(1);
  });

  it("skips an account whose chosen measure is zero in both books", () => {
    const software = { category: "Exit", measureField: MEASURE_FIELD.ALL_SOFTWARE };
    const cloudOnly = account("a", 90_000, "51-200", { arrSoftwareTotal: 0, arrCloudTotal: 90_000 });
    expect(summarizeDealSize([cloudOnly], [], software).total).toEqual({ arr: 0, customers: 0 });
  });

  it("splits Moesif's May 2025 book out of New as Acquired", () => {
    const moesifByDate = {
      "2025-04-01": [account("m", 0, "51-200", { moesifBuTotal: 0 })],
      "2025-06-30": [account("m", 30_000, "51-200", { moesifBuTotal: 30_000 })],
    };
    const windowed = { columnStart: "2024-12-31", columnEnd: "2025-12-31", moesifByDate };
    const current = [account("m", 50_000, "51-200", { moesifBuTotal: 30_000 })];

    const acquired = summarizeDealSize(current, [], { ...options("Acquired"), ...windowed });
    const added = summarizeDealSize(current, [], { ...options("New"), ...windowed });

    expect(acquired.total).toEqual({ arr: 30_000, customers: 1 });
    expect(added.total).toEqual({ arr: 20_000, customers: 1 });
  });
});

// How much of a gain is Moesif's May 2025 book rather than organic growth. The
// window books are the account's Moesif ARR on 2025-04-01 (zero) and 2025-06-30.
describe("acquired ARR", () => {
  const moesif = (atStart: number, atEnd: number) => ({
    "2025-04-01": [account("m", atStart, "51-200", { moesifBuTotal: atStart })],
    "2025-06-30": [account("m", atEnd, "51-200", { moesifBuTotal: atEnd })],
  });
  const FY2025 = { columnStart: "2024-12-31", columnEnd: "2025-12-31" };
  const figure = (
    category: string,
    prior: DealSizeAccount[],
    current: DealSizeAccount[],
    extra: Partial<Parameters<typeof summarizeDealSize>[2]>,
  ) => summarizeDealSize(current, prior, { ...options(category), ...FY2025, ...extra }).total;

  it("takes the Moesif share out of an existing customer's Expansion", () => {
    const prior = [account("m", 40_000)];
    const current = [account("m", 100_000, "51-200", { moesifBuTotal: 30_000 })];
    const windowed = { moesifByDate: moesif(0, 30_000) };
    expect(figure("Acquired", prior, current, windowed)).toEqual({ arr: 30_000, customers: 1 });
    expect(figure("Expansion", prior, current, windowed)).toEqual({ arr: 30_000, customers: 1 });
  });

  it("splits a gain into New, Acquired and Expansion that add up to the real growth", () => {
    const prior = [account("m", 40_000), account("n", 10_000)];
    const current = [
      account("m", 100_000, "51-200", { moesifBuTotal: 30_000 }),
      account("n", 25_000),
      account("p", 20_000),
    ];
    const windowed = { moesifByDate: moesif(0, 30_000) };
    const parts = ["New", "Acquired", "Expansion"].map((category) => figure(category, prior, current, windowed).arr);
    expect(parts.reduce((sum, arr) => sum + arr, 0)).toBe(100_000 + 25_000 + 20_000 - 40_000 - 10_000);
  });

  it("is zero for the Software measure, which does not include Moesif", () => {
    const current = [account("m", 50_000, "51-200", { moesifBuTotal: 30_000, arrSoftwareTotal: 50_000 })];
    const software = { measureField: MEASURE_FIELD.ALL_SOFTWARE, moesifByDate: moesif(0, 30_000) };
    expect(figure("Acquired", [], current, software)).toEqual({ arr: 0, customers: 0 });
    expect(figure("New", [], current, software).arr).toBe(50_000);
  });

  it("is zero when the account already had Moesif ARR on the first day of the window", () => {
    const current = [account("m", 50_000, "51-200", { moesifBuTotal: 30_000 })];
    expect(figure("Acquired", [], current, { moesifByDate: moesif(5_000, 30_000) })).toEqual({ arr: 0, customers: 0 });
  });

  it("never takes more than the account's own gain", () => {
    const current = [account("m", 20_000, "51-200", { moesifBuTotal: 30_000 })];
    const windowed = { moesifByDate: moesif(0, 30_000) };
    expect(figure("Acquired", [], current, windowed)).toEqual({ arr: 20_000, customers: 1 });
    expect(figure("New", [], current, windowed)).toEqual({ arr: 0, customers: 0 });
  });

  it("is zero for a column that does not touch the window", () => {
    const current = [account("m", 50_000, "51-200", { moesifBuTotal: 30_000 })];
    const earlier = { columnStart: "2023-12-31", columnEnd: "2024-12-31", moesifByDate: moesif(0, 30_000) };
    expect(figure("Acquired", [], current, earlier)).toEqual({ arr: 0, customers: 0 });
  });

  it("reads the window's last day from the book itself in Q2 2025, where the column ends on it", () => {
    const current = [account("m", 50_000, "51-200", { moesifBuTotal: 30_000 })];
    const q2 = {
      columnStart: "2025-03-31",
      columnEnd: "2025-06-30",
      moesifByDate: { "2025-04-01": [account("m", 0, "51-200", { moesifBuTotal: 0 })] },
    };
    expect(figure("Acquired", [], current, q2)).toEqual({ arr: 30_000, customers: 1 });
    expect(figure("New", [], current, q2)).toEqual({ arr: 20_000, customers: 1 });
  });
});

describe("moesifBooksNeeded", () => {
  it("lists the window books a period spans, apart from its own two", () => {
    expect(moesifBooksNeeded(MEASURE_FIELD.ALL_BU, "2024-12-31", "2025-12-31")).toEqual(["2025-04-01", "2025-06-30"]);
    expect(moesifBooksNeeded(MEASURE_FIELD.ALL_BU, "2025-03-31", "2025-06-30")).toEqual(["2025-04-01"]);
  });

  it("lists none for a period clear of the window, or for the Software measure", () => {
    expect(moesifBooksNeeded(MEASURE_FIELD.ALL_BU, "2023-12-31", "2024-12-31")).toEqual([]);
    expect(moesifBooksNeeded(MEASURE_FIELD.ALL_SOFTWARE, "2024-12-31", "2025-12-31")).toEqual([]);
  });
});
