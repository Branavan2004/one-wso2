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
import type { TopLinePeriod } from "../util/misTopLinePeriods";
import {
  UNSPECIFIED_INDUSTRY,
  industryPeriods,
  industryTableColumns,
  industryTableModel,
  summarizeByIndustry,
  type IndustrySummary,
} from "./topLineIndustryTable";

// ARR By Industry's figures and table.

const account = (naicsIndustry: string | null, arrGrandTotal: number) => ({ naicsIndustry, arrGrandTotal });

describe("summarizeByIndustry", () => {
  it("totals ARR and account counts per industry, in the known taxonomy order", () => {
    const { rows, total } = summarizeByIndustry(
      [account("Finance and Insurance", 300), account("Finance and Insurance", 200), account("Retail Trade", 100)],
      ["Finance and Insurance", "Public Administration", "Retail Trade"],
    );
    expect(rows.map((r) => r.industry)).toEqual([
      "Finance and Insurance",
      "Public Administration",
      "Retail Trade",
      UNSPECIFIED_INDUSTRY,
    ]);
    expect(rows[0]).toEqual({ industry: "Finance and Insurance", arr: 500, accounts: 2 });
    expect(rows[1]).toEqual({ industry: "Public Administration", arr: 0, accounts: 0 });
    expect(total).toEqual({ arr: 600, accounts: 3 });
  });

  it("keeps every known industry as a zero row even with nothing to report", () => {
    expect(summarizeByIndustry([], ["Manufacturing", "Utilities"]).rows).toEqual([
      { industry: "Manufacturing", arr: 0, accounts: 0 },
      { industry: "Utilities", arr: 0, accounts: 0 },
      { industry: UNSPECIFIED_INDUSTRY, arr: 0, accounts: 0 },
    ]);
  });

  it("buckets an account with no industry under N/A, trailing the taxonomy", () => {
    const { rows, total } = summarizeByIndustry([account("", 40), account(null, 10), account("Utilities", 5)], ["Utilities"]);
    expect(rows.map((r) => r.industry)).toEqual(["Utilities", UNSPECIFIED_INDUSTRY]);
    expect(rows[1]).toEqual({ industry: UNSPECIFIED_INDUSTRY, arr: 50, accounts: 2 });
    expect(total).toEqual({ arr: 55, accounts: 3 });
  });

  it("matches an account's industry to the taxonomy by case and spacing, and shows the taxonomy's spelling", () => {
    const { rows, total } = summarizeByIndustry(
      [account("retail trade", 10), account("  Retail   TRADE ", 5), account("Utilities", 1)],
      ["Utilities", "Retail Trade"],
    );
    expect(rows).toEqual([
      { industry: "Utilities", arr: 1, accounts: 1 },
      { industry: "Retail Trade", arr: 15, accounts: 2 },
      { industry: UNSPECIFIED_INDUSTRY, arr: 0, accounts: 0 },
    ]);
    expect(total).toEqual({ arr: 16, accounts: 3 });
  });

  it("lists an industry once when the taxonomy repeats it", () => {
    const { rows } = summarizeByIndustry([account("Utilities", 5)], ["Utilities", "utilities ", "Retail Trade", "Utilities"]);
    expect(rows.map((r) => r.industry)).toEqual(["Utilities", "Retail Trade", UNSPECIFIED_INDUSTRY]);
    expect(rows[0]).toEqual({ industry: "Utilities", arr: 5, accounts: 1 });
  });

  it("keeps N/A trailing even an industry outside the known taxonomy", () => {
    const { rows } = summarizeByIndustry([account("Unlisted Industry", 10), account("Utilities", 5)], ["Utilities"]);
    expect(rows.map((r) => r.industry)).toEqual(["Utilities", "Unlisted Industry", UNSPECIFIED_INDUSTRY]);
  });
});

const today = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  return { year, month, day };
};

describe("industryPeriods", () => {
  it("is three closed financial years then the last closed quarter, oldest first", () => {
    expect(industryPeriods(today("2026-10-13")).map((p) => p.label)).toEqual(["2023 FY", "2024 FY", "2025 FY", "2026 Q3"]);
  });

  it("in Q1 is four closed financial years, the year just closed standing in for its Q4", () => {
    expect(industryPeriods(today("2027-01-15")).map((p) => p.label)).toEqual(["2023 FY", "2024 FY", "2025 FY", "2026 FY"]);
  });
});

