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
import { SALES_MODEL, formatCompactUsd, geoSpreadPeriods, summarizeGeoSpread } from "./topLineGeoSpread";

const account = (billingCountry: string | null, partnerType: string, arrGrandTotal: number) => ({
  billingCountry,
  partnerType,
  arrGrandTotal,
});

describe("summarizeGeoSpread", () => {
  it("does not count accounts with no billing country as a country called N/A", () => {
    const { countries, total } = summarizeGeoSpread([
      account("N/A", "Direct", 100),
      account("n/a", "Channel", 100),
      account("Japan", "Direct", 100),
    ]);
    expect(countries.map((c) => c.country)).toEqual(["Japan"]);
    expect(total.countries).toBe(1);
  });

  it("merges spelling variants of one country into a single entry", () => {
    const { countries, total } = summarizeGeoSpread([
      account("USA", "Direct", 100),
      account("united states", "Channel", 200),
      account("United States", "Direct", 300),
    ]);
    expect(total.countries).toBe(1);
    expect(countries[0].arr).toBe(600);
    expect(countries[0].model).toBe(SALES_MODEL.MIXED);
  });

  it("classifies a country by the sales channels it earns ARR through", () => {
    const { countries } = summarizeGeoSpread([
      account("Japan", "Direct", 100),
      account("Brazil", "Channel", 200),
      account("Germany", "Direct", 300),
      account("Germany", "Channel", 400),
    ]);
    const modelOf = (name: string) => countries.find((c) => c.country === name)?.model;
    expect(modelOf("Japan")).toBe(SALES_MODEL.DIRECT_ONLY);
    expect(modelOf("Brazil")).toBe(SALES_MODEL.PARTNER_ONLY);
    expect(modelOf("Germany")).toBe(SALES_MODEL.MIXED);
  });

  it("totals ARR and countries per class, as a share of global ARR", () => {
    const { byModel, total } = summarizeGeoSpread([
      account("Japan", "Direct", 100),
      account("Chile", "Direct", 150),
      account("Brazil", "Channel", 250),
      account("Germany", "Direct", 300),
      account("Germany", "Channel", 200),
    ]);
    expect(total).toEqual({ countries: 4, arr: 1000 });
    expect(byModel[SALES_MODEL.DIRECT_ONLY]).toEqual({ countries: 2, arr: 250, share: 25 });
    expect(byModel[SALES_MODEL.PARTNER_ONLY]).toEqual({ countries: 1, arr: 250, share: 25 });
    expect(byModel[SALES_MODEL.MIXED]).toEqual({ countries: 1, arr: 500, share: 50 });
  });

  it("always splits every country across the three classes", () => {
    const { byModel, total } = summarizeGeoSpread([
      account("Japan", "Direct", 100),
      account("Brazil", "Channel", 0),
      account("Germany", "Direct", 0),
      account("Germany", "Channel", 0),
      account("Kenya", "", 50),
    ]);
    expect(Object.values(byModel).reduce((sum, cell) => sum + cell.countries, 0)).toBe(total.countries);
  });

  it("reads a country that earns nothing from the channels its accounts sit on", () => {
    expect(summarizeGeoSpread([account("Brazil", "Channel", 0)]).countries[0].model).toBe(SALES_MODEL.PARTNER_ONLY);
  });

  it("does not let a zero-ARR account decide a class the ARR contradicts", () => {
    const { countries } = summarizeGeoSpread([account("Japan", "Direct", 500), account("Japan", "Channel", 0)]);
    expect(countries[0].model).toBe(SALES_MODEL.DIRECT_ONLY);
  });

  it("ignores accounts with no billing country, and ranks countries by ARR", () => {
    const { countries, total } = summarizeGeoSpread([
      account("", "Direct", 900),
      account(null, "Direct", 900),
      account("Japan", "Direct", 100),
      account("Brazil", "Channel", 300),
    ]);
    expect(countries.map((c) => c.country)).toEqual(["Brazil", "Japan"]);
    expect(total).toEqual({ countries: 2, arr: 400 });
  });

  it("reports the ARR of accounts with no billing country, which is in no country and not in the total", () => {
    const { noCountryArr, total } = summarizeGeoSpread([
      account("", "Direct", 900),
      account(null, "Direct", 50),
      account("N/A", "Channel", 25),
      account("Japan", "Direct", 100),
    ]);
    expect(noCountryArr).toBe(975);
    expect(total.arr).toBe(100);
  });

  it("is empty, not broken, with nothing to summarize", () => {
    expect(summarizeGeoSpread([])).toEqual({
      countries: [],
      byModel: {
        [SALES_MODEL.DIRECT_ONLY]: { countries: 0, arr: 0, share: 0 },
        [SALES_MODEL.MIXED]: { countries: 0, arr: 0, share: 0 },
        [SALES_MODEL.PARTNER_ONLY]: { countries: 0, arr: 0, share: 0 },
      },
      total: { countries: 0, arr: 0 },
      noCountryArr: 0,
    });
  });
});

describe("geoSpreadPeriods", () => {
  it("is the last closed quarter at its quarter end, then the last closed year at its close", () => {
    const periods = geoSpreadPeriods({ year: 2026, month: 10, day: 13 });
    expect(periods.map((p) => p.label)).toEqual(["2026 Q3", "2025 FY"]);
    expect(periods.map((p) => p.asOf)).toEqual([
      { year: 2026, month: 9, day: 30 },
      { year: 2025, month: 12, day: 31 },
    ]);
  });
});

describe("formatCompactUsd", () => {
  it("writes millions and billions compactly", () => {
    expect(formatCompactUsd(2_500_000)).toBe("$2.50M");
    expect(formatCompactUsd(1_234_000_000)).toBe("$1.23B");
  });
});
