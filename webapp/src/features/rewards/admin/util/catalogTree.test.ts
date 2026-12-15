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

import { describe, expect, it } from "vitest";
import { adminActivity, adminCatalog } from "@features/rewards/testing/fixtures";
import { CATALOG_COPY, CATALOG_IN_USE_RETIRED } from "./catalogForm";
import {
  addBlock,
  approverOptionLabel,
  catalogViewCodec,
  deleteBlock,
  kindLabel,
  itemNameOf,
  nodeOf,
  parentIdOf,
  parentKindOf,
  restoreBlock,
  retireBlock,
  siblingPlace,
  visibleCatalog,
  type CatalogNode,
} from "./catalogTree";

const [learning, workplace, tenure] = adminCatalog().categories;
const [certifications] = learning.subcategories;
const [safety] = workplace.subcategories;
const [fireMarshal, firstAid] = safety.activities;
const [certification] = certifications.activities;
const [anniversary] = tenure.subcategories[0].activities;

/** A node with nothing in the way of any action, for a case to change one fact of. */
const node = (overrides: Partial<CatalogNode> = {}): CatalogNode => ({
  kind: "ACTIVITY",
  id: "fire-marshal",
  name: "Fire marshal",
  version: 0,
  active: true,
  automatic: false,
  claimed: false,
  children: 0,
  activeChildren: 0,
  parentActive: true,
  ...overrides,
});

describe("catalogViewCodec", () => {
  it("reads retired=1 as Show retired", () => {
    expect(catalogViewCodec.parse("retired=1")).toEqual({ showRetired: true });
  });

  it("reads anything else, or nothing, as off", () => {
    expect(catalogViewCodec.parse("")).toEqual({ showRetired: false });
    expect(catalogViewCodec.parse("retired=0")).toEqual({ showRetired: false });
    expect(catalogViewCodec.parse("retired=true")).toEqual({ showRetired: false });
    expect(catalogViewCodec.parse("retired=")).toEqual({ showRetired: false });
    expect(catalogViewCodec.parse("other=1")).toEqual({ showRetired: false });
  });

  it("writes ?retired=1 only when on, so the default view is a bare address", () => {
    expect(catalogViewCodec.serialize({ showRetired: true })).toBe("retired=1");
    expect(catalogViewCodec.serialize({ showRetired: false })).toBe("");
  });
});

describe("nodeOf", () => {
  it("describes an activity with its own flags and no children", () => {
    expect(nodeOf("ACTIVITY", certification, true)).toEqual({
      kind: "ACTIVITY",
      id: "external-certification",
      name: "External certification passed (job-related)",
      version: 2,
      active: true,
      automatic: false,
      claimed: true,
      children: 0,
      activeChildren: 0,
      parentActive: true,
    });
  });

  it("carries an automatic activity's flag and a retired one's", () => {
    expect(nodeOf("ACTIVITY", anniversary, true)).toMatchObject({ automatic: true, active: true });
    expect(nodeOf("ACTIVITY", firstAid, true)).toMatchObject({ active: false, version: 1 });
  });

  it("counts a sub-category's activities, retired ones included, and the active ones among them", () => {
    expect(nodeOf("SUBCATEGORY", safety, true)).toMatchObject({ children: 2, activeChildren: 1 });
  });

  it("counts a category's sub-categories, retired ones included", () => {
    const withRetired = { ...learning, subcategories: [...learning.subcategories, { ...safety, active: false }] };
    expect(nodeOf("CATEGORY", withRetired, true)).toMatchObject({ children: 3, activeChildren: 2 });
  });

  it("is never claimed or automatic for a group, whatever it holds", () => {
    expect(nodeOf("CATEGORY", learning, true)).toMatchObject({ claimed: false, automatic: false });
    expect(nodeOf("SUBCATEGORY", certifications, true)).toMatchObject({ claimed: false, automatic: false });
  });

  it("says whether the parent is active", () => {
    expect(nodeOf("ACTIVITY", firstAid, false).parentActive).toBe(false);
    expect(nodeOf("ACTIVITY", firstAid, true).parentActive).toBe(true);
  });
});

