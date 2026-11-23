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

// The rules for recording a resignation — the People App's, which the
// backend enforces too: all three details, the final day not before the last
// day in office, and a reason of at most 300 characters that isn't blank.

import { formatProfileDate } from "@features/my/api/derive";
import { NO_VALUE, changedRows, type ChangeRow } from "./changeRows";

/** The People App's predefined reasons (config/constant.ts ResignationReasons). */
export const RESIGNATION_REASONS = [
  "Termination",
  "Internal Transition",
  "Personal Reasons",
  "Migration",
  "Joining another company - Local",
  "Joining another company - Overseas",
  "Higher Studies - Overseas",
  "Mismatch in Job role",
  "Higher Studies - Local",
  "Decided to leave during review",
  "Deceased",
  "Involuntary Resignation",
  "Moving to Part-time Consultancy",
  "Secondment",
  "Retirement",
] as const;

export const REASON_MAX_LENGTH = 300;

/**
 * A reason as it should be stored: trimmed, and spelt as the listed reason it
 * matches (ignoring case), so reports don't split one reason in two. Blank is
 * no reason at all.
 */
export function normalizeReason(raw: string | null | undefined): string | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  const listed = RESIGNATION_REASONS.find((r) => r.toLowerCase() === text.toLowerCase());
  return listed ?? text;
}

export interface ResignationDraft {
  finalDayInOffice: string;
  finalDayOfEmployment: string;
  reason: string;
}

export type ResignationProblems = Partial<Record<keyof ResignationDraft, string>>;

export const DATE_ORDER_MESSAGE = "Final day of employment cannot be before the last day in office";

/** What's wrong with a resignation, field by field; empty when it can be saved. */
export function resignationProblems(draft: ResignationDraft): ResignationProblems {
  const problems: ResignationProblems = {};
  if (!draft.finalDayInOffice) problems.finalDayInOffice = "Last day in office is required";
  if (!draft.finalDayOfEmployment) problems.finalDayOfEmployment = "Final day of employment is required";
  else if (draft.finalDayInOffice && draft.finalDayOfEmployment < draft.finalDayInOffice) {
    // YYYY-MM-DD compares correctly as text.
    problems.finalDayOfEmployment = DATE_ORDER_MESSAGE;
  }
  const reason = draft.reason.trim();
  if (!reason) problems.reason = "Resignation reason is required";
  else if (reason.length > REASON_MAX_LENGTH) {
    problems.reason = `Resignation reason must be at most ${REASON_MAX_LENGTH} characters`;
  }
  return problems;
}

/**
 * The problems to show now. Missing details wait until Save or Resign is
 * pressed; dates in the wrong order are said as soon as both are in.
 */
export function problemsToShow(problems: ResignationProblems, tried: boolean): ResignationProblems {
  if (tried) return problems;
  return problems.finalDayOfEmployment === DATE_ORDER_MESSAGE
    ? { finalDayOfEmployment: DATE_ORDER_MESSAGE }
    : {};
}

// ---- Changing a recorded resignation --------------------------------------

export interface ResignationRecord {
  finalDayInOffice: string | null;
  finalDayOfEmployment: string | null;
  resignationReason: string | null;
}

/** The fields as the backend takes them; only the ones that changed are set. */
export interface ResignationChanges {
  finalDayInOffice?: string;
  finalDayOfEmployment?: string;
  resignationReason?: string;
}

const day = (value: string | null) => (value ?? "").slice(0, 10);

/** The editor's starting point: the departure as it's recorded. */
export function draftFromRecord(record: ResignationRecord): ResignationDraft {
  return {
    finalDayInOffice: day(record.finalDayInOffice),
    finalDayOfEmployment: day(record.finalDayOfEmployment),
    reason: record.resignationReason ?? "",
  };
}

/**
 * What an edit changes. A reason retyped in another case or with extra
 * spaces is the same reason, so it isn't a change.
 */
export function resignationChanges(before: ResignationDraft, after: ResignationDraft): ResignationChanges {
  const changes: ResignationChanges = {};
  if (after.finalDayInOffice !== before.finalDayInOffice) changes.finalDayInOffice = after.finalDayInOffice;
  if (after.finalDayOfEmployment !== before.finalDayOfEmployment) {
    changes.finalDayOfEmployment = after.finalDayOfEmployment;
  }
  const reason = normalizeReason(after.reason) ?? "";
  if (reason !== (normalizeReason(before.reason) ?? "")) changes.resignationReason = reason;
  return changes;
}

/** The edit as the confirmation lists it, dates written as the record shows them. */
export function resignationChangeRows(before: ResignationDraft, after: ResignationDraft): ChangeRow[] {
  const date = (value: string) => formatProfileDate(value, NO_VALUE);
  const text = (value: string) => normalizeReason(value) ?? NO_VALUE;
  return changedRows([
    { label: "Last day in office", from: date(before.finalDayInOffice), to: date(after.finalDayInOffice) },
    {
      label: "Final day of employment",
      from: date(before.finalDayOfEmployment),
      to: date(after.finalDayOfEmployment),
    },
    { label: "Resignation reason", from: text(before.reason), to: text(after.reason) },
  ]);
}
