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
import type { FlightDeckRoute } from "../api/flightDeckTypes";
import { BLANK_PAGE_FORM, childrenUnder, createPagePayload, labelFromMenuItem, lastSegment, matchLabels, movedAddress, movePayload, moveProblems, moveTargets, pageRows, pathUnder, TOP_OF_MENU, updatePagePayload, validatePageForm } from "./pageAdmin";

const r = (routeId: number, path: string, menuItem: string, children: FlightDeckRoute[] = [], routeOrder = routeId): FlightDeckRoute => ({ routeId, path, menuItem, routeOrder, children, isRouteVisible: true });
const tree = [r(2, "/products", "Products", [r(4, "/products/api", "API Platform", [r(6, "/products/api/docs", "Docs")]), r(5, "/products/ob", "Open Banking")]), r(3, "/essential", "Essential")];

describe("pageRows", () => {
  it("lists every page, parents first, with its depth, parent and what is below it", () => {
    const rows = pageRows(tree);
    expect(rows.map((x) => [x.route.menuItem, x.depth, x.parentId, x.parentPath, x.descendants])).toEqual([
      ["Products", 0, 1, "", 3],
      ["API Platform", 1, 2, "/products", 1],
      ["Docs", 2, 4, "/products/api", 0],
      ["Open Banking", 1, 2, "/products", 0],
      ["Essential", 0, 1, "", 0],
    ]);
  });
  it("leaves out Home and anything without an address", () => {
    expect(pageRows([r(1, "/", "Home"), r(7, "x", "Odd"), r(8, "/real", "Real")]).map((x) => x.route.menuItem)).toEqual(["Real"]);
    expect(pageRows(undefined)).toEqual([]);
  });
});

describe("labelFromMenuItem", () => {
  it("makes the address part the way Flight Deck does when renaming", () => {
    expect(labelFromMenuItem("  Case  Studies ")).toBe("case-studies");
    expect(labelFromMenuItem("Q&A: 2026!")).toBe("qa-2026");
    expect(labelFromMenuItem("--Hello--World--")).toBe("hello-world");
    expect(labelFromMenuItem("***")).toBe("");
  });
  it("puts it under a parent", () => {
    expect(pathUnder("", "essential")).toBe("/essential");
    expect(pathUnder("/products", "api")).toBe("/products/api");
  });
});

describe("validatePageForm", () => {
  it("also refuses a name whose address a sibling already holds, even when the sibling's name differs", () => {
    const siblings = [r(4, "/products/api", "API Platform")];
    expect(validatePageForm({ ...BLANK_PAGE_FORM, menuItem: "API", title: "T" }, siblings).menuItem).toBe("A page with that name already exists here.");
    expect(validatePageForm({ ...BLANK_PAGE_FORM, menuItem: "APIs", title: "T" }, siblings).menuItem).toBeUndefined();
  });

  const ok = { ...BLANK_PAGE_FORM, menuItem: "Case Studies", title: "Case studies" };
  it("accepts a good form", () => expect(validatePageForm(ok, [])).toEqual({}));
  it("does not check a menu name again when it is left as it was, so an older page can still be edited", () => {
    const older = { ...ok, menuItem: "Sales & Marketing" };
    expect(validatePageForm(older, []).menuItem).toMatch(/letters, numbers, spaces and hyphens/);
    expect(validatePageForm(older, [], "Sales & Marketing")).toEqual({});
    expect(validatePageForm({ ...older, menuItem: "Sales & Ops" }, [], "Sales & Marketing").menuItem).toMatch(/letters, numbers/);
  });
  it("asks for the menu name and the title", () => {
    expect(validatePageForm(BLANK_PAGE_FORM, [])).toEqual({ menuItem: "Give it a menu name.", title: "Give it a title." });
  });
  it("keeps the menu name and title within Flight Deck's limits", () => {
    expect(validatePageForm({ ...ok, menuItem: "A" }, []).menuItem).toBe("Too short.");
    expect(validatePageForm({ ...ok, menuItem: "A".repeat(51) }, []).menuItem).toMatch(/under 50/);
    expect(validatePageForm({ ...ok, title: "T".repeat(51) }, []).title).toMatch(/under 50/);
  });
  it("only allows what can sit in an address", () => {
    expect(validatePageForm({ ...ok, menuItem: "Q&A" }, []).menuItem).toMatch(/letters, numbers, spaces and hyphens/);
    expect(validatePageForm({ ...ok, menuItem: "a/b" }, []).menuItem).toMatch(/letters/);
    expect(validatePageForm({ ...ok, menuItem: "Case-Studies 2" }, [])).toEqual({});
  });
  it("wants a description to be at least 4 characters when there is one", () => {
    expect(validatePageForm({ ...ok, description: "abc" }, []).description).toBe("Too short.");
    expect(validatePageForm({ ...ok, description: "abcd" }, [])).toEqual({});
  });
  it("refuses a name another page beside it already has, whatever the case or spacing", () => {
    expect(validatePageForm({ ...ok, menuItem: "essential" }, [r(3, "/essential", "Essential")]).menuItem).toBe("A page with that name already exists here.");
    expect(validatePageForm({ ...ok, menuItem: "Case  studies" }, [r(9, "/case-studies", "Case Studies")]).menuItem).toMatch(/already exists/);
  });
});

