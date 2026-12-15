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
  formatArrThousands,
  formatCount,
  nounFor,
  formatPercent,
  formatYoy,
  safeNumber,
  yearOverYear,
} from "./misTopLineFigures";

// The number formats every Top Line table shares.

describe("formatArrThousands", () => {
  it("writes dollars in thousands", () => {
    expect(formatArrThousands(1_234_567)).toBe("$1,235");
  });

  it("keeps the sheet's dash for an exact zero", () => {
    expect(formatArrThousands(0)).toBe("$ -");
  });

  // The dash is for nothing, not for a value that rounds to it: a small
  // Reduction would otherwise vanish.
  it("prints a nonzero amount that rounds to nothing as $0, never -$0", () => {
    expect(formatArrThousands(-499)).toBe("$0");
    expect(formatArrThousands(499)).toBe("$0");
    expect(formatArrThousands(-5_000)).toBe("-$5");
  });

  it("rounds a half away from zero on both sides", () => {
    expect(formatArrThousands(1_500)).toBe("$2");
    expect(formatArrThousands(-1_500)).toBe("-$2");
  });
});

describe("the other figures", () => {
  it("separates thousands in a count", () => {
    expect(formatCount(12345)).toBe("12,345");
  });

  it("uses the singular noun for exactly one", () => {
    expect([0, 1, 2].map((n) => nounFor(n, "country", "countries"))).toEqual(["countries", "country", "countries"]);
    expect(nounFor(1, "account")).toBe("account");
    expect(nounFor(3, "account")).toBe("accounts");
  });

  it("rounds a percentage to a whole number", () => {
    expect(formatPercent(12.5)).toBe("13%");
    expect(formatPercent(0)).toBe("0%");
  });

  it("leaves a year-over-year cell blank rather than invent one", () => {
    expect(formatYoy(null)).toBe("");
    expect(formatYoy(26.59)).toBe("27%");
    expect(formatYoy(-100)).toBe("-100%");
  });
});

describe("yearOverYear", () => {
  it("is the percentage change from the prior period", () => {
    expect(yearOverYear(457, 361)).toBeCloseTo(26.59, 1);
    expect(yearOverYear(0, 38)).toBe(-100);
  });

  it("is null when the prior period had nothing to grow from", () => {
    expect(yearOverYear(38, 0)).toBeNull();
    expect(yearOverYear(0, 0)).toBeNull();
    expect(yearOverYear(5, -3)).toBeNull();
  });
});

describe("safeNumber", () => {
  it("is the number, or zero for anything that is not one", () => {
    expect(safeNumber(4)).toBe(4);
    expect(safeNumber("7")).toBe(7);
    expect(safeNumber(undefined)).toBe(0);
    expect(safeNumber(Number.NaN)).toBe(0);
    expect(safeNumber(Infinity)).toBe(0);
  });
});
