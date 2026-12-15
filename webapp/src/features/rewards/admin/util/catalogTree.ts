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
  RewardsAdminActivity,
  RewardsAdminCategory,
  RewardsAdminSubcategory,
  RewardsApprover,
  RewardsCatalogKind,
} from "@features/rewards/api/rewardsTypes";
import { APPROVER_OPTIONS, CATALOG_COPY, CATALOG_IN_USE_RETIRED } from "./catalogForm";

/** The Catalog screen's view: whether retired items are listed. It is in the address as `?retired=1`. */
export interface CatalogView {
  readonly showRetired: boolean;
}

/** Only "1" turns Show retired on, and only on turns it into a query string: the default view is a bare address. */
export const catalogViewCodec: UrlViewCodec<CatalogView> = {
  parse(search) {
    return { showRetired: new URLSearchParams(search).get("retired") === "1" };
  },
  serialize(view) {
    return view.showRetired ? "retired=1" : "";
  },
};

/** Any item of the catalog, as its manager reads it. */
export type CatalogItem = RewardsAdminCategory | RewardsAdminSubcategory | RewardsAdminActivity;

/**
 * What a form dialog is opened for: a new category, a new sub-category (in a category) or a new activity (in a
 * sub-category), or the item to edit. An edit names no parent: an item never changes parent.
 */
export type FormTarget =
  | { readonly kind: "CATEGORY"; readonly item?: RewardsAdminCategory }
  | { readonly kind: "SUBCATEGORY"; readonly categoryId: string; readonly item?: undefined }
  | { readonly kind: "SUBCATEGORY"; readonly item: RewardsAdminSubcategory }
  | {
      readonly kind: "ACTIVITY";
      readonly subcategory: { readonly id: string; readonly name: string };
      readonly item?: RewardsAdminActivity;
    };

/**
 * The facts an action on an item is judged by, read once off the whole tree: the version a write names, whether
 * the item and its parent are active, and how many children it has (the ones retired included, which still block
 * a delete).
 */
export interface CatalogNode {
  readonly kind: RewardsCatalogKind;
  readonly id: string;
  readonly name: string;
  /** What a retire, a restore or a delete names. */
  readonly version: number;
  readonly active: boolean;
  /** An activity the system adds (tenure): only its History may be opened. Always false for a group. */
  readonly automatic: boolean;
  /** An activity a claim ever used. Always false for a group. */
  readonly claimed: boolean;
  /** Sub-categories of a category, or activities of a sub-category, retired ones included. */
  readonly children: number;
  /** How many of the children are active. */
  readonly activeChildren: number;
  /** Whether its category (or sub-category) is active. A category has none, so it reads true. */
  readonly parentActive: boolean;
}

/** The children an item holds, as far as a node needs to know them. */
function childrenOf(item: CatalogItem): readonly { readonly active: boolean }[] {
  if ("subcategories" in item) return item.subcategories;
  if ("activities" in item) return item.activities;
  return [];
}

/**
 * The node of an item. Read it off the item as the whole tree holds it: a tree with its retired rows left out would
 * count too few children, and a group holding only retired ones would read as empty and deletable.
 *
 * @param kind - What the item is
 * @param item - The item, with all its children
 * @param parentActive - Whether its parent is active (a category has no parent: pass true)
 */
export function nodeOf(kind: RewardsCatalogKind, item: CatalogItem, parentActive: boolean): CatalogNode {
  const children = childrenOf(item);
  return {
    kind,
    id: item.id,
    name: item.name,
    version: item.version,
    active: item.active,
    automatic: "automatic" in item && item.automatic,
    claimed: "claimed" in item && item.claimed,
    children: children.length,
    activeChildren: children.filter((child) => child.active).length,
    parentActive,
  };
}

/** Whether an item is the first and the last of those it can be moved among. */
export interface SiblingPlace {
  /** True when a move up has nowhere to go. */
  readonly first: boolean;
  /** True when a move down has nowhere to go. */
  readonly last: boolean;
}

/**
 * Where an item stands among its siblings, as the backend moves it. An active item swaps with the nearest active
 * sibling and passes the retired rows in its way, which keep their place: so it is first when no active sibling is
 * before it, and last when none is after it, retired siblings or not. A retired item swaps with its neighbour,
 * whatever that is, so it is placed among all of them. An item that is not among them has nowhere to go.
 *
 * @param siblings - Every sibling, the item and the retired ones included, in shelf order
 * @param id - The item
 */
export function siblingPlace(
  siblings: readonly { readonly id: string; readonly active: boolean }[],
  id: string,
): SiblingPlace {
  const self = siblings.find((s) => s.id === id);
  if (!self) return { first: true, last: true };
  const among = self.active ? siblings.filter((s) => s.active) : siblings;
  return { first: among[0].id === id, last: among[among.length - 1].id === id };
}

/** An activity on the screen: what it is, where it stands, and the item for the dialogs to edit. */
export interface ActivityRow {
  readonly node: CatalogNode;
  readonly place: SiblingPlace;
  readonly activity: RewardsAdminActivity;
}

/** A sub-category on the screen, with the activities shown in it. */
export interface SubcategoryRow {
  readonly node: CatalogNode;
  readonly place: SiblingPlace;
  readonly subcategory: RewardsAdminSubcategory;
  readonly activities: readonly ActivityRow[];
}

