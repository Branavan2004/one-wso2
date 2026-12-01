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

// Column key → displayed cell text, for the report preview table.
//
// The canonical keys in reportColumns are a backend wire contract, not field
// names on Employee, so several don't line up with the row object:
//   epfNumber       → epf
//   location        → workLocation
//   jobRole         → designation
//   reportsTo       → managerName
//   leadEmail       → managerEmail
//   additionalManager → additionalManagerEmails
//   lengthOfService → derived, not stored
// This table is the single place that knows those mappings for the preview.
// (The CSV export never comes through here — the backend resolves the same
// keys server-side, which is why the two must stay in step.)

import { serviceLength } from "@features/my/api/derive";
import type { Employee } from "../api/peopleOpsTypes";
import { displayValue, formatReportDate } from "./reportFormat";

/** Column keys whose cells are dates. */
const DATE_KEYS = new Set([
  "startDate",
  "continuousServiceDate",
  "probationEndDate",
  "agreementEndDate",
  "resignationDate",
  "finalDayInOffice",
  "finalDayOfEmployment",
  "dateOfBirth",
]);

/** Preferred pixel width per column, so the table doesn't distribute evenly. */
export const COLUMN_WIDTHS: Record<string, number> = {
  employeeId: 120,
  firstName: 120,
  lastName: 120,
  gender: 90,
  workEmail: 220,
  epfNumber: 120,
  company: 140,
  location: 120,
  employmentType: 150,
  jobRole: 180,
  externalDesignation: 190,
  jobBand: 90,
  employeeStatus: 130,
  office: 110,
  businessUnit: 140,
  team: 130,
  subTeam: 130,
  unit: 110,
  house: 110,
  startDate: 120,
  continuousServiceDate: 170,
  lengthOfService: 165,
  probationEndDate: 140,
  agreementEndDate: 140,
  reportsTo: 160,
  leadEmail: 210,
  additionalManager: 230,
  resignationDate: 145,
  finalDayInOffice: 155,
  finalDayOfEmployment: 175,
  resignationReason: 190,
  leadershipGroups: 220,
  nicOrPassport: 140,
  dateOfBirth: 130,
  nationality: 130,
  personalEmail: 220,
  personalPhone: 150,
  residentNumber: 150,
  addressLine1: 220,
  addressLine2: 220,
  city: 120,
  stateOrProvince: 150,
  postalCode: 110,
  country: 130,
  emergencyContacts: 280,
};

/** Non-date, non-derived keys that read a differently-named Employee field. */
const FIELD_ALIASES: Record<string, keyof Employee> = {
  epfNumber: "epf",
  location: "workLocation",
  jobRole: "designation",
  reportsTo: "managerName",
  leadEmail: "managerEmail",
  additionalManager: "additionalManagerEmails",
};

/**
 * The text to render for `columnKey` of `row`. Always returns a string —
 * blanks become the "—" placeholder, so a cell is never empty by accident.
 *
 * `now` is injectable so length-of-service is testable without freezing time.
 */
export function cellText(row: Employee, columnKey: string, now?: Date): string {
  if (DATE_KEYS.has(columnKey)) {
    return formatReportDate(row[columnKey as keyof Employee] as string | null);
  }

  // The Me page's own calculation, so a person's tenure reads the same on
  // their profile, in this table and in the CSV: from the continuous service
  // date (else the start date), and — once the final day of employment has
  // come — up to and including that day. A final day still ahead caps
  // nothing; someone serving notice has served up to today.
  if (columnKey === "lengthOfService") {
    return serviceLength(row.continuousServiceDate ?? row.startDate, now, row.finalDayOfEmployment);
  }

  // The backend joins the names with bare commas; a space reads better.
  if (columnKey === "leadershipGroups") {
    const names = (row.leadershipGroups ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);
    return names.length > 0 ? names.join(", ") : displayValue(null);
  }

  const alias = FIELD_ALIASES[columnKey];
  if (alias) return displayValue(row[alias]);

  return displayValue(row[columnKey as keyof Employee]);
}