describe("industryTableColumns", () => {
  const yoy = (periods: TopLinePeriod[]) =>
    industryTableColumns(periods)
      .filter((column) => column.type === "yoy")
      .map((column) => `${column.prevPeriod?.label} -> ${column.period.label}`);

  it("gives every financial year after the first a YoY column, and the quarter none", () => {
    expect(yoy(industryPeriods(today("2026-10-13")))).toEqual(["2023 FY -> 2024 FY", "2024 FY -> 2025 FY"]);
  });

  it("in Q1 gives the year just closed its YoY column too", () => {
    expect(yoy(industryPeriods(today("2027-01-15")))).toEqual([
      "2023 FY -> 2024 FY",
      "2024 FY -> 2025 FY",
      "2025 FY -> 2026 FY",
    ]);
  });

  it("never compares a year with a quarter, wherever the quarter sits", () => {
    const fy = (year: number): TopLinePeriod => ({ key: `${year}-FY`, label: `${year} FY`, kind: "fy", asOf: { year, month: 12, day: 31 } });
    const quarter: TopLinePeriod = { key: "2025-Q3", label: "2025 Q3", kind: "quarter", asOf: { year: 2025, month: 9, day: 30 } };
    expect(yoy([fy(2023), quarter, fy(2024), fy(2025)])).toEqual(["2024 FY -> 2025 FY"]);
  });

  it("puts each YoY column right after its year's value and percentage", () => {
    expect(industryTableColumns(industryPeriods(today("2026-10-13"))).map((column) => column.type)).toEqual([
      "value", "percent",
      "value", "percent", "yoy",
      "value", "percent", "yoy",
      "value", "percent",
    ]);
  });
});

