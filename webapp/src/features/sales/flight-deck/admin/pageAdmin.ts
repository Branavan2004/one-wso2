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

import type { CustomStylingInfo, CustomTheme, FlightDeckRoute } from "../api/flightDeckTypes";
import { isValidPictureValue } from "../util/contentPicture";
import { hasStyle, pickStyle, sameStyle } from "../util/pageStyle";
import { flattenRoutes } from "../util/routeTree";

/** The fewest and the most letters a menu name may have: it becomes part of the page's address. */
export const PAGE_LABEL_MIN = 2;
/** See `PAGE_LABEL_MIN`. */
export const PAGE_LABEL_MAX = 50;
/** The most letters a page's title may have. */
export const PAGE_TITLE_MAX = 50;
/** The fewest letters a page's description may have, when it has one. */
export const PAGE_DESCRIPTION_MIN = 4;

/** The page every top-level page hangs from: Flight Deck's Home. */
export const HOME_ROUTE_ID = 1;

/** One page in the flat, ordered list the Pages tab shows. */
export interface PageRow {
  route: FlightDeckRoute;
  /** 0 for a main page of the menu, 1 for one inside it, and so on. */
  depth: number;
  /** The page it sits under; a main page of the menu uses Home's id, `HOME_ROUTE_ID`. */
  parentId: number;
  /** The address of that page; empty for a main page of the menu, since Home adds nothing to an address. */
  parentPath: string;
  /** How many pages are under it, at every level. */
  descendants: number;
}

const countBelow = (route: FlightDeckRoute): number => (route.children ?? []).reduce((sum, c) => sum + 1 + countBelow(c), 0);

/** The pages as one flat list, each followed by the pages under it, siblings in their own order. Home is left out, and so is anything that isn't a page. */
export function pageRows(tree: readonly FlightDeckRoute[] | undefined): PageRow[] {
  const out: PageRow[] = [];
  const walk = (routes: readonly FlightDeckRoute[], depth: number, parentId: number, parentPath: string) => {
    for (const route of [...routes].sort((a, b) => a.routeOrder - b.routeOrder)) {
      if (!route || typeof route.path !== "string" || !route.path.startsWith("/") || route.routeId === HOME_ROUTE_ID) continue;
      out.push({ route, depth, parentId, parentPath, descendants: countBelow(route) });
      walk(route.children ?? [], depth + 1, route.routeId, route.path);
    }
  };
  walk(tree ?? [], 0, HOME_ROUTE_ID, "");
  return out;
}

/** The options whose label has every word typed, in any case: the match all the page pickers use. Nothing typed keeps them all. */
export function matchLabels<T extends { label: string }>(options: readonly T[], typed: string): T[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  return options.filter((o) => words.every((w) => o.label.toLowerCase().includes(w)));
}

/** The rows whose name or address holds every word typed, with the pages above each so it keeps its place; every row when nothing is typed. */
export function searchPageRows(rows: readonly PageRow[], query: string): PageRow[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rows];
  const keep = new Set<number>();
  rows.forEach((row, i) => {
    const text = `${row.route.menuItem} ${row.route.path}`.toLowerCase();
    if (!words.every((w) => text.includes(w))) return;
    keep.add(i);
    let depth = row.depth;
    for (let j = i - 1; j >= 0 && depth > 0; j--) {
      if (rows[j].depth < depth) { keep.add(j); depth = rows[j].depth; }
    }
  });
  return rows.filter((_, i) => keep.has(i));
}

