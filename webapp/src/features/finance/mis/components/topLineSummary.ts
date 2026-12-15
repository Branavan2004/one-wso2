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
import { formatCount, nounFor } from "../util/misTopLineFigures";
import { topLinePeriods } from "../util/misTopLinePeriods";
import { summarizeBucketPeriods } from "./topLineBucketsTable";
import { bucketPeriods, snapshotDatesFor, type BucketSnapshotDate, type BucketView } from "./topLineBucketPeriods";
import {
  ARR_BANDS,
  EMPLOYEE_BUCKETS,
  MEASURE_FIELD,
  civilDateKey,
  summarizeDealSize,
  type DealSizeAccount,
} from "./topLineDealSize";
import {
  BOOKING_SECTIONS,
  summarizeDiscountResponse,
  type DiscountPeriod,
  type DiscountYearRow,
} from "./topLineDiscounts";
import {
  SALES_MODEL,
  SALES_MODEL_COLUMNS,
  summarizeGeoSpread,
  type GeoAccount,
  type SalesModel,
} from "./topLineGeoSpread";
import { formatShortCompactUsd } from "./topLineGeoSpread";
import { UNSPECIFIED_INDUSTRY, summarizeByIndustry, type IndustryAccount } from "./topLineIndustryTable";
import { summarizeRegions, type TopLineRegionAccount } from "./topLineRegions";

// The figures on each Summary card, ported from the MIS app's `Summary` loaders. Every
// figure is one the card's own tab computes, read off the book of the most recently
// closed period (in Q1, the year just closed): no AI, and each traces back to a query
// the same way the other tabs' numbers do.

export type SummaryAccount = DealSizeAccount & GeoAccount & IndustryAccount & TopLineRegionAccount;

export interface SummaryPeriod {
  /** `2026 Q3` or `2026 FY`, the wording the other tabs use. */
  label: string;
  noun: "quarter" | "year";
  /** The ARR Customer Buckets view whose newest column is this period. */
  view: BucketView;
  asOf: MisCivilDate;
  comparedTo: MisCivilDate;
}

/** A row of a card's chart. `value` is a percent of the whole. */
export interface SummaryChartRow {
  label: string;
  value: number;
  /** Printed instead of the percent. */
  text?: string;
  /** The "All other" slice, drawn neutral. */
  muted?: boolean;
}

export interface SummaryChart {
  type: "bar" | "donut";
  title: string;
  rows: SummaryChartRow[];
}

/**
 * Read from the clock once for every card and link, so a load that straddles midnight
 * at a quarter end cannot show cards for two periods.
 */
export function summaryPeriod(today: MisCivilDate = pacificCivilDate()): SummaryPeriod {
  const view: BucketView = Math.ceil(today.month / 3) === 1 ? "annual" : "quarterly";
  const column = bucketPeriods(view, today).at(-1);
  const newest = topLinePeriods(1, today)[0];
  if (!column) throw new Error("A closed period always exists");
  return {
    label: newest.label,
    noun: view === "quarterly" ? "quarter" : "year",
    view,
    asOf: column.asOf,
    comparedTo: column.comparedTo,
  };
}

/** The days the period's cards read: its own, the one it compares to, and the Moesif window when it overlaps. */
export const summaryDates = (period: SummaryPeriod): BucketSnapshotDate[] =>
  snapshotDatesFor([{ key: period.label, label: period.label, asOf: period.asOf, comparedTo: period.comparedTo }]);

const shareOf = (part: number, whole: number): number => (whole > 0 ? (part / whole) * 100 : 0);
const percentOrNull = (part: number, whole: number): number | null => (whole > 0 ? (part / whole) * 100 : null);
const averageOrNull = (arr: number, customers: number): number | null => (customers > 0 ? arr / customers : null);

type ArrBandKey = (typeof ARR_BANDS)[number]["key"];
type EmployeeBucketKey = (typeof EMPLOYEE_BUCKETS)[number]["key"];

const LARGE_ACCOUNT_ARR = 100_000;
const LARGE_ACCOUNT_BANDS: readonly ArrBandKey[] = ARR_BANDS.filter((band) => band.min >= LARGE_ACCOUNT_ARR).map((band) => band.key);
const LARGE_EMPLOYEE_BUCKETS: readonly EmployeeBucketKey[] = ["5001-10000", "10001+"];

