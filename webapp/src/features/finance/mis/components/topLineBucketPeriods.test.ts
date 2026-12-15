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
import { ANNUAL_YEARS, QUARTERLY_PERIODS, bucketPeriods, snapshotDatesFor } from "./topLineBucketPeriods";
import { civilDateKey } from "./topLineDealSize";

const midQ3 = { year: 2025, month: 7, day: 15 };
const midQ1 = { year: 2027, month: 1, day: 15 };

describe("bucketPeriods annual", () => {
  it("is four closed years, oldest first, labelled with the bare year", () => {
    const periods = bucketPeriods("annual", midQ3);
    expect(periods).toHaveLength(ANNUAL_YEARS);
    expect(periods.map((p) => p.label)).toEqual(["2021", "2022", "2023", "2024"]);
  });

  it("reads each year at 31 December against the 31 December before", () => {
    for (const period of bucketPeriods("annual", midQ3)) {
      expect(period.asOf).toEqual({ year: Number(period.label), month: 12, day: 31 });
      expect(period.comparedTo).toEqual({ year: Number(period.label) - 1, month: 12, day: 31 });
    }
  });

  it("ends with the year just closed in Q1", () => {
    expect(bucketPeriods("annual", midQ1).map((p) => p.label)).toEqual(["2023", "2024", "2025", "2026"]);
  });
});

describe("bucketPeriods quarterly", () => {
  it("is eight closed quarters, oldest first, labelled like 3Q2025", () => {
    const periods = bucketPeriods("quarterly", midQ3);
    expect(periods).toHaveLength(QUARTERLY_PERIODS);
    expect(periods.map((p) => p.label)).toEqual([
      "3Q2023", "4Q2023", "1Q2024", "2Q2024", "3Q2024", "4Q2024", "1Q2025", "2Q2025",
    ]);
  });

  it("reads each quarter at its last day, leap years included", () => {
    const periods = bucketPeriods("quarterly", midQ3);
    expect(periods.find((p) => p.label === "2Q2025")?.asOf).toEqual({ year: 2025, month: 6, day: 30 });
    expect(periods.find((p) => p.label === "1Q2024")?.asOf).toEqual({ year: 2024, month: 3, day: 31 });
  });

  it("compares each quarter to the one before it", () => {
    const periods = bucketPeriods("quarterly", midQ3);
    for (let i = 1; i < periods.length; i += 1) expect(periods[i].comparedTo).toEqual(periods[i - 1].asOf);
  });
});

describe("snapshotDatesFor", () => {
  it("needs one more book than there are annual columns", () => {
    const periods = bucketPeriods("annual", midQ3);
    const keys = snapshotDatesFor(periods).map((d) => d.key);
    expect(keys).toHaveLength(periods.length + 1);
    expect(keys).toEqual([...keys].sort());
  });

  it("asks only for each period's own day when told to, with no comparison book or window ends", () => {
    const periods = bucketPeriods("annual", midQ3);
    const keys = snapshotDatesFor(periods, { ownDaysOnly: true }).map((d) => d.key);
    expect(keys).toEqual(periods.map((p) => civilDateKey(p.asOf)).sort());
  });

  it("adds the two Moesif window ends when a quarter spans them", () => {
    const periods = bucketPeriods("quarterly", midQ3);
    const keys = snapshotDatesFor(periods).map((d) => d.key);
    expect(keys).toContain("2025-04-01");
    expect(keys).toContain("2025-06-30");
    expect(keys).toHaveLength(periods.length + 2);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("keys a day as yyyy-MM-dd", () => {
    expect(civilDateKey({ year: 2025, month: 1, day: 5 })).toBe("2025-01-05");
  });
});
