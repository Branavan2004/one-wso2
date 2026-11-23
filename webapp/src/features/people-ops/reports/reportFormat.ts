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

// Value formatting for the report preview table.
//
// People App does this with date-fns; One WSO2 doesn't carry that dependency
// (see features/finance/util/financeFormat for the same hand-rolled approach),
// so these are written against plain Date. Output strings are kept identical
// to People App's so a column reads the same in both apps.

/** Placeholder for any value the backend didn't supply. */
export const EMPTY_CELL = "—";

// Parse a strict YYYY-MM-DD (or the date half of an ISO datetime) as LOCAL
// midnight. `new Date("2026-01-15")` would parse as UTC midnight, which
// renders as the previous day for anyone west of Greenwich — a start date
// silently off by one. Constructing from parts avoids that entirely.
//
// Returns null for anything malformed or non-existent (2026-02-30), which
// every caller renders as EMPTY_CELL rather than "Invalid Date".
export function parseYmd(input: string | null | undefined): Date | null {
  if (!input) return null;
  // Anchored at both ends: the date may stand alone or be the start of an
  // ISO datetime, but nothing else may follow. An unanchored prefix match
  // would accept "2026-01-15invalid" as a valid date.
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(input);
  if (!match) return null;
  const [, y, mo, d] = match;
  const date = new Date(Number(y), Number(mo) - 1, Number(d));
  // Round-trip check — rejects real-looking but non-existent dates, which
  // the Date constructor would otherwise roll forward into the next month.
  if (
    date.getFullYear() !== Number(y) ||
    date.getMonth() !== Number(mo) - 1 ||
    date.getDate() !== Number(d)
  ) {
    return null;
  }
  return date;
}

// Spelled out rather than taken from toLocaleDateString: current Chrome's
// en-GB short form for September is "Sept", where People App writes "Sep".
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "15 Jan 2026" — matches People App's `d MMM yyyy` report format. */
export function formatReportDate(input: string | null | undefined): string {
  const date = parseYmd(input);
  if (!date) return EMPTY_CELL;
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** Any value → a display string, with the shared placeholder for blanks. */
export function displayValue(value: unknown): string {
  if (value === null || value === undefined) return EMPTY_CELL;
  const text = String(value).trim();
  return text === "" ? EMPTY_CELL : text;
}
