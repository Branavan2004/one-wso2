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


import { pacificCivilDate, type MisCivilDate } from "../util/misPacificTime";
import { safeNumber } from "../util/misTopLineFigures";
import { closedYearPeriods, type TopLinePeriodKind } from "../util/misTopLinePeriods";
import { civilDateKey } from "./topLineDealSize";
import { GLOBAL_REGION } from "./topLineRegionMenus";

// Discounts Provided: bookings, discount and net bookings per fiscal year and the
// year in progress. Ported from the MIS app's `discountsProvidedApi.js`.
//
// The service groups by each opportunity's placement year (its subscription start
// date, or its close date when it has none) and returns one row per year, so a single
// request covers every period shown. Figures can lag Salesforce by one sync run.

export const OPPORTUNITY_TYPE_OPTIONS = [
  { value: "all", label: "All" },
  { value: "First Sale", label: "First Sale" },
  { value: "Expansion", label: "Expansion" },
  { value: "Renewal", label: "Renewal" },
] as const;

/**
 * The service filters on the line item's type and returns only the sections that
 * choice can hold: Software and Cloud for Recurring, a single PSO total for
 * Non-Recurring.
 */
export const RECURRING_OPTIONS = [
  { value: "all", label: "All" },
  { value: "Recurring", label: "Recurring" },
  { value: "Non-Recurring", label: "Non-Recurring" },
] as const;

export const SALES_CHANNEL_OPTIONS = [
  { value: "all", label: "All" },
  { value: "Direct", label: "Direct" },
  { value: "Partner", label: "Partner" },
] as const;

/**
 * The sheet's three booking sections, in the order it stacks them. The service
 * assigns each line item by its type and classification the same way under every
 * filter. A line item with a blank classification is left out, so the sections can
 * sum to less than total closed-won bookings.
 */
export const BOOKING_SECTIONS = [
  { key: "software", label: "Software" },
  { key: "cloud", label: "Cloud" },
  { key: "pso", label: "PSO" },
] as const;

export type SectionKey = (typeof BOOKING_SECTIONS)[number]["key"];

/**
 * How the table stacks those sections. Software and Cloud are both recurring, so
 * they fold into one Software + Cloud section that shows their sum and unfolds to
 * each; PSO stands alone. A group id is never a section key, so one can never be
 * mistaken for a key into the summary.
 */
export const SECTION_GROUPS = [
  { key: "group-software-cloud", label: "Software + Cloud", parts: ["software", "cloud"] },
  { key: "group-pso", label: "PSO", parts: ["pso"] },
] as const satisfies readonly { key: string; label: string; parts: readonly SectionKey[] }[];

export interface DiscountSegment {
  totalBookings?: number;
  discount?: number;
  bookingsAfterDiscount?: number;
}

export interface DiscountYearRow extends Partial<Record<SectionKey, DiscountSegment>> {
  year: number;
}

export interface DiscountPeriod {
  key: string;
  label: string;
  kind?: TopLinePeriodKind | "ytd";
  asOf?: MisCivilDate;
}

export interface DiscountFigures {
  period: DiscountPeriod;
  totalBookings: number;
  discount: number;
  bookingsAfterDiscount: number;
}

export type DiscountSummary = Record<SectionKey, DiscountFigures[]>;

export interface DiscountFilters {
  opportunityType?: string;
  recurring?: string;
  salesChannel?: string;
  region?: string;
}

export interface DiscountSummaryRequest {
  startDate: string;
  endDate: string;
  opportunityTypes?: string[];
  recurring?: string;
  partnerType?: string;
  salesRegions?: string[];
}

export interface BookingSection {
  key: SectionKey;
  label: string;
}

export interface SectionGroup {
  key: string;
  label: string;
  foldable: boolean;
  sections: BookingSection[];
}

/**
 * The section groups for the sections the service returned, each with the sections
 * it holds. A group with none (Software + Cloud under Non-Recurring) is left out. A
 * group folds only when more than one of its sections came back, so it never unfolds
 * to a single copy of its own figures.
 */
export function groupSections(sections: readonly BookingSection[]): SectionGroup[] {
  return SECTION_GROUPS.map(({ key, label, parts }) => {
    const held = sections.filter((section) => (parts as readonly string[]).includes(section.key));
    return { key, label, foldable: held.length > 1, sections: held };
  }).filter((group) => group.sections.length > 0);
}

