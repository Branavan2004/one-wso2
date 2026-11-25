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
export const NAME_MAX = 100;
export const RELATIONSHIP_MAX = 50;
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
