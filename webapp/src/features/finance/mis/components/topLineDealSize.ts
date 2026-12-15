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


import { toWireDate } from "../api/misRequestParts";
import { formatCivilDate, type MisCivilDate } from "../util/misPacificTime";
import { safeNumber } from "../util/misTopLineFigures";

// How a book of accounts is cut into ARR bands by customer size, for the ARR
// Customer Buckets and Deal Size VS Customer Size tabs.
//
// The ARR Category (Exit, New, Acquired, Expansion, Reduction, Lost) is not a field
// the service serves. It is a comparison between this period's ARR and a prior
// book's, so two books of accounts reproduce it here.

export interface DealSizeAccount {
  id?: string | number | null;
  employeeCount?: string | null;
  arrSoftwareTotal?: number | null;
  arrCloudTotal?: number | null;
  arrGrandTotal?: number | null;
  moesifBuTotal?: number | null;
}

export interface ArrFigure {
  arr: number;
  customers: number;
}

export interface DealSizeSummary {
  /** Band key, then employee bucket key. */
  cells: Record<string, Record<string, ArrFigure>>;
  bandTotals: Record<string, ArrFigure>;
  bucketTotals: Record<string, ArrFigure>;
  total: ArrFigure;
}

/** A day as `yyyy-MM-dd`, the form books are keyed by. */
export const civilDateKey = (date: MisCivilDate): string => toWireDate(formatCivilDate(date));

/**
 * The customer-size columns, in the sheet's order. The key of the seven real bands
 * is the raw `Employees__c` value.
 */
export const EMPLOYEE_BUCKETS = [
  { key: "unknown", label: "Unknown" },
  { key: "11-50", label: "11-50" },
  { key: "51-200", label: "51-200" },
  { key: "201-500", label: "201-500" },
  { key: "501-1000", label: "501-1000" },
  { key: "1001-5000", label: "1001-5000" },
  { key: "5001-10000", label: "5001-10000" },
  { key: "10001+", label: "10001+" },
] as const;

const KNOWN_EMPLOYEE_KEYS: ReadonlySet<string> = new Set(
  EMPLOYEE_BUCKETS.filter((bucket) => bucket.key !== "unknown").map((bucket) => bucket.key),
);

/** The ARR bands the sheet sorts contracts into, bounds in dollars. */
export const ARR_BANDS = [
  { key: "lt50k", label: "ARR: <$50K", min: 0, max: 50_000 },
  { key: "50to100k", label: "ARR: >$50k <$100K", min: 50_000, max: 100_000 },
  { key: "100to300k", label: "ARR: >$100k <$300K", min: 100_000, max: 300_000 },
  { key: "300kto1m", label: "ARR: >$300k <$1M", min: 300_000, max: 1_000_000 },
  { key: "gt1m", label: "ARR: >$1M", min: 1_000_000, max: Infinity },
] as const;

export const SALE_TYPE_OPTIONS = [
  { value: "ALL_SOFTWARE", label: "Software" },
  { value: "ALL_CLOUD", label: "Cloud" },
  { value: "ALL_BU", label: "Software + Cloud" },
] as const;

export type SaleTypeValue = (typeof SALE_TYPE_OPTIONS)[number]["value"];

/**
 * The service always returns all three ARR totals, so Sale Type is not part of the
 * request: it only picks which total is read.
 */
export const MEASURE_FIELD = {
  ALL_SOFTWARE: "arrSoftwareTotal",
  ALL_CLOUD: "arrCloudTotal",
  ALL_BU: "arrGrandTotal",
} as const satisfies Record<SaleTypeValue, keyof DealSizeAccount>;

export type MeasureField = (typeof MEASURE_FIELD)[SaleTypeValue];

export const ARR_CATEGORIES = ["Exit", "New", "Acquired", "Expansion", "Reduction", "Lost"] as const;

export type ArrCategory = (typeof ARR_CATEGORIES)[number];

