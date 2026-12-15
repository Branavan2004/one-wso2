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

import type { UrlViewCodec } from "@hooks/useUrlViewState";
import type {
  RewardsApprover,
  RewardsAuditAction,
  RewardsAuditEntry,
  RewardsCatalogKind,
} from "@features/rewards/api/rewardsTypes";
import { categoryIconLabel } from "@features/rewards/util/categoryIcons";
import { isCatalogSlug } from "@features/rewards/util/catalogView";
import type { AuditFilter } from "../rewardsAdminItems";
import { approverOptionLabel } from "./catalogTree";

const KINDS: readonly RewardsCatalogKind[] = ["CATEGORY", "SUBCATEGORY", "ACTIVITY"];

/**
 * The History's filter, as its address holds it: `?entityType=ACTIVITY&entityId=fire-marshal`. The two go together:
 * a kind outside the three, an id that is not a catalog slug, or either one alone reads as no filter, so the
 * screen never asks the backend for something it would refuse, and never names an item it is not showing.
 */
export const auditFilterCodec: UrlViewCodec<AuditFilter> = {
  parse(search) {
    const params = new URLSearchParams(search);
    const entityType = KINDS.find((kind) => kind === params.get("entityType"));
    const entityId = params.get("entityId");
    return entityType && isCatalogSlug(entityId) ? { entityType, entityId } : {};
  },
  serialize({ entityType, entityId }) {
    if (!entityType || !entityId) return "";
    return new URLSearchParams({ entityType, entityId }).toString();
  },
};

const ACTIONS: Readonly<Record<RewardsAuditAction, string>> = {
  created: "Created",
  updated: "Edited",
  moved_up: "Moved up",
  moved_down: "Moved down",
  retired: "Retired",
  restored: "Restored",
  deleted: "Deleted",
};

/** What a change did, in the History's words: an update reads "Edited". */
export function actionLabel(action: RewardsAuditAction): string {
  return ACTIONS[action];
}

/** The name on a side of a change, or undefined when the side is absent or holds no name. */
function nameIn(side: RewardsAuditEntry["before"]): string | undefined {
  const name = side?.name;
  return typeof name === "string" && name !== "" ? name : undefined;
}

/** What the item was called: its name after the change, else before it (a delete), else its id. */
export function auditItemName(entry: RewardsAuditEntry): string {
  return nameIn(entry.after) ?? nameIn(entry.before) ?? entry.entityId;
}

/**
 * A field's key as a label: "maxPerYear" and "max_per_year" both read "Max per year". Lower-case words with the
 * first capital.
 */
export function fieldLabel(key: string): string {
  const words = key
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What the form (and the tree) calls each field an item's change can carry, by its key as the backend spells it. */
const FIELD_LABELS: Readonly<Record<string, string>> = {
  name: "Name",
  caption: "Caption",
  icon: "Icon",
  hint: "Hint",
  coins: "Coins",
  maxPerYear: "Yearly limit",
  limitText: "Limit wording",
  approver: "Approver",
  hackathon: "Hackathon activity",
  active: "Active",
  sortOrder: "Place",
};

/** A key in camelCase, whichever way it was spelled: "max_per_year" and "maxPerYear" are the same key. */
function camelKey(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, next: string) => next.toUpperCase());
}

/**
 * A field's label as the form that edits it says it: "Yearly limit", "Limit wording", "Hackathon activity". A person
 * who has just used the form reads the same words in the History. A key it does not know (a field of a newer backend)
 * falls back to {@link fieldLabel}, so it never depends on the key's spelling either.
 */
export function auditFieldLabel(key: string): string {
  const known = camelKey(key);
  return Object.hasOwn(FIELD_LABELS, known) ? FIELD_LABELS[known] : fieldLabel(key);
}

/** Whether a field holds no value: null, missing, or an empty string (a caption that was never written). */
const holdsNoValue = (value: unknown): boolean => value === null || value === undefined || value === "";

/**
 * A field's value as text: "none" for a field that holds no value (null, missing or an empty string), `"none"` in
 * quotes for the word itself, so the two never read alike, "on" and "off" for a flag, a number or a string as it
 * is, and anything else as JSON. The approver is worded as the form's Approver options word it, so "PEOPLE_OPS"
 * reads "People Operations", and a category's icon as the Icon picker words it: "Trophy", "Default" for none, and a
 * name the picker does not offer as it is.
 *
 * @param value - What the entry holds for the field
 * @param key - The field's key, for the fields that are worded by what they are
 */
export function valueText(value: unknown, key?: string): string {
  if (key !== undefined && camelKey(key) === "icon" && (holdsNoValue(value) || typeof value === "string")) {
    return categoryIconLabel(value as string | null | undefined);
  }
  if (holdsNoValue(value)) return "none";
  if (value === "none") return '"none"';
  if (typeof value === "boolean") return value ? "on" : "off";
  if (typeof value === "string" && key !== undefined && camelKey(key) === "approver") {
    return approverOptionLabel(value as RewardsApprover);
  }
  if (typeof value === "number" || typeof value === "string") return String(value);
  return JSON.stringify(value);
}

/** One field of an item that a change altered, as text. */
export interface AuditChange {
  readonly field: string;
  readonly before: string;
  readonly after: string;
}

/**
 * Whether a field holds the same value on both sides of a change, judged on the values themselves and not on their
 * text: an empty caption and the word "none" word alike, and are not the same. A field with no value (null, missing
 * or an empty string) is the same as another with none; a structure is the same when it writes the same.
 */
function sameValue(was: unknown, now: unknown): boolean {
  if (holdsNoValue(was) || holdsNoValue(now)) return holdsNoValue(was) && holdsNoValue(now);
  if (typeof was === "object" || typeof now === "object") return JSON.stringify(was) === JSON.stringify(now);
  return was === now;
}

/**
 * The fields a change altered. A create has no earlier state and a delete no later one, so they list none. The
 * item's own `active` and `sortOrder` are fields too, as the backend stores them: a retire shows "Active: on → off"
 * and a move shows the places. Fields come in the order the entry holds them, those of the later state first.
 */
export function auditChanges(entry: RewardsAuditEntry): AuditChange[] {
  const { before, after } = entry;
  if (!before || !after) return [];
  const keys = [...new Set([...Object.keys(after), ...Object.keys(before)])];
  return keys.flatMap((key) =>
    sameValue(before[key], after[key])
      ? []
      : [{ field: auditFieldLabel(key), before: valueText(before[key], key), after: valueText(after[key], key) }],
  );
}
