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

import { HttpError } from "@api/http";
import { serverMessage } from "@api/errors";
import type {
  RewardsActivityInput,
  RewardsAdminActivity,
  RewardsCatalogKind,
  RewardsCategoryInput,
  RewardsClaimableApprover,
  RewardsSubcategoryInput,
} from "@features/rewards/api/rewardsTypes";
import { errorCodeOf, messageFor } from "@features/rewards/util/rewardsError";

/*
 * The rules of the catalog's fields, the backend's (its internal/catalog/fields.go, plan's call 18). The form
 * checks them before anything is sent and must never be stricter than the backend: a text is trimmed as the backend
 * trims it and counted in code points, as the backend counts runes. The backend stays the judge: the same rules
 * come back as a 400 with the codes worded below, which the dialogs show on the field.
 */

/** The longest name, in characters, of each kind of item. */
export const NAME_MAX: Readonly<Record<RewardsCatalogKind, number>> = {
  CATEGORY: 120,
  SUBCATEGORY: 120,
  ACTIVITY: 200,
};
/** The longest caption of a category. */
export const CAPTION_MAX = 200;
/** The longest hint of an activity. */
export const HINT_MAX = 300;
/** The longest limit wording of an activity. */
export const LIMIT_TEXT_MAX = 60;
/** The most coins an activity may pay (the least is 1). */
export const COINS_MAX = 10_000;
/** The highest yearly limit of an activity (the lowest is 1; blank is no limit). */
export const MAX_PER_YEAR_MAX = 127;

/** What the backend's `strings.TrimSpace` trims: Unicode's White_Space, which is not JavaScript's `trim()` set. */
const BLANK = /[\t-\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/;

/**
 * The text without the blanks at either end, as the backend trims it. JavaScript's own `trim()` differs at the
 * edges (it trims U+FEFF, which Go keeps, and keeps U+0085, which Go trims), and a form that trimmed differently
 * could refuse a text the backend accepts. Every blank is one UTF-16 unit, so a scan by unit is exact.
 */
export function trimBlanks(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && BLANK.test(text[start])) start++;
  while (end > start && BLANK.test(text[end - 1])) end--;
  return text.slice(start, end);
}

/** How many characters a text has once its blanks are trimmed, counting each code point once, as the backend does. */
export function charCount(text: string): number {
  return [...trimBlanks(text)].length;
}

/**
 * The words of the refusals that do not depend on the kind of item: for a field, as the form says it before
 * anything is sent and as the backend's 400 codes show it afterwards; for the rest, the 409 codes the Catalog
 * screen says in its own words. `version_conflict` is not here: the server's message says it. `name_too_long` is
 * not either: its number is the kind's ({@link nameTooLongCopy}).
 */
export const CATALOG_COPY = {
  name_required: "Enter a name.",
  caption_too_long: "Keep the caption to 200 characters or fewer.",
  hint_too_long: "Keep the hint to 300 characters or fewer.",
  limit_text_too_long: "Keep the limit wording to 60 characters or fewer.",
  coins_out_of_range: "Coins must be a whole number from 1 to 10,000.",
  max_per_year_out_of_range: "The yearly limit must be a whole number from 1 to 127, or blank for no limit.",
  approver_not_allowed: "Pick who approves claims for this activity.",
  icon_invalid: "Pick an icon from the list, or Default.",
  in_use: "Claims use this activity, so it can't be deleted. Retire it instead.",
  has_children: "Remove everything inside it first. Retired items count too.",
  has_active_children: "Retire everything inside it first.",
  parent_retired: "Its category or sub-category is retired. Restore that first.",
  automatic_activity: "Tenure activities are added automatically and can't be changed here.",
} as const satisfies Readonly<Record<string, string>>;

/**
 * Why a claimed activity that is already retired can't be deleted. {@link CATALOG_COPY}'s `in_use` tells a manager to
 * retire it instead, which is no advice for one that is retired: this says it stays so. The server refuses with
 * `in_use` for both, so the 409's own copy can't tell them apart; the menu can, as it knows the item.
 */
export const CATALOG_IN_USE_RETIRED = "People have claimed this activity, so it can't be deleted. It stays retired.";

/**
 * What every catalog screen says of a 404 on a write: the item (or the one it goes into) is gone. The backend's own
 * 404 is a generic router message with no code, so it is never shown: this is the catalog's one wording for it, in the
 * form dialogs, the confirm dialog and the page's alert for a move alike.
 */
export const CATALOG_GONE = "This item no longer exists. Someone may have deleted it.";

/** What the form says of a name that is too long: the number is the kind's. */
export function nameTooLongCopy(kind: RewardsCatalogKind): string {
  return `Keep the name to ${NAME_MAX[kind]} characters or fewer.`;
}

/** The problem with a name, or undefined: it must have a character after trimming and fit the kind's limit. */
function nameProblem(name: string, kind: RewardsCatalogKind): string | undefined {
  const length = charCount(name);
  if (length === 0) return CATALOG_COPY.name_required;
  return length > NAME_MAX[kind] ? nameTooLongCopy(kind) : undefined;
}

