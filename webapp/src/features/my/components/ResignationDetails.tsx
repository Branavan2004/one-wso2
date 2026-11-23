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

import type { ReactNode } from "react";
import { Box, Card } from "@wso2/oxygen-ui";
import SectionHeader from "@features/people-ops/components/SectionHeader";
import type { Employee } from "../api/types";
import { display, formatProfileDate } from "../api/derive";
import FieldGrid, { type FieldDef } from "./FieldGrid";
import { withFieldHistory, type FieldHistoryRenderer } from "./fieldHistory";

// people-app's "Resignation Details" section: the three leaver details an
// admin sets — last day in office, final day of employment, reason.
//
// It appears only for a Marked leaver or someone who has Left, and only once
// at least one of the three is set: an active employee has no resignation
// record, so the section being there is itself the signal. Within a shown
// section a missing detail is a dash.
//
// resignationDate is deliberately left out, as people-app leaves it out: it is
// an auto-set timestamp of when the leaver record was created, not a date
// anyone chose, and beside these dates it reads as the day they resigned.
//
// Read-only here. People Ops' editor (EditableResignationDetails) wraps it,
// passing the edit control as `action` and its form as `children`.
const AUDIT_FIELDS: Record<string, string> = {
  "Last day in office": "final_day_in_office",
  "Final day of employment": "final_day_of_employment",
  "Resignation reason": "reason",
};

export default function ResignationDetails({
  employee,
  fieldHistory,
  action,
  keepWhenEmpty = false,
  children,
}: {
  employee?: Employee;
  /** Each detail's history control, on someone else's record; absent on your own. */
  fieldHistory?: FieldHistoryRenderer;
  /** A control in the card's top-right corner — the editor's Edit. */
  action?: ReactNode;
  /** Shown with every detail empty: for an editor, the only way back in. */
  keepWhenEmpty?: boolean;
  /** Shown in place of the details — the editor's form. */
  children?: ReactNode;
}) {
  const status = (employee?.employeeStatus ?? "").trim().toLowerCase();
  if (!employee || (status !== "marked leaver" && status !== "left")) return null;

  const { finalDayInOffice, finalDayOfEmployment, resignationReason } = employee;
  if (!finalDayInOffice && !finalDayOfEmployment && !resignationReason && !keepWhenEmpty) return null;

  const fields: FieldDef[] = [
    { label: "Last day in office", value: <DateWithCountdown date={finalDayInOffice} /> },
    { label: "Final day of employment", value: <DateWithCountdown date={finalDayOfEmployment} /> },
    // A reason may be free text rather than one of the predefined options, so
    // it gets the wider column to wrap in.
    { label: "Resignation reason", value: display(resignationReason), span: 2 },
  ];

  return (
    <>
      <SectionHeader>Resignation details</SectionHeader>
      <Card variant="outlined" sx={{ p: 2, position: "relative" }}>
        {action && <Box sx={{ position: "absolute", top: 8, right: 8, zIndex: 1 }}>{action}</Box>}
        {children ?? <FieldGrid fields={withFieldHistory(fields, AUDIT_FIELDS, fieldHistory)} />}
      </Card>
    </>
  );
}

function DateWithCountdown({ date }: { date: string | null }) {
  const until = daysUntil(date);
  return (
    <>
      {formatProfileDate(date)}
      {until && (
        <Box component="span" sx={{ ml: 0.75, fontSize: 12.5, fontWeight: 400, color: "text.secondary" }}>
          {until}
        </Box>
      )}
    </>
  );
}

// people-app's formatDaysUntil: how far off a date-only value is, counted in
// calendar days in the viewer's own time zone. Null for a date that has
// passed — the date alone says all there is to say about it.
function daysUntil(iso: string | null, now: Date = new Date()): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!match) return null;
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Math.round, not floor: a calendar day that crosses a daylight-saving
  // change is 23 or 25 hours long.
  const days = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return null;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}