/** The May 2025 Moesif book: its ARR is zero on the first day and positive on the last. */
export const MOESIF_BOOK = {
  windowStart: { year: 2025, month: 4, day: 1 },
  windowEnd: { year: 2025, month: 6, day: 30 },
} as const satisfies Record<string, MisCivilDate>;

const MOESIF_WINDOW_START_KEY = civilDateKey(MOESIF_BOOK.windowStart);
const MOESIF_WINDOW_END_KEY = civilDateKey(MOESIF_BOOK.windowEnd);

const SLICE_INCLUDES_MOESIF: ReadonlySet<MeasureField> = new Set(["arrCloudTotal", "arrGrandTotal"]);

/** The window's own book dates, other than the period's own two books, which a period spanning the window also needs. */
export function moesifBooksNeeded(
  measureField: MeasureField,
  columnStart: string,
  columnEnd: string,
): readonly string[] {
  if (!SLICE_INCLUDES_MOESIF.has(measureField)) return [];
  const lower = columnStart > MOESIF_WINDOW_START_KEY ? columnStart : MOESIF_WINDOW_START_KEY;
  const upper = columnEnd < MOESIF_WINDOW_END_KEY ? columnEnd : MOESIF_WINDOW_END_KEY;
  if (upper <= lower) return [];
  return [MOESIF_WINDOW_START_KEY, MOESIF_WINDOW_END_KEY].filter((key) => key !== columnStart && key !== columnEnd);
}

/** The customer-size column an account's employee count falls into. */
export function bucketForEmployeeCount(raw: string | null | undefined): string {
  const value = String(raw ?? "").trim();
  if (value === "5K-10K") return "5001-10000";
  return KNOWN_EMPLOYEE_KEYS.has(value) ? value : "unknown";
}

/**
 * The ARR band an amount falls into, by its size: a Reduction is negative by
 * construction and belongs in the band matching how large it is, while the figure
 * shown stays signed.
 */
export function bandForArr(amount: number): string {
  const size = Math.abs(amount);
  const band = ARR_BANDS.find((candidate) => size >= candidate.min && size < candidate.max);
  return (band ?? ARR_BANDS[ARR_BANDS.length - 1]).key;
}

interface SummarizeOptions {
  category: string;
  measureField: MeasureField;
  /** `yyyy-MM-dd` of the prior book and the book read. Both are needed to split Acquired out. */
  columnStart?: string;
  columnEnd?: string;
  /** The two Moesif window books, by `yyyy-MM-dd`. */
  moesifByDate?: Record<string, readonly DealSizeAccount[] | undefined>;
}

const byId = (accounts: readonly DealSizeAccount[]) =>
  new Map(accounts.filter((account) => account.id != null).map((account) => [account.id, account]));

const arrOf = (account: DealSizeAccount | undefined, field: MeasureField): number => safeNumber(account?.[field]);

const moesifTotalsByBook = new WeakMap<readonly DealSizeAccount[], Map<DealSizeAccount["id"], unknown>>();

/** Each account's Moesif total in one book, indexed once per book so a lookup does not scan it. The first row for an id wins. */
function moesifTotalsById(rows: readonly DealSizeAccount[]): Map<DealSizeAccount["id"], unknown> {
  let totals = moesifTotalsByBook.get(rows);
  if (!totals) {
    totals = new Map();
    for (const row of rows) if (!totals.has(row.id)) totals.set(row.id, row.moesifBuTotal);
    moesifTotalsByBook.set(rows, totals);
  }
  return totals;
}