const BAND_SHORT_LABELS: Record<ArrBandKey, string> = {
  lt50k: "<$50K",
  "50to100k": "$50K–$100K",
  "100to300k": "$100K–$300K",
  "300kto1m": "$300K–$1M",
  gt1m: ">$1M",
};

const SALES_MODEL_SHORT_LABELS: Record<SalesModel, string> = {
  [SALES_MODEL.DIRECT_ONLY]: "100% Direct",
  [SALES_MODEL.MIXED]: "Direct + Partner",
  [SALES_MODEL.PARTNER_ONLY]: "100% Partner",
};

const measureField = MEASURE_FIELD.ALL_BU;

export function bucketsCard(
  current: readonly SummaryAccount[],
  prior: readonly SummaryAccount[],
  period: SummaryPeriod,
  moesifBooks: Readonly<Record<string, readonly SummaryAccount[] | undefined>>,
) {
  const exitCurrent = summarizeDealSize(current, [], { category: "Exit", measureField });
  const exitPrior = summarizeDealSize(prior, [], { category: "Exit", measureField });
  // The Buckets tab's own routine, so a window book still loading leaves New unavailable
  // (a dash) here as it does there, rather than counting an acquisition as organic growth.
  const [summaries] = summarizeBucketPeriods({
    periods: [{ key: period.label, label: period.label, asOf: period.asOf, comparedTo: period.comparedTo }],
    books: { ...moesifBooks, [civilDateKey(period.asOf)]: current, [civilDateKey(period.comparedTo)]: prior },
    measureField,
  });
  const added = summaries.New;
  const lost = summaries.Lost;

  const ge100kArr = LARGE_ACCOUNT_BANDS.reduce((sum, band) => sum + exitCurrent.bandTotals[band].arr, 0);

  return {
    ge100kShare: percentOrNull(ge100kArr, exitCurrent.total.arr),
    acvCurrent: averageOrNull(exitCurrent.total.arr, exitCurrent.total.customers),
    acvPrior: averageOrNull(exitPrior.total.arr, exitPrior.total.customers),
    newLogos: added ? added.total.customers : null,
    newAcv: added ? averageOrNull(added.total.arr, added.total.customers) : null,
    churn: lost ? percentOrNull(lost.total.customers, exitPrior.total.customers) : null,
    chart: {
      type: "bar",
      title: "Share of ARR by account size",
      rows: ARR_BANDS.map((band) => ({
        label: BAND_SHORT_LABELS[band.key],
        value: shareOf(exitCurrent.bandTotals[band.key].arr, exitCurrent.total.arr),
      })),
    } satisfies SummaryChart,
  };
}

export function dealSizeCard(accounts: readonly SummaryAccount[]) {
  const summary = summarizeDealSize(accounts, [], { category: "Exit", measureField });
  const bigArr = LARGE_EMPLOYEE_BUCKETS.reduce((sum, key) => sum + summary.bucketTotals[key].arr, 0);
  const bigCustomers = LARGE_EMPLOYEE_BUCKETS.reduce((sum, key) => sum + summary.bucketTotals[key].customers, 0);

  return {
    bigShare: percentOrNull(bigArr, summary.total.arr),
    bigCustomers,
    customerShare: percentOrNull(bigCustomers, summary.total.customers),
    chart: {
      type: "bar",
      title: "Share of ARR by customer employee count",
      rows: EMPLOYEE_BUCKETS.map((bucket) => ({
        key: bucket.key,
        label: bucket.label,
        value: shareOf(summary.bucketTotals[bucket.key].arr, summary.total.arr),
      }))
        .filter((row) => row.key !== "unknown" || row.value > 0)
        .map(({ label, value }) => ({ label, value })),
    } satisfies SummaryChart,
  };
}

const TOP_INDUSTRIES = 4;