describe("industryTableModel", () => {
  const periods = industryPeriods(today("2026-10-13"));
  const summary = (figures: Record<string, [number, number]>): IndustrySummary =>
    summarizeByIndustry(
      Object.entries(figures).flatMap(([industry, [arr, accounts]]) =>
        Array.from({ length: accounts }, (_, i) => account(industry, i === 0 ? arr : 0)),
      ),
      [],
    );
  const taxonomy = ["Utilities", "Retail Trade"];
  const all: IndustrySummary[] = [
    summary({ Utilities: [100_000, 1], "Retail Trade": [300_000, 2] }),
    summary({ Utilities: [200_000, 1], "Retail Trade": [300_000, 2] }),
    summary({ Utilities: [200_000, 1], "Retail Trade": [600_000, 2] }),
    summary({ Utilities: [100_000, 1], "Retail Trade": [900_000, 3] }),
  ];
  const model = (over: Partial<Parameters<typeof industryTableModel>[0]> = {}) =>
    industryTableModel({ periods, summaries: all, taxonomy, view: "arr", sort: null, ...over });
  const cell = (m: ReturnType<typeof industryTableModel>, industry: string, key: string) => {
    const index = m.columns.findIndex((c) => c.key === key);
    return m.rows.find((r) => r.industry === industry)?.cells[index];
  };

  it("lists the taxonomy, then industries found only on accounts, then N/A last", () => {
    const withExtra = [...all];
    withExtra[3] = summarizeByIndustry([account("Unlisted", 5), account("Utilities", 1)], taxonomy);
    expect(model({ summaries: withExtra }).rows.map((r) => r.industry)).toEqual([
      "Utilities",
      "Retail Trade",
      "Unlisted",
      UNSPECIFIED_INDUSTRY,
    ]);
  });

  it("writes ARR in thousands with its share of the period", () => {
    const m = model();
    expect(cell(m, "Retail Trade", "2025-FY-value")).toMatchObject({ text: "$600", value: 600_000 });
    expect(cell(m, "Retail Trade", "2025-FY-percent")).toMatchObject({ text: "75%", value: 0.75 });
  });

  it("writes YoY only between consecutive years, and blank where the prior had nothing", () => {
    const m = model();
    expect(cell(m, "Retail Trade", "2025-FY-yoy")).toMatchObject({ text: "100%", value: 1 });
    expect(cell(m, "Utilities", "2024-FY-yoy")).toMatchObject({ text: "100%" });
    const columnKeys = m.columns.map((c) => c.key);
    expect(columnKeys).not.toContain("2026-Q3-yoy");
    const zeroPrior = [...all];
    zeroPrior[0] = summary({ "Retail Trade": [300_000, 2] });
    expect(cell(model({ summaries: zeroPrior }), "Utilities", "2024-FY-yoy")).toMatchObject({ text: "", value: null });
  });

  it("counts every account in the No. of Accounts view", () => {
    const m = model({ view: "accounts" });
    expect(cell(m, "Retail Trade", "2026-Q3-value")).toMatchObject({ text: "3", value: 3 });
    expect(m.total[m.columns.findIndex((c) => c.key === "2026-Q3-value")]).toMatchObject({ text: "4" });
  });

  it("totals each period, with 100% under the percent column", () => {
    const m = model();
    expect(m.total[m.columns.findIndex((c) => c.key === "2024-FY-value")]).toMatchObject({ text: "$500", value: 500_000 });
    expect(m.total[m.columns.findIndex((c) => c.key === "2024-FY-percent")]).toMatchObject({ text: "100%", value: 1 });
  });

  it("shows 0% under the percent column, not 100%, for a period with nothing measured", () => {
    const m = model({ summaries: [summary({}), ...all.slice(1)] });
    expect(m.total[m.columns.findIndex((c) => c.key === "2023-FY-percent")]).toMatchObject({ text: "0%", value: 0 });
  });

  it("shows a dash for a period that has no book, and blank YoY beside it", () => {
    const failed = [...all];
    failed[1] = undefined as unknown as IndustrySummary;
    const m = model({ summaries: failed });
    expect(cell(m, "Utilities", "2024-FY-value")).toMatchObject({ text: "–", value: "–" });
    expect(cell(m, "Utilities", "2024-FY-yoy")).toMatchObject({ text: "", value: null });
    expect(cell(m, "Utilities", "2025-FY-yoy")).toMatchObject({ text: "", value: null });
  });

  it("gives a taxonomy that repeats an industry one table row, so row keys stay unique", () => {
    const m = model({ taxonomy: ["Utilities", "Retail Trade", "utilities"] });
    expect(m.rows.map((r) => r.industry)).toEqual(["Utilities", "Retail Trade", UNSPECIFIED_INDUSTRY]);
  });

  describe("sorting", () => {
    const order = (m: ReturnType<typeof industryTableModel>) => m.rows.map((r) => r.industry);

    it("puts the biggest first when descending, and the smallest first when ascending", () => {
      expect(order(model({ sort: { key: "2026-Q3-value", direction: "desc" } }))).toEqual([
        "Retail Trade",
        "Utilities",
        UNSPECIFIED_INDUSTRY,
      ]);
      expect(order(model({ sort: { key: "2026-Q3-value", direction: "asc" } }))).toEqual([
        "Utilities",
        "Retail Trade",
        UNSPECIFIED_INDUSTRY,
      ]);
    });

    it("keeps N/A last whichever way it sorts", () => {
      const withNa = [...all];
      withNa[3] = summarizeByIndustry([account("", 9_000_000), account("Utilities", 1)], taxonomy);
      expect(order(model({ summaries: withNa, sort: { key: "2026-Q3-value", direction: "desc" } })).at(-1)).toBe(UNSPECIFIED_INDUSTRY);
    });

    it("sends rows with no figure to the bottom, ascending or descending", () => {
      const zeroPrior = [...all];
      zeroPrior[0] = summary({ "Retail Trade": [300_000, 2] });
      for (const direction of ["asc", "desc"] as const) {
        expect(order(model({ summaries: zeroPrior, sort: { key: "2024-FY-yoy", direction } }))[1]).toBe("Utilities");
      }
    });

    it("leaves the taxonomy's own order when off", () => {
      expect(order(model({ sort: null }))).toEqual(["Utilities", "Retail Trade", UNSPECIFIED_INDUSTRY]);
    });
  });
});
