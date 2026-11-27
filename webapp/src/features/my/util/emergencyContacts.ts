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

// people-app's emergency contact rules (the emergencyContacts part of its
// personalInfoSchema). The backend enforces none of them — no cap on
// contacts, no lengths — so they hold only because every screen that edits
// contacts applies them: the profile card and onboarding.

import type { EmergencyContact } from "../api/types";
import { isPhoneNumber } from "./phoneNumber";

export const MAX_CONTACTS = 4;
// The database's columns (name VARCHAR(150), relationship VARCHAR(100)),
// decided 2026-11-27. The People App's Me page allowed 100 and 50 and its
// admin and onboarding forms 255 and 100 — so stored contacts can be longer
// than the first, and the second let through what the database refused.
export const NAME_MAX = 150;
export const RELATIONSHIP_MAX = 100;
/** The mobile and telephone columns hold 20 characters. */
export const PHONE_MAX = 20;

/** A contact as it is sent to the backend: trimmed, an empty telephone as null. */
export function toSavedContact(c: EmergencyContact): EmergencyContact {
  return {
    name: c.name.trim(),
    relationship: c.relationship.trim(),
    telephone: c.telephone && c.telephone.trim() !== "" ? c.telephone.trim() : null,
    mobile: c.mobile.trim(),
  };
}

export function rowIsIncomplete(c: EmergencyContact): boolean {
  return !c.name.trim() || !c.relationship.trim() || !c.mobile.trim();
}

// The telephone is optional: only a filled-in one is checked.
export function hasBadTelephone(c: EmergencyContact): boolean {
  const telephone = (c.telephone ?? "").trim();
  return telephone !== "" && !isPhoneNumber(telephone);
}

// The first thing stopping a save, or null when there is nothing. One at a
// time, in the order a person would fix them.
export function contactsProblem(rows: EmergencyContact[]): string | null {
  if (rows.length > MAX_CONTACTS) return `Remove contacts until there are ${MAX_CONTACTS} or fewer to save.`;
  if (rows.some(rowIsIncomplete)) return "Fill in every required field (name, relationship, mobile) to save.";
  if (rows.some((c) => !isPhoneNumber(c.mobile.trim()))) return "Invalid mobile number format";
  if (rows.some(hasBadTelephone)) return "Invalid telephone number format";
  if (rows.some((c) => c.name.trim().length > NAME_MAX)) return `Name must be at most ${NAME_MAX} characters`;
  if (rows.some((c) => c.relationship.trim().length > RELATIONSHIP_MAX))
    return `Relationship must be at most ${RELATIONSHIP_MAX} characters`;
  // The database's limits, which the People App didn't check — so these
  // failed there as a server error rather than a message.
  if (rows.some((c) => c.mobile.trim().length > PHONE_MAX)) return `Mobile must be at most ${PHONE_MAX} characters`;
  if (rows.some((c) => (c.telephone ?? "").trim().length > PHONE_MAX))
    return `Telephone must be at most ${PHONE_MAX} characters`;
  const mobiles = rows.map((c) => c.mobile.trim());
  if (new Set(mobiles).size !== mobiles.length) return "Each emergency contact needs a different mobile number";
  return null;
}

export type ContactField = "name" | "relationship" | "telephone" | "mobile";
export type ContactFieldProblems = Partial<Record<ContactField, string>>;

/**
 * Each contact's problems by field, in the People App's words, for showing
 * under the field — as One WSO2's forms do (decided 2026-11-27). Together
 * with contactListProblem they're exactly what contactsProblem stops a save
 * for, so nothing blocks a save unseen. A mobile a contact above already has
 * is the later one's to change.
 */
export function contactFieldProblems(rows: EmergencyContact[]): ContactFieldProblems[] {
  const mobilesAbove = new Set<string>();
  return rows.map((c) => {
    const p: ContactFieldProblems = {};
    const name = c.name.trim();
    const relationship = c.relationship.trim();
    const telephone = (c.telephone ?? "").trim();
    const mobile = c.mobile.trim();
    if (!name) p.name = "Name is required";
    else if (name.length > NAME_MAX) p.name = `Name must be at most ${NAME_MAX} characters`;
    if (!relationship) p.relationship = "Relationship is required";
    else if (relationship.length > RELATIONSHIP_MAX)
      p.relationship = `Relationship must be at most ${RELATIONSHIP_MAX} characters`;
    if (telephone && !isPhoneNumber(telephone)) p.telephone = "Invalid telephone number format";
    else if (telephone.length > PHONE_MAX) p.telephone = `Telephone must be at most ${PHONE_MAX} characters`;
    if (!mobile) p.mobile = "Mobile is required";
    else if (!isPhoneNumber(mobile)) p.mobile = "Invalid mobile number format";
    else if (mobile.length > PHONE_MAX) p.mobile = `Mobile must be at most ${PHONE_MAX} characters`;
    else if (mobilesAbove.has(mobile)) p.mobile = "Another contact already has this mobile number";
    if (mobile) mobilesAbove.add(mobile);
    return p;
  });
}

/** What's wrong with the list as a whole, rather than any one field: too many contacts. */
export function contactListProblem(rows: EmergencyContact[]): string | null {
  return rows.length > MAX_CONTACTS ? `Remove contacts until there are ${MAX_CONTACTS} or fewer to save.` : null;
}

/** A contact as a confirmation reads it: "Jane Perera (Mother) · 0771234567, 0112345678". */
export function describeContact(c: EmergencyContact): string {
  const saved = toSavedContact(c);
  const phones = [saved.mobile, saved.telephone].filter(Boolean).join(", ");
  return `${saved.name || "—"} (${saved.relationship || "—"})${phones ? ` · ${phones}` : ""}`;
}

/** A contact in an edit, known by the row it's in, so a renamed one is one change. */
export type ContactRow = EmergencyContact & { _id: string };

/**
 * What an edit does to the contacts, for an admin's "Confirm update": each one
 * changed, removed or added, before → after, and nothing for one left as it
 * was. Phone numbers are part of each, so a change to only a number is listed
 * — the People App named contacts by name and relationship alone, so such a
 * change confirmed an empty list.
 */
export function contactChangeRows(
  before: ContactRow[],
  after: ContactRow[],
): { label: string; from: string; to: string }[] {
  const same = (a: EmergencyContact, b: EmergencyContact) =>
    JSON.stringify(toSavedContact(a)) === JSON.stringify(toSavedContact(b));
  const rows: { label: string; from: string; to: string }[] = [];
  for (const old of before) {
    const now = after.find((c) => c._id === old._id);
    if (!now) rows.push({ label: "Removed", from: describeContact(old), to: "—" });
    else if (!same(old, now))
      rows.push({ label: `Changed: ${old.name.trim() || "—"}`, from: describeContact(old), to: describeContact(now) });
  }
  for (const added of after.filter((c) => !before.some((old) => old._id === c._id))) {
    rows.push({ label: "Added", from: "—", to: describeContact(added) });
  }
  return rows;
}
