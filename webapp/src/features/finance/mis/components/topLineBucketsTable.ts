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


import { formatArrThousands, formatCount, formatPercent, formatYoy, yearOverYear } from "../util/misTopLineFigures";
import type { BucketPeriod, BucketView } from "./topLineBucketPeriods";
import {
  ARR_BANDS,
  ARR_CATEGORIES,
  MOESIF_BOOK,
  civilDateKey,
  moesifBooksNeeded,
  summarizeDealSize,
  type ArrCategory,
  type ArrFigure,
  type DealSizeAccount,
  type DealSizeSummary,
  type MeasureField,
} from "./topLineDealSize";

// ARR Customer Buckets' figures and tables. Every cell is built here as
// both the text the screen shows and the number an export writes, so the two
// cannot disagree. Sale Type and Customer Size only change what is read out of
// books already fetched.

export const ALL_CUSTOMER_SIZES = "All";

export type BucketValueMode = "absolute" | "percent";

export const BUCKET_VALUE_MODES: readonly { value: BucketValueMode; label: string }[] = [
  { value: "absolute", label: "Absolute" },
  { value: "percent", label: "% of total" },
];

export const UNAVAILABLE = "–";

const ACQUISITION_CATEGORIES: ReadonlySet<ArrCategory> = new Set(["New", "Acquired", "Expansion"]);

/** One summary per ARR Category. A category is absent when a book it needs did not load. */
export type PeriodSummaries = Partial<Record<ArrCategory, DealSizeSummary>>;

export interface BucketCell {
  text: string;
  /** Dollars or a count; a fraction for a percentage. Null when there is nothing to write, which is also the case for an unavailable cell (its text is the dash). */
  value: number | null;
}

export type BucketRowKind = "band" | "total" | "yoy" | "acv";

export interface BucketRow {
  label: string;
  kind: BucketRowKind;
  cells: BucketCell[];
}

export interface BucketSection {
  title: string;
  /** How a figure in this section is written to a file. */
  measure: "arr" | "count";
  rows: BucketRow[];
}

export interface BucketsTableModel {
  periods: BucketPeriod[];
  sections: BucketSection[];
}

type Books = Readonly<Record<string, readonly DealSizeAccount[] | undefined>>;

/**
 * Every category summarised for every period, from the books fetched. Exit reads
 * only the period's own book; every other category also needs the comparison book.
 */
export function summarizeBucketPeriods(input: {
  periods: readonly BucketPeriod[];
  books: Books;
  measureField: MeasureField;
}): PeriodSummaries[] {
  const { periods, books, measureField } = input;
  const moesifByDate = {
    [civilDateKey(MOESIF_BOOK.windowStart)]: books[civilDateKey(MOESIF_BOOK.windowStart)] ?? [],
    [civilDateKey(MOESIF_BOOK.windowEnd)]: books[civilDateKey(MOESIF_BOOK.windowEnd)] ?? [],
  };

  return periods.map((period) => {
    const columnStart = civilDateKey(period.comparedTo);
    const columnEnd = civilDateKey(period.asOf);
    const current = books[columnEnd];
    const prior = books[columnStart];
    // A period spanning the Moesif window needs both window books to split Acquired out of
    // New and Expansion. Until they load, or if one fails, those three are unavailable: a
    // dash, not figures that count the acquisition as organic growth.
    const windowBookMissing = moesifBooksNeeded(measureField, columnStart, columnEnd).some((key) => !books[key]);
    const summaries: PeriodSummaries = {};
    for (const category of ARR_CATEGORIES) {
      const isExit = category === "Exit";
      if (!current || (!isExit && !prior)) continue;
      if (windowBookMissing && ACQUISITION_CATEGORIES.has(category)) continue;
      summaries[category] = summarizeDealSize(current, isExit ? [] : (prior ?? []), {
        category,
        measureField,
        columnStart,
        columnEnd,
        moesifByDate,
      });
    }
    return summaries;
  });
}

const joinWords = (words: readonly string[]): string =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

/**
 * Which columns a failed book leaves without figures, and which categories in each:
 * a failed period-end book takes every category, a failed comparison book every
 * category but Exit, and a failed Moesif window book the acquisition split.
 */