describe("siblingPlace", () => {
  const sibs = (...flags: string[]) => flags.map((f, i) => ({ id: `s${i}`, active: f === "a" }));

  it("is the first and the last of an only child", () => {
    expect(siblingPlace(sibs("a"), "s0")).toEqual({ first: true, last: true });
  });

  it("marks the ends of active siblings", () => {
    const all = sibs("a", "a", "a");
    expect(siblingPlace(all, "s0")).toEqual({ first: true, last: false });
    expect(siblingPlace(all, "s1")).toEqual({ first: false, last: false });
    expect(siblingPlace(all, "s2")).toEqual({ first: false, last: true });
  });

  it("places an active item among the active siblings only: retired rows do not count", () => {
    const all = sibs("r", "a", "r", "a", "r");
    expect(siblingPlace(all, "s1")).toEqual({ first: true, last: false });
    expect(siblingPlace(all, "s3")).toEqual({ first: false, last: true });
  });

  it("makes an active item with only retired siblings its own first and last", () => {
    expect(siblingPlace(sibs("r", "a", "r"), "s1")).toEqual({ first: true, last: true });
  });

  it("places a retired item among all its siblings", () => {
    const all = sibs("a", "r", "a", "r");
    expect(siblingPlace(all, "s1")).toEqual({ first: false, last: false });
    expect(siblingPlace(all, "s3")).toEqual({ first: false, last: true });
    expect(siblingPlace(sibs("r", "a"), "s0")).toEqual({ first: true, last: false });
  });

  it("has nowhere to move an id that is not among them", () => {
    expect(siblingPlace(sibs("a", "a"), "gone")).toEqual({ first: true, last: true });
  });
});

describe("visibleCatalog", () => {
  const ids = (rows: readonly { node: CatalogNode }[]) => rows.map((r) => r.node.id);

  it("drops retired rows unless they are shown", () => {
    const rows = visibleCatalog(adminCatalog().categories, false);
    expect(ids(rows)).toEqual(["learning", "workplace", "tenure"]);
    expect(ids(rows[1].subcategories[0].activities)).toEqual(["fire-marshal"]);
  });

  it("shows retired rows, in their place, when they are asked for", () => {
    const rows = visibleCatalog(adminCatalog().categories, true);
    expect(ids(rows[1].subcategories[0].activities)).toEqual(["fire-marshal", "first-aid-refresher"]);
  });

  it("drops a retired sub-category and a retired category, and what is inside them", () => {
    const retiredSub = { ...certifications, active: false };
    const retiredCategory = { ...tenure, active: false };
    const categories = [
      { ...learning, subcategories: [retiredSub, learning.subcategories[1]] },
      workplace,
      retiredCategory,
    ];
    const hidden = visibleCatalog(categories, false);
    expect(ids(hidden)).toEqual(["learning", "workplace"]);
    expect(ids(hidden[0].subcategories)).toEqual(["hackathons"]);
    const shown = visibleCatalog(categories, true);
    expect(ids(shown)).toEqual(["learning", "workplace", "tenure"]);
    expect(ids(shown[0].subcategories)).toEqual(["certifications", "hackathons"]);
  });

  it("counts a parent's children from the whole tree, so hiding retired rows never lets one be deleted", () => {
    const rows = visibleCatalog(adminCatalog().categories, false);
    expect(rows[1].subcategories[0].node).toMatchObject({ children: 2, activeChildren: 1 });
    expect(deleteBlock(rows[1].subcategories[0].node)).toBe(CATALOG_COPY.has_children);
  });

  it("says whether each parent is active, so a retired parent blocks its children's Restore", () => {
    const retiredSub = { ...safety, active: false, activities: [{ ...fireMarshal, active: false }, firstAid] };
    const rows = visibleCatalog([{ ...workplace, subcategories: [retiredSub] }], true);
    const [activity] = rows[0].subcategories[0].activities;
    expect(rows[0].node.parentActive).toBe(true);
    expect(rows[0].subcategories[0].node.parentActive).toBe(true);
    expect(activity.node.parentActive).toBe(false);
    expect(restoreBlock(activity.node)).toBe(CATALOG_COPY.parent_retired);
  });

  it("gives each row its item and its place among the siblings it is moved among", () => {
    const rows = visibleCatalog(adminCatalog().categories, true);
    expect(rows.map((r) => r.place)).toEqual([
      { first: true, last: false },
      { first: false, last: false },
      { first: false, last: true },
    ]);
    expect(rows[0].category).toEqual(learning);
    const [fire, aid] = rows[1].subcategories[0].activities;
    expect(fire.activity).toEqual(fireMarshal);
    // The retired row after it does not count: Fire marshal is the last active one.
    expect(fire.place).toEqual({ first: true, last: true });
    // A retired row is placed among all its siblings, so the last of them is the last.
    expect(aid.place).toEqual({ first: false, last: true });
  });

  it("places a row the same with Show retired on or off", () => {
    const places = (showRetired: boolean) => visibleCatalog(adminCatalog().categories, showRetired)[1].subcategories[0]
      .activities[0].place;
    expect(places(false)).toEqual(places(true));
  });

  it("is empty for an empty catalog", () => {
    expect(visibleCatalog([], false)).toEqual([]);
  });

  it("keeps an active category that holds only retired sub-categories, empty while they are hidden", () => {
    const rows = visibleCatalog([{ ...learning, subcategories: [{ ...certifications, active: false }] }], false);
    expect(rows).toHaveLength(1);
    expect(rows[0].subcategories).toEqual([]);
    expect(rows[0].node).toMatchObject({ children: 1, activeChildren: 0 });
  });
});

