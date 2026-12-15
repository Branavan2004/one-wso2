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
import { summarizeRegions, type RegionMeasure } from "./topLineRegions";

// Ported from the MIS app's `treemapsApi.test.js`. Both measures come from one
// list of accounts, so a treemap's cells partition its header total exactly.

const account = (salesRegions: string | null, arrGrandTotal: number) => ({ salesRegions, arrGrandTotal });
const sum = (measure: RegionMeasure) => measure.regions.reduce((total, region) => total + region.value, 0);

describe("summarizeRegions", () => {
  it("totals ARR and counts customers per region, largest first", () => {
    const { arr, customers } = summarizeRegions([
      account("EU", 300),
      account("EU", 200),
      account("NA", 400),
      account("APAC", 100),
    ]);

    expect(arr.total).toBe(1000);
    expect(arr.regions).toEqual([
      { region: "EU", value: 500, share: 50 },
      { region: "NA", value: 400, share: 40 },
      { region: "APAC", value: 100, share: 10 },
    ]);
    expect(customers.total).toBe(4);
    expect(customers.regions.map((r) => [r.region, r.value])).toEqual([
      ["EU", 2],
      ["NA", 1],
      ["APAC", 1],
    ]);
  });

  it("makes the cells partition the group total exactly", () => {
    const { arr, customers } = summarizeRegions([
      account("EU", 45.06),
      account("NA", 26.38),
      account("APAC", 20.79),
      account("LatAm", 11.67),
      account("Africa", 10.57),
      account("Middle East", 7.05),
    ]);
    expect(sum(arr)).toBeCloseTo(arr.total, 6);
    expect(sum(customers)).toBe(customers.total);
    expect(arr.regions.reduce((total, r) => total + r.share, 0)).toBeCloseTo(100, 6);
  });

  it("renders whatever taxonomy the period holds, without hard-coding regions", () => {
    expect(summarizeRegions([account("EMEA", 100), account("NA", 50)]).arr.regions.map((r) => r.region)).toEqual([
      "EMEA",
      "NA",
    ]);
    expect(
      summarizeRegions([account("EU", 60), account("Middle East", 20)]).arr.regions.map((r) => r.region),
    ).toEqual(["EU", "Middle East"]);
  });

  it('keeps a blank or N/A region in the count under "Unspecified"', () => {
    const { arr, customers } = summarizeRegions([
      account("EU", 100),
      account("", 40),
      account(null, 10),
      account("N/A", 5),
    ]);
    expect(arr.total).toBe(155);
    expect(arr.regions.find((r) => r.region === "Unspecified")?.value).toBe(55);
    expect(customers.total).toBe(4);
  });

  it("drops a region from a measure it contributes nothing to, but not from the other", () => {
    const { arr, customers } = summarizeRegions([account("EU", 100), account("Africa", 0)]);
    expect(arr.regions.map((r) => r.region)).toEqual(["EU"]);
    expect(customers.regions.map((r) => r.region).sort()).toEqual(["Africa", "EU"]);
  });

  it("is empty, not broken, with nothing to summarize", () => {
    const empty = { total: 0, regions: [] };
    expect(summarizeRegions([])).toEqual({ arr: empty, customers: empty });
  });

  it("reads a missing or non-numeric ARR as zero", () => {
    const { arr, customers } = summarizeRegions([
      { salesRegions: "EU", arrGrandTotal: undefined },
      { salesRegions: "EU", arrGrandTotal: Number.NaN },
      account("EU", 10),
    ]);
    expect(arr.total).toBe(10);
    expect(customers.total).toBe(3);
  });
});
