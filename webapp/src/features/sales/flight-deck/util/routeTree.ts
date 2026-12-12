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


import type { FlightDeckRoute } from "../api/flightDeckTypes";
import { productSlugOf } from "../flightDeckPaths";

export const PRODUCTS_PATH = "/products";

/** A page path with the differences that don't matter taken out: case, and a trailing slash. */
export const normalPath = (path: string): string => path.trim().toLowerCase().replace(/\/+$/, "") || "/";

/** The entries that are real pages: the backend's answer is only trusted as far as an array of objects. */
const nodesOf = (value: unknown): FlightDeckRoute[] => (Array.isArray(value) ? (value.filter((r) => r && typeof r === "object") as FlightDeckRoute[]) : []);

export function findRoute(tree: readonly FlightDeckRoute[] | undefined, path: string): FlightDeckRoute | undefined {
  const want = normalPath(path);
  const stack = nodesOf(tree);
  while (stack.length > 0) {
    const route = stack.shift() as FlightDeckRoute;
    if (typeof route.path !== "string") continue;
    if (normalPath(route.path) === want) return route;
    stack.unshift(...nodesOf(route.children));
  }
  return undefined;
}

/** The page for `path`, or failing that the first page in the tree called `name` (as Flight Deck's menu shows it). */
export function findRouteOrNamed(tree: readonly FlightDeckRoute[] | undefined, path: string, name: string): FlightDeckRoute | undefined {
  const byPath = findRoute(tree, path);
  if (byPath) return byPath;
  const want = name.trim().toLowerCase();
  const stack = nodesOf(tree);
  while (stack.length > 0) {
    const route = stack.shift() as FlightDeckRoute;
    if (typeof route.menuItem === "string" && route.menuItem.trim().toLowerCase() === want) return route;
    stack.unshift(...nodesOf(route.children));
  }
  return undefined;
}

/** The pages under a page that people may open, in navigation order. Flight Deck treats a page not marked visible as hidden. */
export function visibleChildren(route: FlightDeckRoute | undefined): FlightDeckRoute[] {
  return (route?.children ?? []).filter((c) => c && c.isRouteVisible === true && typeof c.path === "string" && c.path.startsWith("/")).sort((a, b) => a.routeOrder - b.routeOrder);
}

/** Whether a page is a product: one directly under the Products page. Only products have a Sales Journey. */
export function isProductPage(tree: readonly FlightDeckRoute[] | undefined, routeId: number): boolean {
  const products = findRouteOrNamed(tree, PRODUCTS_PATH, "Products");
  return Boolean(products && nodesOf(products.children).some((c) => c.routeId === routeId));
}

/** The product whose page is named `slug` ("api-manager" finds "/products/api-manager"): one directly under the Products page. */
export function findProductBySlug(tree: readonly FlightDeckRoute[] | undefined, slug: string): FlightDeckRoute | undefined {
  const products = findRouteOrNamed(tree, PRODUCTS_PATH, "Products");
  const want = slug.trim().toLowerCase();
  if (!want) return undefined;
  return nodesOf(products?.children).find((c) => typeof c.path === "string" && productSlugOf(c.path)?.toLowerCase() === want);
}

/** The main parts of the navigation bar people may open, apart from Products. */
export function salesAssetRoutes(tree: readonly FlightDeckRoute[] | undefined): FlightDeckRoute[] {
  const products = findRouteOrNamed(tree, PRODUCTS_PATH, "Products");
  return (tree ?? [])
    .filter((r) => r && r.isRouteVisible === true && typeof r.path === "string" && r.path.startsWith("/") && r.routeId !== products?.routeId)
    .sort((a, b) => a.routeOrder - b.routeOrder);
}

export interface RouteOption {
  routeId: number;
  path: string;
  label: string;
}

/** Every page in the navigation, each named by its way down from the top, in navigation order. Hidden pages too: admins add to them. */
export function flattenRoutes(tree: readonly FlightDeckRoute[] | undefined): RouteOption[] {
  const out: RouteOption[] = [];
  const walk = (routes: readonly FlightDeckRoute[], trail: string[]) => {
    for (const r of nodesOf(routes).sort((a, b) => a.routeOrder - b.routeOrder)) {
      if (typeof r.path !== "string" || !r.path.startsWith("/")) continue;
      const names = [...trail, r.menuItem];
      out.push({ routeId: r.routeId, path: r.path, label: names.join(" › ") });
      walk(nodesOf(r.children), names);
    }
  };
  walk(tree ?? [], []);
  return out;
}