describe("deleteBlock", () => {
  it("refuses a claimed activity with the in-use copy", () => {
    expect(deleteBlock(node({ claimed: true }))).toBe(CATALOG_COPY.in_use);
  });

  it("says of a claimed activity that is already retired that it stays retired, never to retire it", () => {
    expect(deleteBlock(node({ claimed: true, active: false }))).toBe(CATALOG_IN_USE_RETIRED);
    expect(CATALOG_IN_USE_RETIRED).toBe("People have claimed this activity, so it can't be deleted. It stays retired.");
    expect(CATALOG_IN_USE_RETIRED).not.toMatch(/retire it/i);
  });

  it("allows a never-claimed activity", () => {
    expect(deleteBlock(node())).toBeNull();
  });

  it("refuses a group with any child, a retired one included, with the children copy", () => {
    expect(deleteBlock(node({ kind: "SUBCATEGORY", children: 1, activeChildren: 0 }))).toBe(CATALOG_COPY.has_children);
    expect(deleteBlock(node({ kind: "CATEGORY", children: 3, activeChildren: 2 }))).toBe(CATALOG_COPY.has_children);
  });

  it("allows a group with no children at all", () => {
    expect(deleteBlock(node({ kind: "CATEGORY" }))).toBeNull();
  });

  it("says the activity was used before it says anything of children", () => {
    expect(deleteBlock(node({ claimed: true, children: 1 }))).toBe(CATALOG_COPY.in_use);
  });
});

describe("retireBlock", () => {
  it("refuses a parent with an active child", () => {
    expect(retireBlock(node({ kind: "SUBCATEGORY", children: 2, activeChildren: 1 }))).toBe(
      CATALOG_COPY.has_active_children,
    );
  });

  it("allows a parent whose children are all retired", () => {
    expect(retireBlock(node({ kind: "CATEGORY", children: 2, activeChildren: 0 }))).toBeNull();
  });

  it("allows an activity, claimed or not", () => {
    expect(retireBlock(node())).toBeNull();
    expect(retireBlock(node({ claimed: true }))).toBeNull();
  });
});

describe("restoreBlock", () => {
  it("refuses an item under a retired parent", () => {
    expect(restoreBlock(node({ active: false, parentActive: false }))).toBe(CATALOG_COPY.parent_retired);
  });

  it("allows an item under an active parent", () => {
    expect(restoreBlock(node({ active: false }))).toBeNull();
  });
});

