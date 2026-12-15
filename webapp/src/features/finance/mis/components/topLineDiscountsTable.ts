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


import { formatArrThousands, formatYoy, safeNumber, yearOverYear } from "../util/misTopLineFigures";
import {
  groupSections,
  sumSections,
  type DiscountFigures,
  type DiscountPeriod,
  type DiscountSummary,
  type SectionKey,
} from "./topLineDiscounts";

// The Discounts Provided table, built once as text and number so the screen and the
// export cannot disagree. Ported from the MIS app's `DiscountsProvided`.

export interface DiscountColumn {
  key: string;
  label: string;
  kind: "period" | "yoy";
}

/** Whether a change is good news. More bookings is; more discount is not. */
export type DiscountTone = "up" | "down" | null;

export interface DiscountCell {
  text: string;
  /** Dollars; a fraction for a percentage; the dash the screen shows when there is no base. Null when there is nothing to write. */
  value: number | string | null;
  tone: DiscountTone;
}

export type DiscountRowKey = "totalBookings" | "discount" | "bookingsAfterDiscount" | "percent";

export interface DiscountRow {
  key: DiscountRowKey;
  label: string;
  cells: DiscountCell[];
}

export interface DiscountBlock {
  key: string;
  label: string;
  nested: boolean;
  /** Set when the heading can be clicked to unfold its parts. */
  foldable: boolean;
  expanded: boolean;
  rows: DiscountRow[];
}

export interface DiscountsTableModel {
  columns: DiscountColumn[];
  blocks: DiscountBlock[];
}

const MONEY_ROWS = [
  { key: "totalBookings", label: "Total bookings" },
  { key: "discount", label: "Discount" },
  { key: "bookingsAfterDiscount", label: "Bookings aft dis" },
] as const;

const UNAVAILABLE = "–";

const shortYear = (period: DiscountPeriod) => (/^\d{4}/.exec(period.label)?.[0] ?? "").slice(2);

/** Each closed financial year against the one before it. The year in progress has no full year to compare with. */
export function yoyPairsOf(periods: readonly DiscountPeriod[]): { prev: DiscountPeriod; curr: DiscountPeriod }[] {
  const closed = periods.filter((period) => period.kind !== "ytd");
  return closed.slice(1).map((curr, index) => ({ prev: closed[index], curr }));
}

const NO_CELL: DiscountCell = { text: "", value: null, tone: null };
const NO_BASE_CELL: DiscountCell = { text: UNAVAILABLE, value: UNAVAILABLE, tone: null };

export function discountsTableModel(input: {
  periods: readonly DiscountPeriod[];
  summary: DiscountSummary;
  sections: readonly { key: SectionKey; label: string }[];
  /** Which foldable groups are unfolded, by group id. */
  expandedGroups: Readonly<Record<string, boolean>>;
}): DiscountsTableModel {
  const { periods, summary, sections, expandedGroups } = input;
  const pairs = yoyPairsOf(periods);

  const columns: DiscountColumn[] = [
    ...periods.map((period) => ({ key: period.key, label: period.label, kind: "period" as const })),
    ...pairs.map(({ prev, curr }) => ({ key: `${prev.key}-${curr.key}`, label: `${shortYear(prev)}' vs ${shortYear(curr)}'`, kind: "yoy" as const })),
  ];

  const block = (key: string, label: string, figures: DiscountFigures[], nested: boolean, foldable: boolean, expanded: boolean): DiscountBlock => {
    const at = (periodKey: string) => figures.find((entry) => entry.period.key === periodKey);

    const moneyRows = MONEY_ROWS.map(({ key: rowKey, label: rowLabel }): DiscountRow => ({
      key: rowKey,
      label: rowLabel,
      cells: [
        ...periods.map((period): DiscountCell => {
          const value = at(period.key)?.[rowKey] ?? 0;
          return { text: formatArrThousands(value), value, tone: null };
        }),
        ...pairs.map(({ prev, curr }): DiscountCell => {
          const change = yearOverYear(at(curr.key)?.[rowKey] ?? 0, at(prev.key)?.[rowKey] ?? 0);
          if (change === null) return NO_CELL;
          const improved = rowKey === "discount" ? change <= 0 : change >= 0;
          return { text: formatYoy(change), value: change / 100, tone: improved ? "up" : "down" };
        }),
      ],
    }));

    const percentRow: DiscountRow = {
      key: "percent",
      label: "Discount %",
      cells: [
        ...periods.map((period): DiscountCell => {
          const entry = at(period.key);
          if (!entry || entry.totalBookings <= 0) return NO_BASE_CELL;
          const fraction = safeNumber(entry.discount) / entry.totalBookings;
          return { text: `${(fraction * 100).toFixed(1)}%`, value: fraction, tone: null };
        }),
        ...pairs.map(() => NO_CELL),
      ],
    };

    return { key, label, nested, foldable, expanded, rows: [...moneyRows, percentRow] };
  };

  const blocks = groupSections(sections).flatMap((group) => {
    // A group's figures are always the sum of the sections it holds.
    const expanded = group.foldable && Boolean(expandedGroups[group.key]);
    return [
      block(group.key, group.label, sumSections(summary, group.sections.map(({ key }) => key)), false, group.foldable, expanded),
      ...(expanded ? group.sections.map((section) => block(section.key, section.label, summary[section.key], true, false, false)) : []),
    ];
  });

  return { columns, blocks };
}