/** A whole number written in digits, with blanks around it allowed; undefined for anything else. */
function wholeNumber(text: string): number | undefined {
  const digits = trimBlanks(text);
  return /^\d+$/.test(digits) ? Number(digits) : undefined;
}

/** A category's fields as the form holds them. A sub-category has a name only. */
export interface GroupFormValues {
  readonly name: string;
  readonly caption: string;
  /** The icon picked: a name of the set, or null for Default. */
  readonly icon: string | null;
}

/**
 * What is wrong with a category's or a sub-category's form, field by field; empty when it passes. A sub-category
 * has no caption, so none is checked for one. The icon is not checked: the picker offers only the set and Default.
 */
export function checkGroupForm(
  kind: "CATEGORY" | "SUBCATEGORY",
  v: Pick<GroupFormValues, "name" | "caption">,
): Partial<Record<keyof GroupFormValues, string>> {
  const problems: Partial<Record<keyof GroupFormValues, string>> = {};
  const name = nameProblem(v.name, kind);
  if (name) problems.name = name;
  if (kind === "CATEGORY" && charCount(v.caption) > CAPTION_MAX) problems.caption = CATALOG_COPY.caption_too_long;
  return problems;
}

/**
 * What a create or an edit of a category sends: the trimmed name and caption, the caption empty when blank, and the
 * icon only when the picker has moved off the one the form opened on (null for a new category). A name sets it and
 * Default sends null, which clears it. Left where it opened, the icon is left out: a create makes none, and an edit
 * keeps the stored one, even a name the set lacks (which the picker shows as Default).
 *
 * @param v - The form's values
 * @param openedIcon - The icon the form opened on: the edited category's as the picker shows it (`knownCategoryIcon`),
 *   or null for a new category
 */
export function toCategoryInput(v: GroupFormValues, openedIcon: string | null): RewardsCategoryInput {
  const fields = { name: trimBlanks(v.name), caption: trimBlanks(v.caption) };
  return v.icon === openedIcon ? fields : { ...fields, icon: v.icon };
}

/** What a create or an edit of a sub-category sends: the trimmed name. */
export function toSubcategoryInput(v: GroupFormValues): RewardsSubcategoryInput {
  return { name: trimBlanks(v.name) };
}

/**
 * The activity's approvers a manager may pick, in the spec's order (§8) and words. AUTOMATIC is not one: the
 * system sets it (tenure) and the backend refuses it.
 */
export const APPROVER_OPTIONS: readonly { readonly value: RewardsClaimableApprover; readonly label: string }[] = [
  { value: "LEAD", label: "Lead" },
  { value: "PEOPLE_OPS", label: "People Operations" },
  { value: "HOUSE_OR_PEOPLE_OPS", label: "House organizer or People Operations" },
  { value: "ORGANIZER", label: "Organizer" },
  { value: "ORGANIZER_OR_PEOPLE_OPS", label: "Organizer or People Operations" },
];

/** An activity's fields as the form holds them: texts as typed, the numbers as text so "1.5" can be told so. */
export interface ActivityFormValues {
  readonly name: string;
  readonly hint: string;
  readonly coins: string;
  /** Blank for no yearly limit. */
  readonly maxPerYear: string;
  /** Blank for the default wording. */
  readonly limitText: string;
  /** "" until one is picked. */
  readonly approver: RewardsClaimableApprover | "";
  readonly hackathon: boolean;
}

/**
 * The form's starting values: an empty new activity (no approver picked: there is no default who approves), or
 * the fields of the activity being edited, with `null` as blank.
 */
export function activityFormValuesOf(a?: RewardsAdminActivity): ActivityFormValues {
  if (!a) {
    return { name: "", hint: "", coins: "", maxPerYear: "", limitText: "", approver: "", hackathon: false };
  }
  return {
    name: a.name,
    hint: a.hint ?? "",
    coins: String(a.coins),
    maxPerYear: a.maxPerYear === null ? "" : String(a.maxPerYear),
    limitText: a.limitText ?? "",
    // AUTOMATIC is no choice a manager has, so an activity that has it asks for one.
    approver: a.approver === "AUTOMATIC" ? "" : a.approver,
    hackathon: a.hackathon,
  };
}

/** What is wrong with an activity's form, field by field; empty when it passes. */
export function checkActivityForm(v: ActivityFormValues): Partial<Record<keyof ActivityFormValues, string>> {
  const problems: Partial<Record<keyof ActivityFormValues, string>> = {};
  const name = nameProblem(v.name, "ACTIVITY");
  if (name) problems.name = name;
  if (charCount(v.hint) > HINT_MAX) problems.hint = CATALOG_COPY.hint_too_long;
  const coins = wholeNumber(v.coins);
  if (coins === undefined || coins < 1 || coins > COINS_MAX) problems.coins = CATALOG_COPY.coins_out_of_range;
  if (trimBlanks(v.maxPerYear) !== "") {
    const perYear = wholeNumber(v.maxPerYear);
    if (perYear === undefined || perYear < 1 || perYear > MAX_PER_YEAR_MAX) {
      problems.maxPerYear = CATALOG_COPY.max_per_year_out_of_range;
    }
  }
  if (charCount(v.limitText) > LIMIT_TEXT_MAX) problems.limitText = CATALOG_COPY.limit_text_too_long;
  if (v.approver === "") problems.approver = CATALOG_COPY.approver_not_allowed;
  return problems;
}

