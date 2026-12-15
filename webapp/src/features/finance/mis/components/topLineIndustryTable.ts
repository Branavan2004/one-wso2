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

import type { MisCivilDate } from "../util/misPacificTime";
import { pacificCivilDate } from "../util/misPacificTime";
import { formatArrThousands, formatCount, formatPercent, formatYoy, safeNumber, yearOverYear } from "../util/misTopLineFigures";
import { topLinePeriods, type TopLinePeriod } from "../util/misTopLinePeriods";

// ARR By Industry's figures and table.
//
// The table is built here, as data, so the screen and the export read the same
// cells and cannot disagree about a figure, a row or a column.

/** The catch-all row for an account with no industry, trailing the taxonomy. */
export const UNSPECIFIED_INDUSTRY = "N/A";

const UNAVAILABLE = "–";

/** How two spellings of an industry are compared: case, spacing and edge whitespace do not matter. */
const industryKey = (industry: string): string => industry.trim().replace(/\s+/g, " ").toLowerCase();

/** The taxonomy with each industry once, in the service's order, under its own spelling. */
const distinctIndustries = (industries: readonly string[]): string[] => {
  const seenKeys = new Set<string>();
  return industries.filter((industry) => {
    const key = industryKey(industry);
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);
    return true;
  });
};

export type IndustryView = "arr" | "accounts";

export interface IndustryAccount {
  naicsIndustry?: string | null;
  arrGrandTotal?: number | null;
}

export interface IndustryRow {
  industry: string;
  arr: number;
  accounts: number;
}

export interface IndustrySummary {
  rows: IndustryRow[];
  total: { arr: number; accounts: number };
}

/**
 * Three closed financial years then the newest closed period, oldest first: the
 * order the source sheet lays its columns in. Other Top Line views stack newest
 * first, but one wide table reads left to right.
 */
export const industryPeriods = (today: MisCivilDate = pacificCivilDate()): TopLinePeriod[] =>
  [...topLinePeriods(3, today)].reverse();

export type IndustryColumnType = "value" | "percent" | "yoy";

export interface IndustryColumn {
  /** `2025-FY-value`; also what a sort is keyed by. */
  key: string;
  type: IndustryColumnType;
  period: TopLinePeriod;
  /** The year a YoY column compares against. */
  prevPeriod?: TopLinePeriod;
  /** `2025 FY`, `%` or `YoY %`. */
  label: string;
}

const columnLabel = (type: IndustryColumnType, period: TopLinePeriod): string =>
  type === "value" ? period.label : type === "percent" ? "%" : "YoY %";

/**
 * Each period's value and percentage, then a YoY column after every financial
 * year that directly follows another. A quarter gets none, and no year is
 * compared with one: the sheet only compares a year with the year before it.
 */
export function industryTableColumns(periods: readonly TopLinePeriod[]): IndustryColumn[] {
  return periods.flatMap((period, index) => {
    const columns: IndustryColumn[] = (["value", "percent"] as const).map((type) => ({
      key: `${period.key}-${type}`,
      type,
      period,
      label: columnLabel(type, period),
    }));
    const prevPeriod = periods[index - 1];
    if (period.kind === "fy" && prevPeriod?.kind === "fy") {
      columns.push({ key: `${period.key}-yoy`, type: "yoy", period, prevPeriod, label: columnLabel("yoy", period) });
    }
    return columns;
  });
}

/**
 * Roll accounts up by industry against a fixed row order, so an industry with
 * nothing this period still gets its zero row, as the source sheet keeps its full
 * taxonomy every year. N/A always trails, whatever position its first account
 * fell in. An account's industry is matched to the taxonomy without regard to case
 * or spacing, and the row carries the taxonomy's spelling.
 */
export function summarizeByIndustry(
  accounts: readonly IndustryAccount[],
  knownIndustries: readonly string[],
): IndustrySummary {
  const byIndustry = new Map<string, IndustryRow>();
  const rowFor = (industry: string): IndustryRow => {
    const key = industryKey(industry);
    const held = byIndustry.get(key) ?? { industry: industry.trim(), arr: 0, accounts: 0 };
    byIndustry.set(key, held);
    return held;
  };

  distinctIndustries(knownIndustries).forEach(rowFor);
  for (const account of accounts) {
    const row = rowFor(String(account.naicsIndustry ?? "").trim() || UNSPECIFIED_INDUSTRY);
    row.arr += safeNumber(account.arrGrandTotal);
    row.accounts += 1;
  }

  const unspecifiedKey = industryKey(UNSPECIFIED_INDUSTRY);
  const unspecified = byIndustry.get(unspecifiedKey) ?? { industry: UNSPECIFIED_INDUSTRY, arr: 0, accounts: 0 };
  byIndustry.delete(unspecifiedKey);
  const rows = [...byIndustry.values(), unspecified];
  return {
    rows,
    total: rows.reduce((sum, row) => ({ arr: sum.arr + row.arr, accounts: sum.accounts + row.accounts }), { arr: 0, accounts: 0 }),
  };
}

