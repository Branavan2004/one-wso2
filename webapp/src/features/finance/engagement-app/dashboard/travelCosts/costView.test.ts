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
import { engagementServiceUrls } from "@config/apiConfig";
import { clampPage, costParams, lastPage, drillPatch, joinFilter, filterCount, patchCostView, readCostView, transactionParams } from "./costView";

const today = "2026-11-24";

describe("readCostView", () => {
  it("is Year to Date, compared, as charts, newest first, with no filters, when the address says nothing", () => {
    const v = readCostView({}, today);
    expect(v).toMatchObject({ range: "ytd", compare: true, mode: "charts", sort: "-date", page: 0, group: undefined });
    expect(v.period).toEqual({ from: "2026-01-01", to: today });
    expect(v.filters).toEqual({});
  });

  it("reads a preset, a calendar year and a custom range", () => {
    expect(readCostView({ tcRange: "lastq" }, today).period).toEqual({ from: "2026-07-01", to: "2026-09-30" });
    expect(readCostView({ tcRange: "year", tcYear: "2024" }, today).period).toEqual({ from: "2024-01-01", to: "2024-12-31" });
    expect(readCostView({ tcRange: "custom", tcFrom: "2026-03-01", tcTo: "2026-03-31" }, today).period).toEqual({ from: "2026-03-01", to: "2026-03-31" });
  });

  it("reads unknown or malformed values as the default", () => {
    const v = readCostView({ tcRange: "forever", tcYear: "abcd", tcView: "pie", tcSort: "x", tcGroup: "colour", tcPage: "-4" }, today);
    expect(v).toMatchObject({ range: "ytd", year: undefined, mode: "charts", sort: "-date", group: undefined, page: 0 });
    expect(readCostView({ tcRange: "custom", tcFrom: "tomorrow", tcTo: "2026-03-01" }, today).period.from).toBe("2026-01-01");
  });

  it("reads comparison off, tables, group, sort, page and comma-joined filters", () => {
    const v = readCostView({ tcCompare: "0", tcView: "tables", tcGroup: "country", tcSort: "-amount", tcPage: "2", tcSource: "invoice|card", tcAgent: "0|3" }, today);
    expect(v).toMatchObject({ compare: false, mode: "tables", group: "country", sort: "-amount", page: 2 });
    expect(v.filters).toEqual({ tcSource: ["invoice", "card"], tcAgent: ["0", "3"] });
    expect(filterCount(v)).toBe(2);
  });
});

describe("patchCostView", () => {
  it("keeps every key it does not own", () => {
    const next = patchCostView({ businessUnit: "Sales", date: "2026-11-01", tcRange: "mtd" }, { tcRange: "lastm" });
    expect(next).toEqual({ businessUnit: "Sales", date: "2026-11-01", tcRange: "lastm" });
  });

  it("removes a key set to undefined or empty", () => {
    expect(patchCostView({ tcRange: "mtd", tcSource: "card" }, { tcRange: undefined, tcSource: "" })).toEqual({});
  });

  it("sends the Transactions back to the first page for any change but the page", () => {
    expect(patchCostView({ tcPage: "3", tcSource: "card" }, { tcSource: "invoice" })).toEqual({ tcSource: "invoice" });
    expect(patchCostView({ tcPage: "3" }, { tcPage: "4" })).toEqual({ tcPage: "4" });
    expect(patchCostView({ tcPage: "3" }, { tcPage: undefined })).toEqual({});
  });
});

describe("drill-down", () => {
  it("sets that filter to the one value, replacing its others, and resets the page", () => {
    const view = { tcCountry: "India|Japan", tcPage: "2", tcSource: "card", date: "2026-11-01" };
    expect(patchCostView(view, drillPatch("tcCountry", "Sri Lanka"))).toEqual({ tcCountry: "Sri Lanka", tcSource: "card", date: "2026-11-01" });
  });

  it("shows up as a filter chip the person can remove", () => {
    const v = readCostView(patchCostView({}, drillPatch("tcAgent", "3")), today);
    expect(v.filters.tcAgent).toEqual(["3"]);
  });
});