export function unavailableByPeriod(input: {
  periods: readonly BucketPeriod[];
  failedBooks: ReadonlySet<string>;
  measureField: MeasureField;
}): { label: string; categories: ArrCategory[] }[] {
  const { periods, failedBooks, measureField } = input;
  return periods.flatMap((period) => {
    const columnStart = civilDateKey(period.comparedTo);
    const columnEnd = civilDateKey(period.asOf);
    const windowFailed = moesifBooksNeeded(measureField, columnStart, columnEnd).some((key) => failedBooks.has(key));
    const categories = ARR_CATEGORIES.filter((category) => {
      if (failedBooks.has(columnEnd)) return true;
      if (category !== "Exit" && failedBooks.has(columnStart)) return true;
      return windowFailed && ACQUISITION_CATEGORIES.has(category);
    });
    return categories.length > 0 ? [{ label: period.label, categories }] : [];
  });
}

/** One line naming each affected column and what is missing from it, e.g. "2025: New, Acquired and Expansion unavailable". */
export function unavailableNotice(columns: readonly { label: string; categories: readonly ArrCategory[] }[]): string {
  return `Data unavailable. ${columns
    .map(({ label, categories }) =>
      `${label}: ${categories.length === ARR_CATEGORIES.length ? "every category" : joinWords(categories)} unavailable`,
    )
    .join("; ")}.`;
}

const cellFor = (summary: DealSizeSummary, bandKey: string, customerSize: string): ArrFigure =>
  customerSize === ALL_CUSTOMER_SIZES ? summary.bandTotals[bandKey] : summary.cells[bandKey][customerSize];

const totalFor = (summary: DealSizeSummary, customerSize: string): ArrFigure =>
  customerSize === ALL_CUSTOMER_SIZES ? summary.total : summary.bucketTotals[customerSize];

const unavailable: BucketCell = { text: UNAVAILABLE, value: null };
const blank: BucketCell = { text: "", value: null };

/**
 * The tables of one ARR Category: ARR by contract size and the customers behind it,
 * each with a total, a year-over-year row, and the average ARR per customer under
 * the ARR total. A Reduction's ARR is negative by construction, so every figure
 * reads its size. A period whose book did not load shows a dash, never zeros.
 */
export function bucketsTableModel(input: {
  periods: readonly BucketPeriod[];
  summaries: readonly PeriodSummaries[];
  category: ArrCategory;
  customerSize: string;
  valueMode: BucketValueMode;
  view: BucketView;
}): BucketsTableModel {
  const { periods, summaries, category, customerSize, valueMode, view } = input;
  const sizeOf = (arr: number) => (category === "Reduction" ? Math.abs(arr) : arr);
  const summaryAt = (index: number) => summaries[index]?.[category];
  // Compared with the same period a year earlier: the column before in Annual, four back in Quarterly.
  const yoyLag = view === "quarterly" ? 4 : 1;

  const share = (part: number, whole: number): BucketCell => {
    const fraction = whole > 0 ? part / whole : 0;
    return { text: formatPercent(fraction * 100), value: fraction };
  };

  const column = (read: (summary: DealSizeSummary) => BucketCell): BucketCell[] =>
    periods.map((_, index) => {
      const summary = summaryAt(index);
      return summary ? read(summary) : unavailable;
    });

  const arrBand = (bandKey: string) =>
    column((summary) => {
      const arr = sizeOf(cellFor(summary, bandKey, customerSize).arr);
      if (valueMode === "percent") return share(arr, sizeOf(totalFor(summary, customerSize).arr));
      return { text: formatArrThousands(arr), value: arr };
    });

  const countBand = (bandKey: string) =>
    column((summary) => {
      const { customers } = cellFor(summary, bandKey, customerSize);
      if (valueMode === "percent") return share(customers, totalFor(summary, customerSize).customers);
      return { text: formatCount(customers), value: customers };
    });

  const total = (measure: "arr" | "count") =>
    column((summary) => {
      const figure = totalFor(summary, customerSize);
      const value = measure === "arr" ? sizeOf(figure.arr) : figure.customers;
      if (valueMode === "percent") return { text: formatPercent(100), value: 1 };
      return { text: measure === "arr" ? formatArrThousands(value) : formatCount(value), value };
    });

  const yoy = (read: (figure: ArrFigure) => number): BucketCell[] =>
    periods.map((_, index) => {
      const summary = summaryAt(index);
      const earlier = index >= yoyLag ? summaryAt(index - yoyLag) : undefined;
      if (!summary || !earlier) return blank;
      const change = yearOverYear(read(totalFor(summary, customerSize)), read(totalFor(earlier, customerSize)));
      return { text: formatYoy(change), value: change === null ? null : change / 100 };
    });

  const averageArr = column((summary) => {
    const figure = totalFor(summary, customerSize);
    if (figure.customers <= 0) return blank;
    const average = sizeOf(figure.arr) / figure.customers;
    return { text: formatArrThousands(average), value: average };
  });

  const bandRows = (read: (bandKey: string) => BucketCell[]): BucketRow[] =>
    ARR_BANDS.map((band) => ({ label: band.label, kind: "band", cells: read(band.key) }));

  return {
    periods: [...periods],
    sections: [
      {
        title: "ARR by contract size in $'000'",
        measure: "arr",
        rows: [
          ...bandRows(arrBand),
          { label: "Total", kind: "total", cells: total("arr") },
          { label: "YoY growth %", kind: "yoy", cells: yoy((figure) => sizeOf(figure.arr)) },
          { label: "Avg ARR per customer (ACV)", kind: "acv", cells: averageArr },
        ],
      },
      {
        title: "ARR Customer count",
        measure: "count",
        rows: [
          ...bandRows(countBand),
          { label: "Total", kind: "total", cells: total("count") },
          { label: "YoY growth %", kind: "yoy", cells: yoy((figure) => figure.customers) },
        ],
      },
    ],
  };
}