describe("the payloads", () => {
  it("adds a page under a parent, with no description when there is none", () => {
    expect(createPagePayload({ ...BLANK_PAGE_FORM, menuItem: " Case Studies ", title: " Case studies " }, 1)).toEqual({ parentId: 1, label: "Case Studies", title: "Case studies", isVisible: true });
    expect(createPagePayload({ ...BLANK_PAGE_FORM, menuItem: "Case Studies", title: "T", description: " About it " }, 2)).toMatchObject({ parentId: 2, description: "About it" });
  });
  const original = { menuItem: "Case Studies", title: "Case studies", description: "About", subpageCards: true, picture: "", theme: {} };
  const form = { menuItem: "Case Studies", title: "Case studies", description: "About", subpageCards: true, titleStyle: {}, descriptionStyle: {}, picture: "" };
  it("sends nothing when nothing changed", () => expect(updatePagePayload(original, form, "/products")).toBeNull());
  it("sends only what changed, and leaves the address alone for any change but the name", () => {
    expect(updatePagePayload(original, { ...form, title: "New title" }, "/products")).toEqual({ title: "New title" });
    expect(updatePagePayload(original, { ...form, description: "" }, "/products")).toEqual({ description: "" });
    expect(updatePagePayload(original, { ...form, subpageCards: false }, "/products")).toEqual({ isVisible: false });
  });
  it("sends the new address along with a new menu name", () => {
    expect(updatePagePayload(original, { ...form, menuItem: "Customer Stories" }, "/products")).toEqual({ menuItem: "Customer Stories", label: "customer-stories", routePath: "/products/customer-stories" });
    expect(updatePagePayload(original, { ...form, menuItem: "Customer Stories" }, "")).toMatchObject({ routePath: "/customer-stories" });
  });
});

describe("childrenUnder", () => {
  it("is the top-level pages for Home, and a page's own children otherwise", () => {
    expect(childrenUnder(tree, 1).map((x) => x.menuItem)).toEqual(["Products", "Essential"]);
    expect(childrenUnder(tree, 4).map((x) => x.menuItem)).toEqual(["Docs"]);
    expect(childrenUnder(tree, 99)).toEqual([]);
  });
});