/** Per-period totals of several sections, in the same shape, so a group's figures render like a section's. */
export function sumSections(summary: Partial<DiscountSummary>, sectionKeys: readonly SectionKey[]): DiscountFigures[] {
  const totals = new Map<string, DiscountFigures>();
  for (const sectionKey of sectionKeys) {
    for (const entry of summary[sectionKey] ?? []) {
      const total = totals.get(entry.period.key) ?? {
        period: entry.period,
        totalBookings: 0,
        discount: 0,
        bookingsAfterDiscount: 0,
      };
      total.totalBookings += safeNumber(entry.totalBookings);
      total.discount += safeNumber(entry.discount);
      total.bookingsAfterDiscount += safeNumber(entry.bookingsAfterDiscount);
      totals.set(entry.period.key, total);
    }
  }
  return [...totals.values()];
}

/**
 * Three closed financial years plus the year in progress, oldest first, the last
 * labelled YTD: this sheet tracks bookings against the fiscal year, not the quarter
 * ladder the ARR views use. One clock reading covers every period, so the years and
 * the YTD entry cannot straddle midnight on 31 December.
 */
export function discountPeriods(today: MisCivilDate = pacificCivilDate()): DiscountPeriod[] {
  return [
    ...closedYearPeriods(3, today)
      .reverse()
      .map(({ key, label, kind, asOf }): DiscountPeriod => ({ key, label, kind, asOf })),
    { key: `${today.year}-YTD`, label: `${today.year} YTD`, kind: "ytd", asOf: today },
  ];
}

const periodYear = (period: DiscountPeriod): number | null => Number(/^\d{4}/.exec(period.label)?.[0]) || null;

/**
 * The request body: one window wide enough to cover every period (the service groups
 * by placement year, so one call returns every year), plus the four filters in the
 * wire's vocabulary. The window ends on the newest period's day, so the page shows
 * only bookings placed up to now, never ones whose subscription starts later.
 *
 * `Partner` is written `Channel`: the UI pairs Direct with Partner and the data pairs
 * Direct with Channel, and sending `Partner` as it is would silently match nothing.
 */
export function buildDiscountSummaryPayload(
  periods: readonly DiscountPeriod[],
  filters: DiscountFilters = {},
  today: MisCivilDate = pacificCivilDate(),
): DiscountSummaryRequest {
  const years = periods.map(periodYear).filter((year): year is number => year !== null);
  const oldestYear = years.length > 0 ? Math.min(...years) : today.year;
  const ends = periods.flatMap((period) => (period.asOf ? [civilDateKey(period.asOf)] : []));
  const endDate = ends.length > 0 ? ends.reduce((a, b) => (a > b ? a : b)) : civilDateKey(today);

  const { opportunityType, recurring, salesChannel, region } = filters;
  return {
    startDate: `${oldestYear - 1}-12-31`,
    endDate,
    ...(opportunityType && opportunityType !== "all" ? { opportunityTypes: [opportunityType] } : {}),
    ...(recurring && recurring !== "all" ? { recurring } : {}),
    ...(salesChannel && salesChannel !== "all" ? { partnerType: salesChannel === "Partner" ? "Channel" : salesChannel } : {}),
    ...(region && region !== GLOBAL_REGION ? { salesRegions: [region] } : {}),
  };
}

/**
 * Folds the service's per-year rows into a table per section, matching each period
 * to its placement year and defaulting a year or a section the service omitted to zeros.
 */
export function summarizeDiscountResponse(periods: readonly DiscountPeriod[], yearRows: readonly DiscountYearRow[]): DiscountSummary {
  const rowsByYear = new Map(yearRows.map((row) => [row.year, row]));
  const summary = {} as DiscountSummary;
  for (const { key } of BOOKING_SECTIONS) {
    summary[key] = periods.map((period) => {
      const year = periodYear(period);
      const segment = (year === null ? undefined : rowsByYear.get(year)?.[key]) ?? {};
      return {
        period,
        totalBookings: safeNumber(segment.totalBookings),
        discount: safeNumber(segment.discount),
        bookingsAfterDiscount: safeNumber(segment.bookingsAfterDiscount),
      };
    });
  }
  return summary;
}

/**
 * The booking sections the service returned, in table order. It sends only the
 * sections the Rec vs Non Rec choice can hold, so the table renders exactly these
 * rather than re-deriving the rule.
 */
export function sectionsInResponse(yearRows: readonly DiscountYearRow[] | null | undefined): BookingSection[] {
  const rows = Array.isArray(yearRows) ? yearRows : [];
  return BOOKING_SECTIONS.filter(({ key }) => rows.some((row) => row?.[key]));
}
