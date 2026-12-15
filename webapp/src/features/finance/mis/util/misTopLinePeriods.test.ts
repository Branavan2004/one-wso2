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
import { formatCivilDate, pacificCivilDate, type MisCivilDate } from "./misPacificTime";
import {
  closedQuarterPeriods,
  closedYearPeriods,
  topLinePeriods,
  type TopLinePeriod,
} from "./misTopLinePeriods";

// Every Top Line period is closed: none is read "as of today", so a figure
// never moves while its period is still open. The expected keys, labels and
// dates are pinned here.

const day = (iso: string): MisCivilDate => {
  const [year, month, date] = iso.split("-").map(Number);
  return { year, month, day: date };
};
const wire = (date: MisCivilDate) => formatCivilDate(date).replace(/\//g, "-");
const keys = (periods: { key: string }[]) => periods.map((period) => period.key);
const dates = (periods: TopLinePeriod[]) => periods.map((period) => wire(period.asOf));

describe("topLinePeriods", () => {
  it("mid-quarter: the last closed quarter at its end, then closed financial years", () => {
    const periods = topLinePeriods(2, day("2026-10-13"));
    expect(keys(periods)).toEqual(["2026-Q3", "2025-FY", "2024-FY"]);
    expect(periods.map((period) => period.label)).toEqual(["2026 Q3", "2025 FY", "2024 FY"]);
    expect(dates(periods)).toEqual(["2026-09-30", "2025-12-31", "2024-12-31"]);
  });

  it("first day of a quarter: the quarter just ended is the newest period", () => {
    const [first] = topLinePeriods(1, day("2026-10-01"));
    expect(first.key).toBe("2026-Q3");
    expect(wire(first.asOf)).toBe("2026-09-30");
  });

  it("in Q1: the year just closed stands in for its Q4, so no snapshot repeats", () => {
    const periods = topLinePeriods(2, day("2027-01-15"));
    expect(keys(periods)).toEqual(["2026-FY", "2025-FY", "2024-FY"]);
    expect(periods.map((period) => period.label)).toEqual(["2026 FY", "2025 FY", "2024 FY"]);
    expect(dates(periods)).toEqual(["2026-12-31", "2025-12-31", "2024-12-31"]);
  });

  it.each(["2026-02-10", "2026-05-10", "2026-08-10", "2026-11-10", "2027-01-01", "2027-03-31"])(
    "on %s: as many periods as asked for, each strictly older than the one before",
    (today) => {
      const periods = topLinePeriods(3, day(today));
      expect(periods).toHaveLength(4);
      const asWire = dates(periods);
      expect([...asWire].sort().reverse()).toEqual(asWire);
      expect(new Set(asWire).size).toBe(asWire.length);
    },
  );

  it("follows the Pacific date, not the UTC date, across a quarter boundary", () => {
    // Still 30 September in Pacific time: Q3 is in progress.
    const [first] = topLinePeriods(1, pacificCivilDate(new Date("2026-10-01T03:00:00Z")));
    expect(first.key).toBe("2026-Q2");
    expect(wire(first.asOf)).toBe("2026-06-30");
  });

  it("follows the Pacific date, not the UTC date, across the year boundary", () => {
    expect(keys(topLinePeriods(1, pacificCivilDate(new Date("2027-01-01T03:00:00Z"))))).toEqual([
      "2026-Q3",
      "2025-FY",
    ]);
    expect(keys(topLinePeriods(1, pacificCivilDate(new Date("2027-01-01T09:00:00Z"))))).toEqual([
      "2026-FY",
      "2025-FY",
    ]);
  });

  it("never reads a period as of today", () => {
    topLinePeriods(3, day("2026-10-13")).forEach((period) => {
      expect(wire(period.asOf)).not.toBe("2026-10-13");
    });
  });

  it("with no closed years it is just the last closed quarter", () => {
    expect(keys(topLinePeriods(0, day("2026-10-13")))).toEqual(["2026-Q3"]);
  });
});

describe("closedQuarterPeriods", () => {
  it("is the last `count` closed quarters, newest first, each compared to the quarter before", () => {
    const quarters = closedQuarterPeriods(3, day("2026-10-13"));
    expect(keys(quarters)).toEqual(["2026-Q3", "2026-Q2", "2026-Q1"]);
    expect(quarters.map((quarter) => [quarter.year, quarter.quarter])).toEqual([
      [2026, 3],
      [2026, 2],
      [2026, 1],
    ]);
    expect(quarters.map((quarter) => wire(quarter.asOf))).toEqual([
      "2026-09-30",
      "2026-06-30",
      "2026-03-31",
    ]);
    expect(quarters.map((quarter) => wire(quarter.comparedTo))).toEqual([
      "2026-06-30",
      "2026-03-31",
      "2025-12-31",
    ]);
  });

  it("crosses a year boundary from Q1", () => {
    const quarters = closedQuarterPeriods(2, day("2027-01-15"));
    expect(keys(quarters)).toEqual(["2026-Q4", "2026-Q3"]);
    expect(quarters.map((quarter) => wire(quarter.asOf))).toEqual(["2026-12-31", "2026-09-30"]);
    expect(quarters.map((quarter) => wire(quarter.comparedTo))).toEqual(["2026-09-30", "2026-06-30"]);
  });

  it("crosses a year boundary walking back past Q1", () => {
    const quarters = closedQuarterPeriods(3, day("2026-05-10"));
    expect(keys(quarters)).toEqual(["2026-Q1", "2025-Q4", "2025-Q3"]);
    expect(quarters.map((quarter) => wire(quarter.asOf))).toEqual([
      "2026-03-31",
      "2025-12-31",
      "2025-09-30",
    ]);
    expect(wire(quarters[0].comparedTo)).toBe("2025-12-31");
  });

  it("defaults to the single last closed quarter", () => {
    expect(keys(closedQuarterPeriods(undefined, day("2026-10-13")))).toEqual(["2026-Q3"]);
  });
});

describe("closedYearPeriods", () => {
  it("is the last `count` closed financial years, newest first, whatever the quarter", () => {
    expect(keys(closedYearPeriods(3, day("2026-10-13")))).toEqual(["2025-FY", "2024-FY", "2023-FY"]);
    expect(closedYearPeriods(2, day("2027-01-15")).map((period) => period.label)).toEqual([
      "2026 FY",
      "2025 FY",
    ]);
  });
});