describe("a page's title and description style", () => {
  const original = { menuItem: "Case Studies", title: "Case studies", description: "About", subpageCards: true, picture: "", theme: { title: { color: "#112233" }, cropSizing: { width: 1, height: 2, x: 3, y: 4 } } };
  const form = { menuItem: "Case Studies", title: "Case studies", description: "About", subpageCards: true, titleStyle: { color: "#112233" }, descriptionStyle: {}, picture: "" };

  it("sends no styling for a new page that has none, and its theme when it has", () => {
    expect(createPagePayload({ ...BLANK_PAGE_FORM, menuItem: "Case Studies", title: "T" }, 1)).not.toHaveProperty("customPageTheme");
    expect(createPagePayload({ ...BLANK_PAGE_FORM, menuItem: "Case Studies", title: "T", titleStyle: { fontWeight: "bolder", color: "#fff" }, descriptionStyle: { fontSize: 20 } }, 1)).toMatchObject({ customPageTheme: { title: { fontWeight: "bolder", color: "#fff" }, description: { fontSize: 20 } } });
  });
  it("sends nothing when the style is left alone", () => {
    expect(updatePagePayload(original, form, "/products")).toBeNull();
  });
  it("sends the new style with everything else stored with the page kept", () => {
    expect(updatePagePayload(original, { ...form, titleStyle: { color: "#ff0000", fontStyle: "italic" }, descriptionStyle: { fontSize: 30 } }, "/products")).toEqual({
      customPageTheme: { cropSizing: { width: 1, height: 2, x: 3, y: 4 }, title: { color: "#ff0000", fontStyle: "italic" }, description: { fontSize: 30 } },
    });
  });
  it("takes a style out when it is cleared", () => {
    expect(updatePagePayload(original, { ...form, titleStyle: {} }, "/products")).toEqual({ customPageTheme: { cropSizing: { width: 1, height: 2, x: 3, y: 4 } } });
  });
  it("sends only the picker's parts of a style, never a note's rich text", () => {
    const payload = updatePagePayload(original, { ...form, titleStyle: { color: "#fff", htmlContent: "<p>x</p>", richText: true } }, "/products");
    expect(payload).toEqual({ customPageTheme: { cropSizing: { width: 1, height: 2, x: 3, y: 4 }, title: { color: "#fff" } } });
  });
});

describe("moving pages", () => {
  const moveTree = [
    r(2, "/products", "Products", [r(4, "/products/api", "API Platform", [r(6, "/products/api/docs", "Docs")]), r(5, "/products/ob", "Open Banking")]),
    r(3, "/essential", "Essential", [r(7, "/essential/api", "API again")]),
    r(8, "/events", "Events"),
  ];
  const rows = pageRows(moveTree);
  const row = (id: number) => rows.find((x) => x.route.routeId === id) as ReturnType<typeof pageRows>[number];
  const ids = (list: { id: number }[]) => list.map((x) => x.id);

  it("takes the last part of an address", () => {
    expect(lastSegment("/products/api")).toBe("api");
    expect(lastSegment("/events")).toBe("events");
    expect(lastSegment("/")).toBe("");
  });

  it("offers the top of the menu and every page, but not the pages moved, their sub-pages, or where they already are", () => {
    expect(ids(moveTargets(moveTree, [row(4)]))).toEqual([1, 5, 3, 7, 8]);
    expect(ids(moveTargets(moveTree, [row(4)]))).not.toContain(4);
    expect(ids(moveTargets(moveTree, [row(4)]))).not.toContain(6);
    expect(ids(moveTargets(moveTree, [row(4)]))).not.toContain(2);
    expect(ids(moveTargets(moveTree, [row(4)]))).toContain(1);
  });

  it("leaves out the top of the menu for a page that is already there, and offers it for one that isn't", () => {
    expect(ids(moveTargets(moveTree, [row(8)]))).not.toContain(1);
    expect(ids(moveTargets(moveTree, [row(6)]))).toContain(1);
  });

  it("offers a shared parent when only some of the pages sit in it", () => {
    expect(ids(moveTargets(moveTree, [row(5), row(8)]))).toContain(2);
    expect(ids(moveTargets(moveTree, [row(4), row(5)]))).not.toContain(2);
  });

  it("names the new address: the same last part under the new parent", () => {
    expect(movedAddress(row(4), { id: 3, path: "/essential", label: "Essential" })).toBe("/essential/api");
    expect(movedAddress(row(4), TOP_OF_MENU)).toBe("/api");
    expect(movedAddress(row(6), { id: 8, path: "/events", label: "Events" })).toBe("/events/docs");
  });

  it("stops a move onto a page with the same address part, or two moved pages with the same part", () => {
    expect(moveProblems([row(4)], { id: 3, path: "/essential", label: "Essential" }, moveTree)).toHaveLength(1);
    expect(moveProblems([row(4)], { id: 3, path: "/essential", label: "Essential" }, moveTree)[0]).toMatch(/already has a page with the same address part \(api\)/);
    expect(moveProblems([row(4)], { id: 8, path: "/events", label: "Events" }, moveTree)).toEqual([]);
    expect(moveProblems([row(4), row(7)], { id: 8, path: "/events", label: "Events" }, moveTree)).toHaveLength(1);
  });

  it("ignores the case of an address part", () => {
    const mixed = [r(2, "/a/Docs", "Docs A"), r(3, "/b", "B", [r(4, "/b/docs", "Docs B")])];
    expect(moveProblems([pageRows(mixed)[0]], { id: 3, path: "/b", label: "B" }, mixed)).toHaveLength(1);
  });

  it("sends the new parent and the pages, in the order they were chosen", () => {
    expect(movePayload([row(5), row(4)], { id: 8, path: "/events", label: "Events" })).toEqual({ newParentId: 8, routeIds: [5, 4] });
    expect(movePayload([row(4)], TOP_OF_MENU)).toEqual({ newParentId: 1, routeIds: [4] });
  });
});