export interface IndustrySort {
  /** An `IndustryColumn.key`. */
  key: string;
  direction: "desc" | "asc";
}

export interface IndustryCell {
  text: string;
  /**
   * What the cell holds as a number, for the export: dollars or a count, and a
   * fraction for a percentage. A dash where the period is unavailable, as on the
   * screen, and null where the cell is legitimately blank. The screen shows
   * dollars in thousands; Excel and CSV keep the exact figure.
   */
  value: number | string | null;
}

export interface IndustryTableModel {
  columns: IndustryColumn[];
  rows: { industry: string; cells: IndustryCell[] }[];
  total: IndustryCell[];
}

const measureOf = (view: IndustryView, figures: { arr: number; accounts: number }): number =>
  view === "arr" ? figures.arr : figures.accounts;

const NO_FIGURES = { arr: 0, accounts: 0 };

/**
 * The whole table: rows in the taxonomy's order (then any other industry found,
 * then N/A) unless sorted, a cell for every column, and the Total row.
 *
 * `summaries` is index-aligned with `periods`. An absent summary is a period that
 * failed or has not loaded: its cells are a dash and its YoY neighbours blank,
 * never zeros.
 */
export function industryTableModel(input: {
  periods: readonly TopLinePeriod[];
  summaries: readonly (IndustrySummary | undefined)[];
  taxonomy: readonly string[];
  view: IndustryView;
  sort: IndustrySort | null;
}): IndustryTableModel {
  const { periods, summaries, taxonomy, view, sort } = input;
  const columns = industryTableColumns(periods);
  const summaryOf = (period: TopLinePeriod) => summaries[periods.indexOf(period)];
  const figuresOf = (period: TopLinePeriod, industry: string) =>
    summaryOf(period)?.rows.find((row) => industryKey(row.industry) === industryKey(industry)) ?? NO_FIGURES;

  const found = summaries.flatMap((summary) => summary?.rows.map((row) => row.industry) ?? []);
  const industries = distinctIndustries([...taxonomy, ...found]).filter(
    (industry) => industryKey(industry) !== industryKey(UNSPECIFIED_INDUSTRY),
  );

  // The number a cell shows, null where it shows a dash or is blank.
  const numberOf = (column: IndustryColumn, figuresFor: (period: TopLinePeriod) => { arr: number; accounts: number } | undefined): number | null => {
    const current = figuresFor(column.period);
    if (!current) return null;
    const value = measureOf(view, current);
    if (column.type === "value") return value;
    if (column.type === "percent") {
      const total = measureOf(view, summaryOf(column.period)?.total ?? NO_FIGURES);
      return total > 0 ? (value / total) * 100 : 0;
    }
    const prior = column.prevPeriod ? figuresFor(column.prevPeriod) : undefined;
    return prior ? yearOverYear(value, measureOf(view, prior)) : null;
  };

  const cellOf = (column: IndustryColumn, number: number | null, isTotalPercent = false): IndustryCell => {
    if (column.type === "yoy") {
      return { text: number === null ? "" : formatYoy(number), value: number === null ? null : number / 100 };
    }
    if (number === null) return { text: UNAVAILABLE, value: UNAVAILABLE };
    if (column.type === "percent") {
      return { text: formatPercent(isTotalPercent ? 100 : number), value: (isTotalPercent ? 100 : number) / 100 };
    }
    return view === "arr"
      ? { text: formatArrThousands(number), value: number }
      : { text: formatCount(number), value: number };
  };

  const sortNumber = (industry: string, column: IndustryColumn) =>
    numberOf(column, (period) => (summaryOf(period) ? figuresOf(period, industry) : undefined));

  const sortColumn = sort ? columns.find((column) => column.key === sort.key) : undefined;
  let ordered = industries;
  if (sort && sortColumn) {
    const sign = sort.direction === "desc" ? -1 : 1;
    ordered = industries
      .map((industry) => ({ industry, value: sortNumber(industry, sortColumn) }))
      .sort((a, b) => {
        if (a.value === null && b.value === null) return 0;
        if (a.value === null) return 1;
        if (b.value === null) return -1;
        return (a.value - b.value) * sign;
      })
      .map((entry) => entry.industry);
  }

  const rowIndustries = [...ordered, UNSPECIFIED_INDUSTRY];
  return {
    columns,
    rows: rowIndustries.map((industry) => ({
      industry,
      cells: columns.map((column) => cellOf(column, sortNumber(industry, column))),
    })),
    total: columns.map((column) =>
      cellOf(
        column,
        numberOf(column, (period) => summaryOf(period)?.total),
        column.type === "percent" && measureOf(view, summaryOf(column.period)?.total ?? NO_FIGURES) > 0,
      ),
    ),
  };
}
