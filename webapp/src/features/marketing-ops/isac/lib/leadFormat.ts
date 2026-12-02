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

// How ISAC shows a lead in a list, ported from its Leads page and list kit.

import type { IsacLeadRow } from "../api/isacTypes";

type NamedLead = Pick<IsacLeadRow, "id" | "email" | "first_name" | "last_name">;

/** Display name: the full name, else the email's local part, else the id. */
export function leadName(lead: NamedLead): string {
  return (
    [lead.first_name, lead.last_name].filter(Boolean).join(" ") ||
    (lead.email ? lead.email.split("@")[0] : "") ||
    `Lead #${lead.id}`
  );
}

/** Two-letter initials for the avatar. */
export function leadInitials(lead: NamedLead): string {
  const name = [lead.first_name, lead.last_name].filter(Boolean).join(" ") || lead.email || "?";
  const parts = name.replace(/@.*/, "").split(/[.\s_]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || name[0]?.toUpperCase() || "?";
}

// Some imports stored JSON null or Python None in city or state as literal text,
// which rendered as "null, Novosibirsk Oblast, Russia".
const NULLISH_TEXT = new Set(["", "null", "none", "nil", "undefined", "n/a", "-"]);

function hasLocationPart(part: string | null | undefined): part is string {
  return typeof part === "string" && !NULLISH_TEXT.has(part.trim().toLowerCase());
}

/** "SANTA CLARA" → "Santa Clara". Only all-capital words of four letters or more,
 * so "USA", "NY" and "McLean" are left alone. */
function smartCase(part: string): string {
  return part.replace(/\b([A-ZÀ-Þ]{4,})\b/g, (w) => w.charAt(0) + w.slice(1).toLowerCase());
}

/** "City, State, Country", skipping empty and placeholder parts. */
export function formatLocation(...parts: (string | null | undefined)[]): string {
  return parts.filter(hasLocationPart).map((p) => smartCase(p.trim())).join(", ");
}

/** The value as a link target, only when it is an http(s) URL. */
export function httpUrl(value: string | null | undefined): string | null {
  return value && /^https?:\/\//i.test(value.trim()) ? value.trim() : null;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// ISAC sends UTC without a zone ("2026-03-05T10:00:00") or a bare date ("2026-03-05").
function parseIsacDate(iso: string): Date {
  if (DATE_ONLY.test(iso)) return new Date(`${iso}T00:00:00Z`);
  return new Date(/(Z|[+-]\d\d:\d\d)$/.test(iso) ? iso : `${iso}Z`);
}

/** A bare date is shown as that calendar day wherever the reader is. */
export function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = parseIsacDate(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    dateStyle: "medium",
    ...(DATE_ONLY.test(iso) && { timeZone: "UTC" }),
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = parseIsacDate(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
