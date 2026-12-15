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
  bucketsCard,
  dealSizeCard,
  discountsCard,
  geoCard,
  industryCard,
  summaryDates,
  summaryPeriod,
  treemapsCard,
} from "./topLineSummary";
import { discountPeriods } from "./topLineDiscounts";

// The Summary cards' figures, ported from the MIS app's `Summary` loaders. Each card
// reads the book of the most recently closed period (in Q1, the year just closed).

const q4 = { year: 2026, month: 10, day: 13 };
const q1 = { year: 2027, month: 1, day: 15 };

const account = (over: Record<string, unknown> = {}) => ({
  id: "a",
  arrGrandTotal: 100_000,
  employeeCount: "11-50",
  salesRegions: "NA",
  naicsIndustry: "Retail Trade",
  billingCountry: "Japan",
  partnerType: "Direct",
  ...over,
});

describe("summaryPeriod", () => {
  it("is the last closed quarter, compared to the quarter before it, as the Quarterly view reads it", () => {
    const period = summaryPeriod(q4);
    expect(period).toMatchObject({ label: "2026 Q3", noun: "quarter", view: "quarterly" });
    expect(period.asOf).toEqual({ year: 2026, month: 9, day: 30 });
    expect(period.comparedTo).toEqual({ year: 2026, month: 6, day: 30 });
  });

  it("is the year just closed in Q1, compared to the year before, as the Annual view reads it", () => {
    const period = summaryPeriod(q1);
    expect(period).toMatchObject({ label: "2026 FY", noun: "year", view: "annual" });
    expect(period.comparedTo).toEqual({ year: 2025, month: 12, day: 31 });
  });
});

describe("summaryPeriod at the edges of a period, in Pacific time", () => {
  const cases: [string, { year: number; month: number; day: number }, string, string][] = [
    ["31 March is still the first quarter, so the year just closed", { year: 2026, month: 3, day: 31 }, "2025 FY", "annual"],
    ["1 April is the second quarter, so the quarter just closed", { year: 2026, month: 4, day: 1 }, "2026 Q1", "quarterly"],
    ["31 December is still the fourth quarter", { year: 2026, month: 12, day: 31 }, "2026 Q3", "quarterly"],
    ["1 January is the first quarter of the new year", { year: 2027, month: 1, day: 1 }, "2026 FY", "annual"],
  ];
  it.each(cases)("%s", (_name, today, label, view) => {
    expect(summaryPeriod(today)).toMatchObject({ label, view });
  });
});

describe("summaryDates", () => {
  it("is the period's day and the one it compares to, with no Moesif books outside their window", () => {
    expect(summaryDates(summaryPeriod(q4)).map((d) => d.key)).toEqual(["2026-06-30", "2026-09-30"]);
    expect(summaryDates(summaryPeriod(q1)).map((d) => d.key)).toEqual(["2025-12-31", "2026-12-31"]);
  });
});

describe("bucketsCard", () => {
  const period = summaryPeriod(q4);

  it("reads the share of ARR from accounts of $100K and over, the average contract value and the previous one", () => {
    const current = [account({ id: "a", arrGrandTotal: 300_000 }), account({ id: "b", arrGrandTotal: 100_000 }), account({ id: "c", arrGrandTotal: 20_000 })];
    const prior = [account({ id: "a", arrGrandTotal: 200_000 })];
    const card = bucketsCard(current, prior, period, {});
    expect(card.ge100kShare).toBeCloseTo((400_000 / 420_000) * 100);
    expect(card.acvCurrent).toBe(140_000);
    expect(card.acvPrior).toBe(200_000);
  });

  it("counts new accounts and their average value", () => {
    const card = bucketsCard([account({ id: "a" }), account({ id: "b", arrGrandTotal: 300_000 })], [account({ id: "a" })], period, {});
    expect(card.newLogos).toBe(1);
    expect(card.newAcv).toBe(300_000);
  });

  it("leaves the new-account figures unavailable when the period spans the Moesif window and its books have not loaded", () => {
    const spanning = summaryPeriod({ year: 2025, month: 7, day: 15 });
    const card = bucketsCard([account({ id: "a" }), account({ id: "b" })], [account({ id: "a" })], spanning, {});
    expect(card.newLogos).toBeNull();
    expect(card.newAcv).toBeNull();
    expect(card.churn).toBe(0);
  });

  it("reads churn as accounts lost over accounts a period ago", () => {
    const card = bucketsCard([account({ id: "a" })], [account({ id: "a" }), account({ id: "b" }), account({ id: "c" }), account({ id: "d" })], period, {});
    expect(card.churn).toBe(75);
  });

  it("leaves a figure null rather than dividing by nothing", () => {
    const card = bucketsCard([], [], period, {});
    expect(card.ge100kShare).toBeNull();
    expect(card.acvCurrent).toBeNull();
    expect(card.newAcv).toBeNull();
    expect(card.churn).toBeNull();
    expect(card.newLogos).toBe(0);
  });

  it("charts the share of ARR in each of the five bands", () => {
    const card = bucketsCard([account({ arrGrandTotal: 40_000 })], [], period, {});
    expect(card.chart.rows.map((r) => r.label)).toEqual(["<$50K", "$50K–$100K", "$100K–$300K", "$300K–$1M", ">$1M"]);
    expect(card.chart.rows[0].value).toBe(100);
  });
});

