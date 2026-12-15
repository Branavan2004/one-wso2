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
  RewardsCatalog,
  RewardsCatalogActivity,
  RewardsCatalogCategory,
  RewardsCatalogSubcategory,
  RewardsMe,
} from "../api/rewardsTypes";

/** "coin" for exactly one, else "coins": "1 coin", "10 coins", "8–10 coins". Takes a number or a range. */
export function coinsLabel(amount: number | string): string {
  return `${amount} ${String(amount) === "1" ? "coin" : "coins"}`;
}

/** What `acts` pay: the one value ("10") or the lowest to the highest ("8–10"); empty for no activities. */
export function coinRange(acts: readonly RewardsCatalogActivity[]): string {
  if (acts.length === 0) return "";
  const coins = acts.map((a) => a.coins);
  const min = Math.min(...coins);
  const max = Math.max(...coins);
  return min === max ? String(min) : `${min}–${max}`;
}

/**
 * The yearly limit in words. `limitText`, when the backend sets one, replaces the wording. It reads only those two
 * fields, so the catalog manager's activities word their limit as the Activities list does.
 */
export function limitLabel(a: Pick<RewardsCatalogActivity, "limitText" | "maxPerYear">): string {
  if (a.limitText) return a.limitText;
  if (a.maxPerYear === null) return "No yearly limit";
  if (a.maxPerYear === 1) return "Once a year";
  if (a.maxPerYear === 2) return "Up to twice a year";
  return `Up to ${a.maxPerYear} times a year`;
}

const APPROVED_BY: Readonly<Record<Exclude<RewardsCatalogActivity["approver"], "AUTOMATIC">, string>> = {
  LEAD: "Approved by your lead",
  PEOPLE_OPS: "Approved by People Operations",
  HOUSE_OR_PEOPLE_OPS: "Approved by your House organizer or People Operations",
  ORGANIZER: "Approved by the organizer",
  ORGANIZER_OR_PEOPLE_OPS: "Approved by the organizer or People Operations",
};

/**
 * Who reviews an activity, as the Activities list words it. Nobody reviews an automatic activity: the system
 * adds it, so it reads "Added automatically".
 */
export function approverLabel(a: RewardsCatalogActivity): string {
  return a.approver === "AUTOMATIC" ? "Added automatically" : APPROVED_BY[a.approver];
}

const PEOPLE_OPS = "People Operations";

/**
 * Who will approve a claim for the activity, as the New Claim form shows it, from what HR says about the caller:
 * the lead by name, the House's organizer or People Operations (People Operations alone when HR names no House), the
 * organizer named in the form (People Operations when none is named), People Operations, or "Added automatically"
 * for an activity nobody reviews. When HR could not be read the line says who it asks for without naming anyone.
 *
 * @param a - The picked activity
 * @param me - The caller and what HR says about them
 * @param organizerNamed - Whether the form names an organizer; blank leaves the claim to People Operations
 */
export function approverLine(a: RewardsCatalogActivity, me: RewardsMe, organizerNamed = true): string {
  switch (a.approver) {
    case "LEAD":
      // A null `leadName` may be a lead HR does not name or a failed lookup, so then the line names no one.
      return me.hrAvailable && me.leadName ? `Your lead, ${me.leadName}` : "Your lead";
    case "HOUSE_OR_PEOPLE_OPS":
      if (!me.hrAvailable) return "Your House organizer or People Operations";
      return me.house?.name ? `The ${me.house.name} organizer or People Operations` : PEOPLE_OPS;
    case "ORGANIZER":
    case "ORGANIZER_OR_PEOPLE_OPS":
      return organizerNamed ? "The organizer you name below" : PEOPLE_OPS;
    case "PEOPLE_OPS":
      return PEOPLE_OPS;
    case "AUTOMATIC":
      return approverLabel(a);
  }
}

/** An activity with the category and sub-category it sits in. */
export interface FoundActivity {
  readonly category: RewardsCatalogCategory;
  readonly subcategory: RewardsCatalogSubcategory;
  readonly activity: RewardsCatalogActivity;
}

/** The activity with this id, wherever it sits; undefined when the catalog holds none. Automatic ones are found too. */
export function findActivity(catalog: RewardsCatalog, id: string): FoundActivity | undefined {
  for (const category of catalog.categories) {
    for (const subcategory of category.subcategories) {
      const activity = subcategory.activities.find((a) => a.id === id);
      if (activity) return { category, subcategory, activity };
    }
  }
  return undefined;
}

/**
 * The shelf as a claim can use it: without the automatic activities, and without any sub-category or category
 * they leave empty. Order is kept; the catalog itself is not changed.
 */
export function claimableCategories(catalog: RewardsCatalog): readonly RewardsCatalogCategory[] {
  return catalog.categories.flatMap((category) => {
    const subcategories = category.subcategories.flatMap((subcategory) => {
      const activities = subcategory.activities.filter((a) => !a.automatic);
      return activities.length > 0 ? [{ ...subcategory, activities }] : [];
    });
    return subcategories.length > 0 ? [{ ...category, subcategories }] : [];
  });
}

/** Every activity in `categories`, in the catalog's order; the automatic ones are not left out. */
export function activitiesIn(categories: readonly RewardsCatalogCategory[]): RewardsCatalogActivity[] {
  return categories.flatMap((c) => c.subcategories.flatMap((s) => s.activities));
}

/** What the Activities page shows, as its address holds it: slugs, empty for "the first category" and "All". */
export interface ActivitiesView {
  readonly category: string;
  readonly sub: string;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG = 64;

/**
 * Whether `value` is a catalog id (a slug of at most 64 characters), and so safe to put in a request, an address
 * or a list of options. The one slug check in Rewards: anything that reads an id from an address uses it.
 */
export function isCatalogSlug(value: string | null | undefined): value is string {
  return typeof value === "string" && value.length <= MAX_SLUG && SLUG.test(value);
}

const slugOf = (value: string | null): string => (isCatalogSlug(value) ? value : "");

/**
 * The Activities address: `?category=learning&sub=hackathons`. Anything that is not a slug reads as no selection.
 * Whether a slug names something in the catalog is decided against the catalog, by resolveSelection.
 */
export const activitiesViewCodec: UrlViewCodec<ActivitiesView> = {
  parse(search) {
    const params = new URLSearchParams(search);
    return { category: slugOf(params.get("category")), sub: slugOf(params.get("sub")) };
  },
  serialize(view) {
    const params = new URLSearchParams();
    if (view.category) params.set("category", view.category);
    if (view.sub) params.set("sub", view.sub);
    return params.toString();
  },
};

/** The selection a view stands for. `subcategory` is undefined for "All". */
export interface ActivitiesSelection {
  readonly category: RewardsCatalogCategory | undefined;
  readonly subcategory: RewardsCatalogSubcategory | undefined;
}

/**
 * Resolve a view against the shelf. A category the shelf lacks falls back to the first one, and a sub-category
 * its category lacks falls back to All, so a link that has gone stale shows the shelf rather than an error.
 */
export function resolveSelection(
  categories: readonly RewardsCatalogCategory[],
  view: ActivitiesView,
): ActivitiesSelection {
  const category = categories.find((c) => c.id === view.category) ?? categories[0];
  const subcategory = category?.subcategories.find((s) => s.id === view.sub);
  return { category, subcategory };
}