/** How much of an account's gain this period is the Moesif book rather than organic. */
function acquiredArr(
  id: DealSizeAccount["id"],
  prior: number,
  current: number,
  { measureField, columnStart, columnEnd, moesifByDate = {} }: SummarizeOptions,
  currentById: Map<DealSizeAccount["id"], DealSizeAccount>,
  priorById: Map<DealSizeAccount["id"], DealSizeAccount>,
): number {
  if (!columnStart || !columnEnd || !SLICE_INCLUDES_MOESIF.has(measureField)) return 0;

  const moesifAt = (date: string): number => {
    if (date === columnStart) return safeNumber(priorById.get(id)?.moesifBuTotal);
    if (date === columnEnd) return safeNumber(currentById.get(id)?.moesifBuTotal);
    const rows = moesifByDate[date];
    return rows ? safeNumber(moesifTotalsById(rows).get(id)) : 0;
  };

  if (moesifAt(MOESIF_WINDOW_START_KEY) !== 0 || moesifAt(MOESIF_WINDOW_END_KEY) <= 0) return 0;

  const lower = columnStart > MOESIF_WINDOW_START_KEY ? columnStart : MOESIF_WINDOW_START_KEY;
  const upper = columnEnd < MOESIF_WINDOW_END_KEY ? columnEnd : MOESIF_WINDOW_END_KEY;
  if (upper <= lower) return 0;
  const candidate = moesifAt(upper) - moesifAt(lower);
  if (candidate <= 0) return 0;

  const room = prior <= 0 && current > 0 ? current : current > prior && prior > 0 ? current - prior : 0;
  return Math.min(candidate, room);
}

function amountFor(category: string, prior: number, current: number, acquired: number): number | null {
  switch (category) {
    case "New":
      return prior <= 0 && current > 0 && current - acquired > 0 ? current - acquired : null;
    case "Acquired":
      return acquired > 0 ? acquired : null;
    case "Expansion":
      return current > prior && prior > 0 && current - prior - acquired > 0 ? current - prior - acquired : null;
    case "Reduction":
      return current < prior && prior > 0 && current > 0 ? current - prior : null;
    case "Lost":
      return current <= 0 && prior > 0 ? prior : null;
    default:
      return current > 0 ? current : null;
  }
}

/**
 * Rolls two books up into the band by employee-bucket grid, reproducing the
 * service's own ARR Category rules. `current` is the measure on the book read and
 * `prior` the same measure on the book it compares to, each 0 when the account is
 * absent. An account with none of the chosen measure in either book is skipped, so
 * a Sale Type filter keeps the customer counts honest. A Lost account is not in
 * the current book, so its employee bucket is read from the prior one.
 */
export function summarizeDealSize(
  currentAccounts: readonly DealSizeAccount[],
  priorAccounts: readonly DealSizeAccount[],
  options: SummarizeOptions,
): DealSizeSummary {
  const currentById = byId(currentAccounts);
  const priorById = byId(priorAccounts);

  const empty = (): ArrFigure => ({ arr: 0, customers: 0 });
  const cells: DealSizeSummary["cells"] = {};
  const bandTotals: DealSizeSummary["bandTotals"] = {};
  const bucketTotals: DealSizeSummary["bucketTotals"] = {};
  for (const band of ARR_BANDS) {
    cells[band.key] = Object.fromEntries(EMPLOYEE_BUCKETS.map((bucket) => [bucket.key, empty()]));
    bandTotals[band.key] = empty();
  }
  for (const bucket of EMPLOYEE_BUCKETS) bucketTotals[bucket.key] = empty();
  const total = empty();

  for (const id of new Set([...currentById.keys(), ...priorById.keys()])) {
    const current = arrOf(currentById.get(id), options.measureField);
    const prior = arrOf(priorById.get(id), options.measureField);
    const acquired = acquiredArr(id, prior, current, options, currentById, priorById);
    const amount = amountFor(options.category, prior, current, acquired);
    if (amount === null) continue;

    const bucket = bucketForEmployeeCount((currentById.get(id) ?? priorById.get(id))?.employeeCount);
    const band = bandForArr(amount);
    for (const figure of [cells[band][bucket], bandTotals[band], bucketTotals[bucket], total]) {
      figure.arr += amount;
      figure.customers += 1;
    }
  }

  return { cells, bandTotals, bucketTotals, total };
}