/** A category on the screen, with the sub-categories shown in it. */
export interface CategoryRow {
  readonly node: CatalogNode;
  readonly place: SiblingPlace;
  readonly category: RewardsAdminCategory;
  readonly subcategories: readonly SubcategoryRow[];
}

/**
 * What the tree shows: every row, or with retired ones dropped (a retired group takes what is inside it along).
 * Each row's node and place are read off the whole tree before anything is dropped, so what the menus allow does
 * not depend on whether retired rows are on screen: a group's children count the retired ones, and an active item's
 * place is among the active siblings either way.
 *
 * @param categories - The catalog as GET /admin/catalog answers, in shelf order
 * @param showRetired - Whether retired rows are listed
 */
export function visibleCatalog(categories: readonly RewardsAdminCategory[], showRetired: boolean): CategoryRow[] {
  const shown = <T extends { readonly active: boolean }>(items: readonly T[]): T[] =>
    showRetired ? [...items] : items.filter((item) => item.active);
  return shown(categories).map((category) => ({
    node: nodeOf("CATEGORY", category, true),
    place: siblingPlace(categories, category.id),
    category,
    subcategories: shown(category.subcategories).map((subcategory) => ({
      node: nodeOf("SUBCATEGORY", subcategory, category.active),
      place: siblingPlace(category.subcategories, subcategory.id),
      subcategory,
      activities: shown(subcategory.activities).map((activity) => ({
        node: nodeOf("ACTIVITY", activity, subcategory.active),
        place: siblingPlace(subcategory.activities, activity.id),
        activity,
      })),
    })),
  }));
}

/**
 * Why an item cannot be deleted, or null. An activity a claim used cannot (retire it instead, or when it is already
 * retired, it stays so); a category or sub-category can only when nothing is inside it, retired items included.
 */
export function deleteBlock(node: CatalogNode): string | null {
  if (node.claimed) return node.active ? CATALOG_COPY.in_use : CATALOG_IN_USE_RETIRED;
  return node.children > 0 ? CATALOG_COPY.has_children : null;
}

/** Why an item cannot be retired, or null: a category or sub-category with an active child cannot. */
export function retireBlock(node: CatalogNode): string | null {
  return node.activeChildren > 0 ? CATALOG_COPY.has_active_children : null;
}

/** Why an item cannot be restored, or null: not while its category or sub-category is retired. */
export function restoreBlock(node: CatalogNode): string | null {
  return node.parentActive ? null : CATALOG_COPY.parent_retired;
}

/** Why nothing can be added under a category or sub-category, or null: not while it is retired. */
export function addBlock(parent: CatalogNode): string | null {
  return parent.active ? null : "Restore it to add anything to it.";
}

/**
 * The id of the category or sub-category an item sits in, or undefined for a category (it has none) and for an item
 * that is not in the tree (one just deleted). It is where focus goes when the item's own row is gone.
 *
 * @param categories - The catalog as GET /admin/catalog answers
 * @param kind - What the item is
 * @param id - The item
 */
export function parentIdOf(
  categories: readonly RewardsAdminCategory[],
  kind: RewardsCatalogKind,
  id: string,
): string | undefined {
  if (kind === "SUBCATEGORY") return categories.find((c) => c.subcategories.some((s) => s.id === id))?.id;
  if (kind === "ACTIVITY") {
    return categories.flatMap((c) => c.subcategories).find((s) => s.activities.some((a) => a.id === id))?.id;
  }
  return undefined;
}

/**
 * The kind of the row an item sits in: a category for a sub-category, a sub-category for an activity, and none for a
 * category. With its id (see {@link parentIdOf}) it names the parent, as an id is unique only within a kind.
 *
 * @param kind - What the item is
 */
export function parentKindOf(kind: RewardsCatalogKind): RewardsCatalogKind | undefined {
  if (kind === "SUBCATEGORY") return "CATEGORY";
  if (kind === "ACTIVITY") return "SUBCATEGORY";
  return undefined;
}

/**
 * The name of the item of this kind and id in the tree, or undefined when it is not there (one that was deleted, or
 * an id of another kind). It names an item the History has no change for: a seeded item has none until it is edited.
 *
 * @param categories - The catalog as GET /admin/catalog answers
 * @param kind - What the item is
 * @param id - The item
 */
export function itemNameOf(
  categories: readonly RewardsAdminCategory[],
  kind: RewardsCatalogKind,
  id: string,
): string | undefined {
  const subcategories = categories.flatMap((c) => c.subcategories);
  const items: readonly CatalogItem[] =
    kind === "CATEGORY"
      ? categories
      : kind === "SUBCATEGORY"
        ? subcategories
        : subcategories.flatMap((s) => s.activities);
  return items.find((item) => item.id === id)?.name;
}

/** What a kind of item is called on screen. */
export function kindLabel(kind: RewardsCatalogKind): string {
  switch (kind) {
    case "CATEGORY":
      return "Category";
    case "SUBCATEGORY":
      return "Sub-category";
    case "ACTIVITY":
      return "Activity";
  }
}

/**
 * Who approves an activity, in the words of the form's Approver options ("Lead", "People Operations"). The
 * system's own approver is no option, so it reads "Added automatically".
 */
export function approverOptionLabel(approver: RewardsApprover): string {
  if (approver === "AUTOMATIC") return "Added automatically";
  return APPROVER_OPTIONS.find((option) => option.value === approver)?.label ?? approver;
}