export function industryCard(accounts: readonly SummaryAccount[]) {
  const { rows, total } = summarizeByIndustry(accounts, []);
  const top = rows
    .filter((row) => row.industry !== UNSPECIFIED_INDUSTRY)
    .sort((a, b) => b.arr - a.arr)
    .slice(0, TOP_INDUSTRIES);
  const topArr = top.reduce((sum, row) => sum + row.arr, 0);

  return {
    topShare: percentOrNull(topArr, total.arr),
    topIndustries: top.map((row) => ({ industry: row.industry, share: shareOf(row.arr, total.arr) })),
    chart: {
      type: "donut",
      title: "Share of ARR by industry",
      // With no ARR there is nothing to divide, and a lone "All other" would draw as a full ring.
      rows:
        total.arr > 0
          ? [
              ...top.map((row) => ({ label: row.industry, value: shareOf(row.arr, total.arr) })),
              { label: "All other", value: Math.max(0, 100 - shareOf(topArr, total.arr)), muted: true },
            ]
          : [],
    } satisfies SummaryChart,
  };
}

export function geoCard(accounts: readonly SummaryAccount[]) {
  const { byModel, total } = summarizeGeoSpread(accounts);
  const partnerOnly = byModel[SALES_MODEL.PARTNER_ONLY];
  return {
    countryCount: total.countries,
    partnerOnlyCountries: partnerOnly.countries,
    partnerOnlyShare: partnerOnly.share,
    chart: {
      type: "bar",
      title: "Share of ARR by sales model",
      rows: SALES_MODEL_COLUMNS.map(({ key }) => ({
        label: SALES_MODEL_SHORT_LABELS[key],
        value: byModel[key].share,
        text: `${byModel[key].share.toFixed(1)}% · ${formatCount(byModel[key].countries)} ${nounFor(byModel[key].countries, "country", "countries")}`,
      })),
    } satisfies SummaryChart,
  };
}

const TREEMAP_REGIONS_SHOWN = 5;

export function treemapsCard(accounts: readonly SummaryAccount[]) {
  const { regions } = summarizeRegions(accounts).arr;
  const shareIn = (code: string): number | null => regions.find((entry) => entry.region === code)?.share ?? null;
  const otherShare = regions.slice(TREEMAP_REGIONS_SHOWN).reduce((sum, entry) => sum + entry.share, 0);

  return {
    euShare: shareIn("EU"),
    naShare: shareIn("NA"),
    chart: {
      type: "bar",
      title: "Share of ARR by region",
      rows: [
        ...regions.slice(0, TREEMAP_REGIONS_SHOWN).map((entry) => ({ label: entry.region, value: entry.share })),
        ...(otherShare > 0 ? [{ label: "Other", value: otherShare }] : []),
      ],
    } satisfies SummaryChart,
  };
}

/** The latest closed financial year: Discounts Provided tracks bookings against the fiscal year and has no quarter periods. */
export const discountsPeriod = (periods: readonly DiscountPeriod[]): DiscountPeriod | undefined =>
  periods.filter((period) => period.kind === "fy").at(-1);

export function discountsCard(
  allRows: readonly DiscountYearRow[],
  firstSaleRows: readonly DiscountYearRow[],
  period: DiscountPeriod,
) {
  const across = (rows: readonly DiscountYearRow[], field: "totalBookings" | "discount" | "bookingsAfterDiscount") => {
    const summary = summarizeDiscountResponse([period], rows);
    return BOOKING_SECTIONS.reduce((sum, section) => sum + (summary[section.key][0]?.[field] ?? 0), 0);
  };

  const netBookings = across(allRows, "bookingsAfterDiscount");
  const totalBookings = across(allRows, "totalBookings");
  const discount = across(allRows, "discount");

  return {
    netBookings,
    avgDiscountRate: percentOrNull(discount, totalBookings),
    firstSaleRate: percentOrNull(across(firstSaleRows, "discount"), across(firstSaleRows, "totalBookings")),
    chart: {
      type: "donut",
      title: "Where list-price bookings went",
      rows: [
        { label: "Net bookings", amount: netBookings },
        { label: "Discounts given", amount: discount },
      ].map(({ label, amount }) => {
        const value = shareOf(amount, totalBookings);
        return { label, value, text: `${value.toFixed(1)}% · ${formatShortCompactUsd(amount)}` };
      }),
    } satisfies SummaryChart,
  };
}