export interface NetArrMovement {
  newPlusExpansion: number;
  reductionPlusLost: number;
  net: number;
}

/** A Reduction is negative by construction; this is where its sign is flipped back, so Reduction + Lost sums two positive figures. */
export function summarizeArrBuckets(summaries: PeriodSummaries, customerSize: string): NetArrMovement {
  const arrOf = (category: ArrCategory) => {
    const summary = summaries[category];
    return summary ? totalFor(summary, customerSize).arr : 0;
  };
  const newPlusExpansion = arrOf("New") + arrOf("Expansion");
  const reductionPlusLost = Math.abs(arrOf("Reduction")) + arrOf("Lost");
  return { newPlusExpansion, reductionPlusLost, net: newPlusExpansion - reductionPlusLost };
}

export interface NetMovementModel {
  periods: BucketPeriod[];
  rows: { label: string; kind: "line" | "total"; cells: BucketCell[] }[];
}

/**
 * New + Expansion against Reduction + Lost, and the net between them, always in
 * dollars: a roll-up of two categories has no total to be a share of. The roll-up
 * needs every category, so one book missing blanks the period. It narrows to the
 * Customer Size like the tables above it.
 */
export function netMovementModel(
  periods: readonly BucketPeriod[],
  summaries: readonly PeriodSummaries[],
  customerSize: string,
): NetMovementModel {
  const movements = periods.map((_, index) => {
    const period = summaries[index];
    return period && ARR_CATEGORIES.every((category) => period[category]) ? summarizeArrBuckets(period, customerSize) : null;
  });
  const line = (label: string, kind: "line" | "total", read: (movement: NetArrMovement) => number) => ({
    label,
    kind,
    cells: movements.map((movement): BucketCell =>
      movement ? { text: formatArrThousands(read(movement)), value: read(movement) } : unavailable,
    ),
  });

  return {
    periods: [...periods],
    rows: [
      line("New + Expansion", "line", (movement) => movement.newPlusExpansion),
      line("Reduction + Lost", "line", (movement) => movement.reductionPlusLost),
      line("Net", "total", (movement) => movement.net),
    ],
  };
}

export interface RegionedAccount {
  salesRegions?: string | null;
  subRegion?: string | null;
}

/**
 * The sub regions seen under each sales region across the books given, so the Sub
 * Region menu can narrow to what a chosen Region actually has. Blanks and "N/A" are
 * not sub regions.
 */
export function subRegionsByRegion(books: readonly (readonly RegionedAccount[])[]): Map<string, string[]> {
  const seen = new Map<string, Set<string>>();
  for (const account of books.flat()) {
    const region = String(account.salesRegions ?? "").trim();
    const subRegion = String(account.subRegion ?? "").trim();
    if (!region || !subRegion || subRegion === "N/A") continue;
    if (!seen.has(region)) seen.set(region, new Set());
    seen.get(region)?.add(subRegion);
  }
  return new Map([...seen].map(([region, subRegions]) => [region, [...subRegions].sort()]));
}