describe("dealSizeCard", () => {
  it("reads the share of ARR and customers from companies of 5000+ employees", () => {
    const card = dealSizeCard([
      account({ id: "a", arrGrandTotal: 300_000, employeeCount: "10001+" }),
      account({ id: "b", arrGrandTotal: 100_000, employeeCount: "5001-10000" }),
      account({ id: "c", arrGrandTotal: 600_000, employeeCount: "11-50" }),
    ]);
    expect(card.bigShare).toBe(40);
    expect(card.bigCustomers).toBe(2);
    expect(card.customerShare).toBeCloseTo((2 / 3) * 100);
  });

  it("counts the 5000+ buckets, whatever the bucket list holds around them", () => {
    const card = dealSizeCard([account({ id: "a", employeeCount: "1001-5000" }), account({ id: "b", employeeCount: "5001-10000" })]);
    expect(card.bigCustomers).toBe(1);
  });

  it("has no share when there is no ARR", () => {
    expect(dealSizeCard([]).bigShare).toBeNull();
  });

  it("leaves Unknown off the chart unless it holds ARR", () => {
    expect(dealSizeCard([account()]).chart.rows.map((r) => r.label)).not.toContain("Unknown");
    expect(dealSizeCard([account({ employeeCount: "" })]).chart.rows.map((r) => r.label)).toContain("Unknown");
  });
});

describe("industryCard", () => {
  const accounts = [
    ...[5, 4, 3, 2, 1].map((n) => account({ id: `i${n}`, naicsIndustry: `Industry ${n}`, arrGrandTotal: n * 100 })),
    account({ id: "x", naicsIndustry: "", arrGrandTotal: 500 }),
  ];

  it("names the top four industries and their share, leaving N/A out of the ranking", () => {
    const card = industryCard(accounts);
    expect(card.topIndustries.map((t) => t.industry)).toEqual(["Industry 5", "Industry 4", "Industry 3", "Industry 2"]);
    expect(card.topShare).toBeCloseTo((1400 / 2000) * 100);
  });

  it("closes the donut with an All other slice in the rest", () => {
    const rows = industryCard(accounts).chart.rows;
    expect(rows.at(-1)).toMatchObject({ label: "All other", muted: true });
    expect(rows.reduce((sum, r) => sum + r.value, 0)).toBeCloseTo(100);
  });

  it("draws no donut for an empty book, not a lone All other slice of 100%", () => {
    expect(industryCard([]).chart.rows).toEqual([]);
  });

  it("has no share when there is no ARR", () => {
    expect(industryCard([]).topShare).toBeNull();
  });
});

describe("geoCard", () => {
  it("counts the countries and those driven by 100% partner sales", () => {
    const card = geoCard([
      account({ billingCountry: "Japan", partnerType: "Direct", arrGrandTotal: 300 }),
      account({ billingCountry: "Brazil", partnerType: "Channel", arrGrandTotal: 100 }),
    ]);
    expect(card.countryCount).toBe(2);
    expect(card.partnerOnlyCountries).toBe(1);
    expect(card.partnerOnlyShare).toBe(25);
  });

  it("charts the share of ARR by sales model with the country counts", () => {
    const rows = geoCard([account({ arrGrandTotal: 300 })]).chart.rows;
    expect(rows.map((r) => r.label)).toEqual(["100% Direct", "Direct + Partner", "100% Partner"]);
    expect(rows[0].text).toBe("100.0% · 1 country");
  });
});

describe("treemapsCard", () => {
  it("reads the EU and NA shares of ARR", () => {
    const card = treemapsCard([account({ salesRegions: "EU", arrGrandTotal: 300 }), account({ salesRegions: "NA", arrGrandTotal: 700 })]);
    expect(card.euShare).toBe(30);
    expect(card.naShare).toBe(70);
  });

  it("leaves a region that is not there null", () => {
    expect(treemapsCard([account({ salesRegions: "NA" })]).euShare).toBeNull();
  });

  it("charts the five largest regions and folds the rest into Other", () => {
    const accounts = ["A", "B", "C", "D", "E", "F", "G"].map((region, i) => account({ id: region, salesRegions: region, arrGrandTotal: 700 - i * 100 }));
    const rows = treemapsCard(accounts).chart.rows;
    expect(rows.map((r) => r.label)).toEqual(["A", "B", "C", "D", "E", "Other"]);
  });
});

describe("discountsCard", () => {
  const period = discountPeriods(q4).filter((p) => p.kind === "fy").at(-1)!;
  const segment = (totalBookings: number, discount: number) => ({ totalBookings, discount, bookingsAfterDiscount: totalBookings - discount });
  const all = [{ year: 2025, software: segment(1000, 100), cloud: segment(500, 50), pso: segment(500, 50) }];
  const firstSale = [{ year: 2025, software: segment(400, 80) }];

  it("is the latest closed financial year", () => {
    expect(period.label).toBe("2025 FY");
  });

  it("reads net bookings, the average discount rate and the first-sale rate", () => {
    const card = discountsCard(all, firstSale, period);
    expect(card.netBookings).toBe(1800);
    expect(card.avgDiscountRate).toBe(10);
    expect(card.firstSaleRate).toBe(20);
  });

  it("splits list-price bookings into net bookings and discounts given", () => {
    const rows = discountsCard(all, firstSale, period).chart.rows;
    expect(rows.map((r) => r.label)).toEqual(["Net bookings", "Discounts given"]);
    expect(rows.map((r) => r.value)).toEqual([90, 10]);
  });

  it("leaves the rates null when nothing was booked", () => {
    const card = discountsCard([], [], period);
    expect(card.avgDiscountRate).toBeNull();
    expect(card.firstSaleRate).toBeNull();
  });
});