describe("addBlock", () => {
  it("refuses an add under a retired parent", () => {
    expect(addBlock(node({ kind: "CATEGORY", active: false }))).toBe("Restore it to add anything to it.");
  });

  it("allows an add under an active parent", () => {
    expect(addBlock(node({ kind: "SUBCATEGORY" }))).toBeNull();
  });
});

describe("kindLabel", () => {
  it("names each kind", () => {
    expect(kindLabel("CATEGORY")).toBe("Category");
    expect(kindLabel("SUBCATEGORY")).toBe("Sub-category");
    expect(kindLabel("ACTIVITY")).toBe("Activity");
  });
});

describe("approverOptionLabel", () => {
  it("words a claimable approver as the form's Approver option does", () => {
    expect(approverOptionLabel("LEAD")).toBe("Lead");
    expect(approverOptionLabel("PEOPLE_OPS")).toBe("People Operations");
    expect(approverOptionLabel("HOUSE_OR_PEOPLE_OPS")).toBe("House organizer or People Operations");
    expect(approverOptionLabel("ORGANIZER")).toBe("Organizer");
    expect(approverOptionLabel("ORGANIZER_OR_PEOPLE_OPS")).toBe("Organizer or People Operations");
  });

  it("words the system's own approver as added automatically", () => {
    expect(approverOptionLabel("AUTOMATIC")).toBe("Added automatically");
    expect(adminActivity({ approver: "AUTOMATIC" }).approver).toBe("AUTOMATIC");
  });
});

describe("parentIdOf", () => {
  const { categories } = adminCatalog();

  it("is the sub-category of an activity and the category of a sub-category", () => {
    expect(parentIdOf(categories, "ACTIVITY", "fire-marshal")).toBe("safety");
    expect(parentIdOf(categories, "ACTIVITY", "work-anniversary")).toBe("anniversaries");
    expect(parentIdOf(categories, "SUBCATEGORY", "safety")).toBe("workplace");
    expect(parentIdOf(categories, "SUBCATEGORY", "certifications")).toBe("learning");
  });

  it("is undefined for a category, which has none, and for an item that is not in the tree", () => {
    expect(parentIdOf(categories, "CATEGORY", "learning")).toBeUndefined();
    expect(parentIdOf(categories, "ACTIVITY", "deleted-one")).toBeUndefined();
    expect(parentIdOf(categories, "SUBCATEGORY", "deleted-one")).toBeUndefined();
  });

  it("finds the parent of a retired item too", () => {
    expect(parentIdOf(categories, "ACTIVITY", "first-aid-refresher")).toBe("safety");
  });
});

describe("parentKindOf", () => {
  it("is the kind of the row an item sits in: a category for a sub-category, a sub-category for an activity", () => {
    expect(parentKindOf("SUBCATEGORY")).toBe("CATEGORY");
    expect(parentKindOf("ACTIVITY")).toBe("SUBCATEGORY");
  });

  it("is undefined for a category, which sits in no row", () => {
    expect(parentKindOf("CATEGORY")).toBeUndefined();
  });
});

describe("itemNameOf", () => {
  const { categories } = adminCatalog();

  it("is the name of the item of that kind and id, whatever its level", () => {
    expect(itemNameOf(categories, "CATEGORY", "learning")).toBe("Learning");
    expect(itemNameOf(categories, "SUBCATEGORY", "safety")).toBe("Safety");
    expect(itemNameOf(categories, "ACTIVITY", "fire-marshal")).toBe("Fire marshal");
    expect(itemNameOf(categories, "ACTIVITY", "work-anniversary")).toBe("Work anniversary");
  });

  it("finds a retired item too", () => {
    expect(itemNameOf(categories, "ACTIVITY", "first-aid-refresher")).toBe("First aid refresher");
  });

  it("is undefined for an item that is not in the tree, and for an id of another kind", () => {
    expect(itemNameOf(categories, "ACTIVITY", "deleted-one")).toBeUndefined();
    expect(itemNameOf(categories, "CATEGORY", "fire-marshal")).toBeUndefined();
    expect(itemNameOf(categories, "SUBCATEGORY", "learning")).toBeUndefined();
    expect(itemNameOf([], "CATEGORY", "learning")).toBeUndefined();
  });
});