/** The part of an address a menu name becomes: lower case, with letters, numbers and single hyphens. */
export function labelFromMenuItem(menuItem: string): string {
  return menuItem
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The address of a page called `label` under the page at `parentPath`. */
export const pathUnder = (parentPath: string, label: string): string => `${parentPath}/${label}`;

/** What the page dialog edits. */
export interface PageForm {
  /** The name in the menu; the page's address is made from it. */
  menuItem: string;
  /** The heading on the page itself. */
  title: string;
  description: string;
  /** Whether the page shows the cards of the pages under it. It is not about the menu: a page can be in the menu with no cards. Only editing changes it: a new page shows them. */
  subpageCards: boolean;
  titleStyle: CustomStylingInfo;
  descriptionStyle: CustomStylingInfo;
  /** The page's picture: "" for automatic, "scene:" and a flight picture's name, or an https address. */
  picture: string;
}

/** A new page's form: empty, with the cards of its sub-pages on. */
export const BLANK_PAGE_FORM: PageForm = { menuItem: "", title: "", description: "", subpageCards: true, titleStyle: {}, descriptionStyle: {}, picture: "" };

/** A message for each field of the form that isn't right yet. */
export type PageFormErrors = Partial<Record<"menuItem" | "title" | "description" | "picture", string>>;

/** `siblings` are the other pages under the same parent: an address is its parent's plus its name, so two with one name would clash. */
export function validatePageForm(form: PageForm, siblings: readonly FlightDeckRoute[], originalMenuItem?: string, originalPicture?: string): PageFormErrors {
  const errors: PageFormErrors = {};
  const menuItem = form.menuItem.trim();
  // A name that is left as it was is not checked again: an older page keeps its name whatever it holds.
  if (originalMenuItem !== undefined && menuItem !== "" && menuItem === originalMenuItem.trim()) {
    // nothing to check
  } else if (menuItem === "") errors.menuItem = "Give it a menu name.";
  else if (menuItem.length < PAGE_LABEL_MIN) errors.menuItem = "Too short.";
  else if (menuItem.length > PAGE_LABEL_MAX) errors.menuItem = `Keep it under ${PAGE_LABEL_MAX} characters.`;
  else if (!/^[A-Za-z0-9][A-Za-z0-9 -]*$/.test(menuItem)) errors.menuItem = "Use letters, numbers, spaces and hyphens only: the name becomes part of the page's address.";
  else if (siblings.some((s) => labelFromMenuItem(s.menuItem) === labelFromMenuItem(menuItem) || lastSegment(s.path).toLowerCase() === labelFromMenuItem(menuItem))) errors.menuItem = "A page with that name already exists here.";
  const title = form.title.trim();
  if (title === "") errors.title = "Give it a title.";
  else if (title.length > PAGE_TITLE_MAX) errors.title = `Keep it under ${PAGE_TITLE_MAX} characters.`;
  const description = form.description.trim();
  if (description !== "" && description.length < PAGE_DESCRIPTION_MIN) errors.description = "Too short.";
  // A picture saved before this check existed stays as it is, so it never blocks an edit of something else.
  const pictureUnchanged = originalPicture !== undefined && form.picture.trim() === originalPicture.trim();
  if (!pictureUnchanged && !isValidPictureValue(form.picture)) errors.picture = "A picture address must start with https://";
  return errors;
}

/** What a new page sends: `parentId` is the page it goes under, and `HOME_ROUTE_ID` puts it in the menu's top level. Pages start shown. */
export function createPagePayload(form: PageForm, parentId: number): Record<string, unknown> {
  return {
    parentId,
    label: form.menuItem.trim(),
    title: form.title.trim(),
    ...(form.description.trim() ? { description: form.description.trim() } : {}),
    ...(form.picture.trim() ? { thumbnail: form.picture.trim() } : {}),
    ...(hasStyle(form.titleStyle) || hasStyle(form.descriptionStyle) ? { customPageTheme: themeWith({}, form) } : {}),
    isVisible: true,
  };
}

/** A page as it was when its edit form opened, to tell what the admin changed. */
export interface PageOriginal {
  menuItem: string;
  title: string;
  description: string;
  /** See `PageForm.subpageCards`. */
  subpageCards: boolean;
  /** See `PageForm.picture`. */
  picture: string;
  /** Everything stored with the page's styling, so a change keeps what the form doesn't edit. */
  theme: CustomTheme;
}

function themeWith(theme: CustomTheme, form: Pick<PageForm, "titleStyle" | "descriptionStyle">): CustomTheme {
  const { title: _t, description: _d, ...rest } = theme;
  void _t;
  void _d;
  return { ...rest, ...(hasStyle(form.titleStyle) ? { title: pickStyle(form.titleStyle) } : {}), ...(hasStyle(form.descriptionStyle) ? { description: pickStyle(form.descriptionStyle) } : {}) };
}

/** A new menu name changes the address too (and the sub-pages'), so it is sent only when the name itself changed. Null when nothing did. */
export function updatePagePayload(original: PageOriginal, form: PageForm, parentPath: string): Record<string, unknown> | null {
  const payload: Record<string, unknown> = {};
  if (form.title.trim() !== original.title.trim()) payload.title = form.title.trim();
  if (form.description.trim() !== original.description.trim()) payload.description = form.description.trim();
  if (form.subpageCards !== original.subpageCards) payload.isVisible = form.subpageCards;
  if (form.picture.trim() !== original.picture.trim()) payload.thumbnail = form.picture.trim();
  if (!sameStyle(form.titleStyle, original.theme.title) || !sameStyle(form.descriptionStyle, original.theme.description)) payload.customPageTheme = themeWith(original.theme, form);
  if (form.menuItem.trim() !== original.menuItem.trim()) {
    const label = labelFromMenuItem(form.menuItem);
    payload.menuItem = form.menuItem.trim();
    payload.label = label;
    payload.routePath = pathUnder(parentPath, label);
  }
  return Object.keys(payload).length > 0 ? payload : null;
}

/** The pages directly under the page with this id; `HOME_ROUTE_ID` gives the main pages of the menu, and an id that isn't there gives none. */
export function childrenUnder(tree: readonly FlightDeckRoute[] | undefined, parentId: number): FlightDeckRoute[] {
  if (parentId === HOME_ROUTE_ID) return (tree ?? []).filter((r) => r && r.routeId !== HOME_ROUTE_ID && typeof r.path === "string" && r.path.startsWith("/"));
  const stack = [...(tree ?? [])];
  while (stack.length > 0) {
    const route = stack.shift() as FlightDeckRoute;
    if (route.routeId === parentId) return route.children ?? [];
    stack.unshift(...(route.children ?? []));
  }
  return [];
}

/** Every page of the navigation, each named by its way down ("Products › API Platform"); hidden ones are marked, since Home can't show them. */
export function pageChoices(tree: readonly FlightDeckRoute[] | undefined): { path: string; label: string; hidden: boolean }[] {
  const out: { path: string; label: string; hidden: boolean }[] = [];
  const walk = (routes: readonly FlightDeckRoute[], trail: string[]) => {
    for (const r of [...routes].sort((a, b) => a.routeOrder - b.routeOrder)) {
      if (!r || typeof r.path !== "string" || !r.path.startsWith("/")) continue;
      const names = [...trail, r.menuItem];
      const hidden = r.isRouteVisible !== true;
      out.push({ path: r.path, label: `${names.join(" › ")}${hidden ? " (hidden)" : ""}`, hidden });
      walk(r.children ?? [], names);
    }
  };
  walk(tree ?? [], []);
  return out;
}

/** The last part of an address: "api" for "/products/api". */
export const lastSegment = (path: string): string => path.split("/").filter(Boolean).pop() ?? "";

/** A place pages can be moved under. */
export interface MoveTarget {
  /** The page's id; Home's `HOME_ROUTE_ID` stands for the top of the menu. */
  id: number;
  /** Its address; empty for the top of the menu. */
  path: string;
  /** How the picker names it. */
  label: string;
}

/** The top of the menu as a place to move pages under. */
export const TOP_OF_MENU: MoveTarget = { id: HOME_ROUTE_ID, path: "", label: "Top level (the menu)" };

const idsBelow = (route: FlightDeckRoute): number[] => (route.children ?? []).flatMap((c) => [c.routeId, ...idsBelow(c)]);

/** A page can't move beneath itself, and a place every moved page already sits in is left out (nothing would change). */
export function moveTargets(tree: readonly FlightDeckRoute[] | undefined, pages: readonly PageRow[]): MoveTarget[] {
  const out = new Set<number>(pages.flatMap((p) => [p.route.routeId, ...idsBelow(p.route)]));
  const options: MoveTarget[] = [TOP_OF_MENU, ...flattenRoutes(tree).filter((o) => o.routeId !== HOME_ROUTE_ID && o.path !== "/").map((o) => ({ id: o.routeId, path: o.path, label: o.label }))];
  return options.filter((o) => !out.has(o.id) && !(pages.length > 0 && pages.every((p) => p.parentId === o.id)));
}

/** Where a page's address would be once moved under `target`; the pages under it move with it. */
export const movedAddress = (page: PageRow, target: MoveTarget): string => pathUnder(target.path, lastSegment(page.route.path));

/** What stops these pages going under `target`, one sentence each: another page there, or one of the moved pages, would end up with the same last part of its address. Empty when they can go. */
export function moveProblems(pages: readonly PageRow[], target: MoveTarget, tree: readonly FlightDeckRoute[] | undefined): string[] {
  const taken = new Set(childrenUnder(tree, target.id).map((c) => lastSegment(c.path).toLowerCase()));
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const p of pages) {
    const part = lastSegment(p.route.path).toLowerCase();
    const name = p.route.menuItem;
    if (p.parentId !== target.id && taken.has(part)) problems.push(`“${name}” can't go there: ${target.label} already has a page with the same address part (${part}).`);
    else if (seen.has(part)) problems.push(`“${name}” can't go there with the other page that has the address part ${part}.`);
    seen.add(part);
  }
  return problems;
}

/** The pages under a moved page that go with it: the ones also chosen are moved on their own, with what is under them, so they stay behind. */
export function descendantsMovingWith(page: PageRow, pages: readonly PageRow[]): number {
  const inside = pages.filter((o) => o !== page && o.route.path.startsWith(`${page.route.path}/`));
  const topmost = inside.filter((o) => !inside.some((q) => q !== o && o.route.path.startsWith(`${q.route.path}/`)));
  return Math.max(0, page.descendants - topmost.reduce((sum, o) => sum + 1 + o.descendants, 0));
}

/** What the move request sends: the new parent and the ids to move, in the order given. */
export const movePayload = (pages: readonly PageRow[], target: MoveTarget): { newParentId: number; routeIds: number[] } => ({ newParentId: target.id, routeIds: pages.map((p) => p.route.routeId) });
