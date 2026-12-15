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

/**
 * The instant a civil date ("2026-11-30") begins in this browser's time zone, `dayOffset` days on. It is built with
 * `setFullYear`, because `new Date(y, m, d)` reads a year below 100 as 19xx. Where the clocks go forward at midnight,
 * that day begins at 01:00, which `setHours` gives.
 */
function dayStart(civil: string, dayOffset = 0): Date {
  const [year, month, day] = civil.split("-").map(Number);
  const start = new Date(0);
  start.setFullYear(year, month - 1, day + dayOffset);
  start.setHours(0, 0, 0, 0);
  return start;
}

/**
 * A report's window as instants, from the start of the first day to the end of the last, both in the admin's own time
 * zone, so a day means the day they see. The end is the next day's own start, not the last day's start plus 24 hours,
 * which is off by an hour on a day the clocks change at midnight. The backend keeps orders placed at or after `from`
 * and before `to`.
 */
export function reportWindow(from: string, to: string): { readonly from: string; readonly to: string } {
  return { from: dayStart(from).toISOString(), to: dayStart(to, 1).toISOString() };
}

/** The most days a report covers. The backend takes a window of at most 366 days of 24 hours: a whole leap year. */
export const MAX_REPORT_DAYS = 366;

/**
 * Whether the window reportWindow makes of these days is one the backend takes. It measures the instants the page
 * sends, as the backend does, so the two agree even on a window that crosses a clock change.
 */
export function withinReportLimit(from: string, to: string): boolean {
  const window = reportWindow(from, to);
  return Date.parse(window.to) - Date.parse(window.from) <= MAX_REPORT_DAYS * 24 * 60 * 60 * 1000;
}

/** The first day of the month a civil date is in. */
export function monthStart(civil: string): string {
  return `${civil.slice(0, 8)}01`;
}
