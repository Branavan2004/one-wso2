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

import { differenceInMonths } from "date-fns";
import type {
  AccountType,
  Employee,
  EmployeePersonalInfo,
  UserInfo,
} from "./types";

// Small helpers for turning wire-format DTOs into what the profile UI
// actually renders. Kept next to the types so field-format quirks live in
// one place instead of being sprinkled across components.

export const DASH = "—";

// One shared label per Account Type — the card, the panel, and the
// edit/add dialog all name the same three types and previously each kept
// their own byte-identical copy of this map.
export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  SALARY: "Salary",
  CONSULTANCY: "Consultancy",
  REIMBURSEMENT: "Reimbursement",
};

export function display(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return DASH;
  const s = String(v).trim();
  return s.length === 0 ? DASH : s;
}

export function fullName(u: Pick<UserInfo | Employee, "firstName" | "lastName">): string {
  return `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || DASH;
}

export function initialsOf(u: Pick<UserInfo | Employee, "firstName" | "lastName">): string {
  const f = (u.firstName ?? "").trim();
  const l = (u.lastName ?? "").trim();
  return `${f[0] ?? ""}${l[0] ?? ""}`.toUpperCase() || "?";
}

// Parse a YYYY-MM-DD (or ISO datetime prefixed with YYYY-MM-DD) into its
// numeric components. Avoids `new Date("YYYY-MM-DD")`, which the spec
// requires to be parsed as UTC midnight — that shifts by a full day in
// negative TZ offsets, miscomputing month/birthday boundaries. Returns
// null if the input is missing or doesn't start with a well-formed date.
function parseDateOnly(v: string | null | undefined): { y: number; m: number; d: number } | null {
  if (!v) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m: m - 1, d }; // m is 0-indexed to match Date.getMonth()
}

// "5 years 4 months" — people-app's calculateServiceLength and
// formatServiceLength (src/utils/utils.ts), so both apps report the same
// figure. `now` is a param so tests can fix "today"; it falls back to the
// real one.
//
// Service stops on the employee's last day. Without `endDate` a leaver's
// tenure keeps growing after they have gone, so the same finished employment
// reports a different figure every time the page is opened — someone who left
// in 2019 reading as eight years in 2026.
//
// `endDate` is the final day of employment, and is ignored when absent or
// unparseable, which is the correct behaviour for a current employee. Once it
// has come, the final day itself counts as served. Until it comes, it caps
// nothing: someone leaving next month has served up to today.
export function serviceLength(
  startDate: string | null | undefined,
  now: Date = new Date(),
  endDate?: string | null,
): string {
  const start = parseDateOnly(startDate);
  if (!start) return DASH;

  // Local midnight, matching parseDateOnly's own components — constructing
  // from parts avoids the UTC shift that Date("YYYY-MM-DD") would introduce.
  //
  // Round-tripped because parseDateOnly only range-checks (d <= 31), so a
  // date like 2026-02-31 survives it and Date silently rolls it to 3 March —
  // capping tenure on a day that does not exist. A failed round-trip falls
  // back to `now`, same as any other unusable end date.
  const finalDay = parseDateOnly(endDate);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let asOf = now;
  if (finalDay) {
    const candidate = new Date(finalDay.y, finalDay.m, finalDay.d);
    if (
      candidate.getFullYear() === finalDay.y &&
      candidate.getMonth() === finalDay.m &&
      candidate.getDate() === finalDay.d &&
      candidate <= today
    ) {
      // Up to the end of the final day — the next morning — because that
      // day was worked. 1 Jan 2020 to 31 Dec 2022 is three years.
      asOf = new Date(finalDay.y, finalDay.m, finalDay.d + 1);
    }
  }

  // Whole months by date-fns' differenceInMonths, the People App's own count,
  // so the figure is the one People Ops knows on every date (decided
  // 2026-11-27) — month-ends included: someone who started on 31 January has
  // a month on 28 February, where counting calendar days said not until 1 March.
  //
  // A start after the date counted to — a future joiner, or a final day before
  // the start date in bad data — reads as the placeholder, not a tenure.
  const startDay = new Date(start.y, start.m, start.d);
  if (startDay > asOf) return DASH;
  const totalMonths = differenceInMonths(asOf, startDay);
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  // A zero unit is dropped: "3 years", not "3 years 0 months".
  if (years === 0 && months === 0) return "Less than 1 month";
  const y = `${years} ${years === 1 ? "year" : "years"}`;
  const m = `${months} ${months === 1 ? "month" : "months"}`;
  if (years === 0) return m;
  if (months === 0) return y;
  return `${y} ${m}`;
}

export function ageFromDob(dob: string | null | undefined, now: Date = new Date()): string {
  const b = parseDateOnly(dob);
  if (!b) return DASH;
  let age = now.getFullYear() - b.y;
  const m = now.getMonth() - b.m;
  if (m < 0 || (m === 0 && now.getDate() < b.d)) age -= 1;
  return age >= 0 ? String(age) : DASH;
}

// The backend's ISO YYYY-MM-DD, passed through with any trailing time
// trimmed. Kept for the non-People-App screens that show dates this way (PAR,
// Banking, promotion history). The People App's own screens show "6 Jan 2020"
// — use formatProfileDate there.
export function formatDate(v: string | null | undefined): string {
  if (!v) return DASH;
  return v.length > 10 ? v.slice(0, 10) : v;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "6 Jan 2020" — people-app's formatDate ("d MMM yyyy"), for the screens
 * ported from it: the profile, My Team, and the history timeline.
 *
 * Read off the string rather than through `new Date("YYYY-MM-DD")`, which is
 * UTC midnight and renders as the previous day in any negative offset. A date
 * that cannot exist ("2021-02-31") is the placeholder, not a date presented as
 * fact: Date rolls overflow forward instead of rejecting it, so the parts are
 * compared back after the round trip.
 */
export function formatProfileDate(raw: string | null | undefined, placeholder: string = DASH): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((raw ?? "").trim());
  if (!match) return placeholder;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const name = MONTHS[month - 1];
  if (!name) return placeholder;
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return placeholder;
  return `${day} ${name} ${year}`;
}

// Not every UI surface needs the whole EmployeePersonalInfo. This picks
// only the fields the emergency-contacts sub-grid renders.
export function emergencyContactList(p: EmployeePersonalInfo | undefined) {
  return p?.emergencyContacts ?? [];
}