describe("matchLabels", () => {
  const options = [{ label: "Products › API Platform" }, { label: "Events" }];
  it("keeps the options that hold every word typed, in any case, and all of them when nothing is typed", () => {
    expect(matchLabels(options, "products api")).toEqual([options[0]]);
    expect(matchLabels(options, "  EVENTS ")).toEqual([options[1]]);
    expect(matchLabels(options, "zzz")).toEqual([]);
    expect(matchLabels(options, "   ")).toEqual(options);
  });
});

describe("a page's picture", () => {
  const original = { menuItem: "Case Studies", title: "Case studies", description: "About", subpageCards: true, picture: "", theme: {} };
  const form = { menuItem: "Case Studies", title: "Case studies", description: "About", subpageCards: true, titleStyle: {}, descriptionStyle: {}, picture: "" };

  it("is sent only when it changed, and an empty one clears it", () => {
    expect(updatePagePayload(original, form, "/products")).toBeNull();
    expect(updatePagePayload(original, { ...form, picture: "scene:radar" }, "/products")).toEqual({ thumbnail: "scene:radar" });
    expect(updatePagePayload({ ...original, picture: "scene:radar" }, form, "/products")).toEqual({ thumbnail: "" });
  });

  it("goes with a new page only when one is chosen", () => {
    expect(createPagePayload({ ...BLANK_PAGE_FORM, menuItem: "Case Studies", title: "T" }, 1)).not.toHaveProperty("thumbnail");
    expect(createPagePayload({ ...BLANK_PAGE_FORM, menuItem: "Case Studies", title: "T", picture: "scene:hud" }, 1)).toMatchObject({ thumbnail: "scene:hud" });
  });

  it("must be a flight picture or an https address", () => {
    expect(validatePageForm({ ...form, picture: "http://images.example.com/a.png" }, [])).toHaveProperty("picture");
    expect(validatePageForm({ ...form, picture: "scene:nope" }, [])).toHaveProperty("picture");
    expect(validatePageForm({ ...form, picture: "https://images.example.com/a.png" }, [])).not.toHaveProperty("picture");
    expect(validatePageForm({ ...form, picture: "scene:radar" }, [])).not.toHaveProperty("picture");
  });

  it("refuses a malformed https address", () => {
    expect(validatePageForm({ ...form, picture: "https://" }, [])).toHaveProperty("picture");
    expect(validatePageForm({ ...form, picture: "https://[bad]" }, [])).toHaveProperty("picture");
  });

  it("does not block an edit when the picture is the one the page already had", () => {
    const old = "http://images.example.com/old.png";
    expect(validatePageForm({ ...form, picture: old }, [], undefined, old)).not.toHaveProperty("picture");
    expect(validatePageForm({ ...form, picture: ` ${old} ` }, [], undefined, old)).not.toHaveProperty("picture");
    expect(validatePageForm({ ...form, picture: "http://images.example.com/new.png" }, [], undefined, old)).toHaveProperty("picture");
  });
});