describe("costParams", () => {
  it("sends the range and nothing else for a plain view", () => {
    expect(costParams(readCostView({}, today))).toEqual({ from: "2026-01-01", to: today, compare: undefined });
  });

  it("sends compare=false when off, each filter by its API name, and unlinked as true", () => {
    const p = costParams(readCostView({ tcCompare: "0", tcSource: "card", tcJob: "TRV-1|TRV-2", tcAgent: "0", tcUnlinked: "1", tcCostType: "Air Ticket" }, today));
    expect(p).toMatchObject({ compare: false, source: ["card"], jobNumber: ["TRV-1", "TRV-2"], travelAgent: ["0"], unlinked: "true", costType: ["Air Ticket"] });
  });

  it("sends the engagement type filter as engagementKind", () => {
    const p = costParams(readCostView({ tcKind: "marketing|internal" }, today));
    expect(p).toMatchObject({ engagementKind: ["marketing", "internal"] });
  });

  it("keeps a name with a comma whole and sends country, customer and cost type as repeated parameters", () => {
    const p = costParams(readCostView({ tcCountry: "Korea, Republic of|India", tcCustomer: "Acme, Inc" }, today));
    expect(p).toMatchObject({ country: ["Korea, Republic of", "India"], customer: ["Acme, Inc"] });
    const url = engagementServiceUrls.travelCosts(p);
    expect(url).toContain("country=Korea%2C+Republic+of&country=India");
  });

  it("reads back a value that holds the separator or a percent sign as the one value it was", () => {
    for (const name of ["A|B", "100%", "A%7CB", "Acme, Inc"]) {
      const p = patchCostView({}, drillPatch("tcCustomer", name));
      expect(costParams(readCostView(p, today))).toMatchObject({ customer: [name] });
    }
    const joined = joinFilter(["A|B", "C"]);
    expect(costParams(readCostView({ tcCustomer: joined }, today))).toMatchObject({ customer: ["A|B", "C"] });
  });

  it("falls back to the year to date for a custom range from the address bar that is reversed or longer than two years", () => {
    const ytd = readCostView({}, today).period;
    expect(readCostView({ tcRange: "custom", tcFrom: "2026-03-01", tcTo: "2026-02-01" }, today).period).toEqual(ytd);
    expect(readCostView({ tcRange: "custom", tcFrom: "2024-01-01", tcTo: "2026-02-01" }, today).period).toEqual(ytd);
    expect(readCostView({ tcRange: "custom", tcFrom: "2025-01-01", tcTo: "2026-02-01" }, today).period).toEqual({ from: "2025-01-01", to: "2026-02-01" });
  });

  it("adds Group By, Sort and the page for the Transactions", () => {
    const p = transactionParams(readCostView({ tcGroup: "month", tcSort: "amount", tcPage: "2" }, today));
    expect(p).toMatchObject({ groupBy: "month", sort: "amount", limit: 25, offset: 50 });
    expect(transactionParams(readCostView({}, today)).sort).toBeUndefined();
  });
});

describe("page clamping", () => {
  it("holds a page past the end to the last page", () => {
    expect(lastPage(508)).toBe(20);
    expect(lastPage(25)).toBe(0);
    expect(lastPage(26)).toBe(1);
    expect(lastPage(0)).toBe(0);
    expect(clampPage(999, 508)).toBe(20);
    expect(clampPage(3, 508)).toBe(3);
    expect(clampPage(5, 0)).toBe(0);
    expect(clampPage(-2, 508)).toBe(0);
  });

  it("reads a fractional page as a whole one", () => {
    expect(readCostView({ tcPage: "1.7" }, today).page).toBe(1);
    expect(transactionParams(readCostView({ tcPage: "999" }, today)).offset).toBe(999 * 25);
  });
});