/**
 * What a create or an edit of an activity sends: every field, the texts trimmed, a blank hint, limit wording or
 * yearly limit as `null`. It is for a form {@link checkActivityForm} passed: with no approver picked it throws,
 * and a number that is not one has no place here.
 */
export function toActivityInput(v: ActivityFormValues): RewardsActivityInput {
  if (v.approver === "") throw new Error("An activity needs an approver: check the form before building its input.");
  const hint = trimBlanks(v.hint);
  const limitText = trimBlanks(v.limitText);
  const perYear = trimBlanks(v.maxPerYear);
  return {
    name: trimBlanks(v.name),
    hint: hint === "" ? null : hint,
    coins: Number(trimBlanks(v.coins)),
    maxPerYear: perYear === "" ? null : Number(perYear),
    limitText: limitText === "" ? null : limitText,
    approver: v.approver,
    hackathon: v.hackathon,
  };
}

/** The field a refused value sits on, and the words for it. */
export interface CatalogFieldRefusal {
  readonly field: keyof ActivityFormValues | "caption" | "icon";
  readonly message: string;
}

/** The backend's field codes: the field each names, and the kinds of item that have that field. */
const FIELD_CODES = {
  name_required: { field: "name", kinds: ["CATEGORY", "SUBCATEGORY", "ACTIVITY"] },
  name_too_long: { field: "name", kinds: ["CATEGORY", "SUBCATEGORY", "ACTIVITY"] },
  caption_too_long: { field: "caption", kinds: ["CATEGORY"] },
  hint_too_long: { field: "hint", kinds: ["ACTIVITY"] },
  limit_text_too_long: { field: "limitText", kinds: ["ACTIVITY"] },
  coins_out_of_range: { field: "coins", kinds: ["ACTIVITY"] },
  max_per_year_out_of_range: { field: "maxPerYear", kinds: ["ACTIVITY"] },
  approver_not_allowed: { field: "approver", kinds: ["ACTIVITY"] },
  icon_invalid: { field: "icon", kinds: ["CATEGORY"] },
} as const satisfies Readonly<
  Record<string, { readonly field: CatalogFieldRefusal["field"]; readonly kinds: readonly RewardsCatalogKind[] }>
>;

/**
 * The field a backend field code (400 `coins_out_of_range`, …) belongs to, with the form's words for it. Undefined
 * for any other code, and for a field the kind of item does not have (a sub-category has no caption), so what is
 * undefined falls to the dialog's alert and is never lost.
 */
export function catalogFieldError(code: string | undefined, kind: RewardsCatalogKind): CatalogFieldRefusal | undefined {
  if (code === undefined || !Object.hasOwn(FIELD_CODES, code)) return undefined;
  const known = code as keyof typeof FIELD_CODES;
  const { field, kinds } = FIELD_CODES[known];
  if (!(kinds as readonly RewardsCatalogKind[]).includes(kind)) return undefined;
  return { field, message: known === "name_too_long" ? nameTooLongCopy(kind) : CATALOG_COPY[known] };
}

/** The field a failed save was refused on: a 400 with one of {@link catalogFieldError}'s codes. */
export function fieldRefusalOf(err: unknown, kind: RewardsCatalogKind): CatalogFieldRefusal | undefined {
  return err instanceof HttpError && err.status === 400 ? catalogFieldError(errorCodeOf(err), kind) : undefined;
}

/** Whether a failed write lost to another: a 409 `version_conflict`, the item having changed since it was read. */
export function isVersionConflict(err: unknown): boolean {
  return err instanceof HttpError && err.status === 409 && errorCodeOf(err) === "version_conflict";
}

/**
 * Whether a failed write found nothing: a 404, the item (or the one it goes into) having been deleted since it was
 * read. A catalog write means nothing else by it.
 */
export function isNotFound(err: unknown): boolean {
  return err instanceof HttpError && err.status === 404;
}

/**
 * What to tell a catalog manager about a refused write: {@link CATALOG_GONE} for any 404 (the backend's own words for
 * it are a generic router message, and carry no code), the form's own words for the codes in {@link CATALOG_COPY},
 * the server's own message for every other code (`version_conflict`, `catalog_busy`, a code of a newer backend), and
 * for a failure with no message, `messageFor`'s wording. `name_too_long` is the server's too: its number depends on
 * a kind this error does not carry, and the dialogs show it on the field.
 */
export function catalogMessageFor(err: unknown): string {
  if (isNotFound(err)) return CATALOG_GONE;
  const code = errorCodeOf(err);
  if (code !== undefined && Object.hasOwn(CATALOG_COPY, code)) return CATALOG_COPY[code as keyof typeof CATALOG_COPY];
  return serverMessage(err) ?? messageFor(err);
}
