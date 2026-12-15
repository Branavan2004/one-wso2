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
import { findProductBySlug, findRoute, findRouteOrNamed, flattenRoutes, isProductPage, normalPath, salesAssetRoutes, visibleChildren } from "./routeTree";

const route = (routeId: number, path: string, over: Partial<FlightDeckRoute> = {}): FlightDeckRoute => ({ routeId, path, menuItem: `Page ${routeId}`, routeOrder: routeId, children: [], isRouteVisible: true, ...over });

const tree: FlightDeckRoute[] = [
  route(2, "/essential"),
  route(3, "/products", {
    children: [
      route(31, "/products/api", { routeOrder: 2 }),
      route(32, "/products/iam", { routeOrder: 1 }),
      route(33, "/products/hidden", { isRouteVisible: false }),
      route(34, "/products/unmarked", { isRouteVisible: undefined }),
      route(35, "not-a-path"),
    ],
  }),
];

describe("normalPath", () => {
  it("ignores case, spaces around and a trailing slash", () => {
    expect(normalPath(" /Products/ ")).toBe("/products");
    expect(normalPath("/products///")).toBe("/products");
    expect(normalPath("/")).toBe("/");
  });
});

describe("findRoute", () => {
  it("finds a top-level page and a nested one, however the path is written", () => {
    expect(findRoute(tree, "/products")?.routeId).toBe(3);
    expect(findRoute(tree, "/PRODUCTS/")?.routeId).toBe(3);
    expect(findRoute(tree, "/products/iam")?.routeId).toBe(32);
  });

  it("is undefined for a page that isn't there, and for no tree", () => {
    expect(findRoute(tree, "/nope")).toBeUndefined();
    expect(findRoute(undefined, "/products")).toBeUndefined();
    expect(findRoute([], "/products")).toBeUndefined();
  });
});

describe("visibleChildren", () => {
  it("keeps the pages marked visible, in navigation order", () => {
    expect(visibleChildren(findRoute(tree, "/products")).map((r) => r.routeId)).toEqual([32, 31]);
  });

  it("drops hidden pages, pages not marked either way, and ones without a usable path", () => {
    const ids = visibleChildren(findRoute(tree, "/products")).map((r) => r.routeId);
    for (const gone of [33, 34, 35]) expect(ids).not.toContain(gone);
  });

  it("is empty for a page with no children, or no page", () => {
    expect(visibleChildren(findRoute(tree, "/essential"))).toEqual([]);
    expect(visibleChildren(undefined)).toEqual([]);
  });
});

describe("findRouteOrNamed", () => {
  it("prefers the page at the path", () => {
    expect(findRouteOrNamed(tree, "/products", "Anything")?.routeId).toBe(3);
  });

  it("falls back to the page called that in the menu, whatever the case", () => {
    const named: FlightDeckRoute[] = [route(7, "/our-products", { menuItem: "Products" })];
    expect(findRouteOrNamed(named, "/products", "products")?.routeId).toBe(7);
  });

  it("is undefined when neither is there", () => {
    expect(findRouteOrNamed(tree, "/nope", "Nothing called this")).toBeUndefined();
    expect(findRouteOrNamed(undefined, "/products", "Products")).toBeUndefined();
  });
});

describe("salesAssetRoutes", () => {
  const nav: FlightDeckRoute[] = [
    route(5, "/rebrand", { menuItem: "Rebranding Assets", routeOrder: 1 }),
    route(2, "/essential", { menuItem: "Essential", routeOrder: 0 }),
    route(3, "/products", { menuItem: "Products", routeOrder: 2, children: [route(31, "/products/api")] }),
    route(6, "/secret", { isRouteVisible: false }),
    route(7, "no-slash"),
  ];

  it("is the main parts of the navigation bar in order, without Products, hidden pages or unusable paths", () => {
    expect(salesAssetRoutes(nav).map((r) => r.routeId)).toEqual([2, 5]);
  });

  it("doesn't list the pages under a main part", () => {
    expect(salesAssetRoutes(nav).some((r) => r.routeId === 31)).toBe(false);
  });

  it("is empty for no navigation", () => {
    expect(salesAssetRoutes(undefined)).toEqual([]);
    expect(salesAssetRoutes([])).toEqual([]);
  });

  it("keeps everything when there is no Products page", () => {
    expect(salesAssetRoutes([route(2, "/essential")]).map((r) => r.routeId)).toEqual([2]);
  });
});

describe("flattenRoutes", () => {
  it("lists every page named by its way down, in navigation order, hidden pages too", () => {
    const nav: FlightDeckRoute[] = [
      route(3, "/products", { menuItem: "Products", routeOrder: 2, children: [route(31, "/products/api", { menuItem: "API Platform", routeOrder: 2 }), route(32, "/products/iam", { menuItem: "IAM", routeOrder: 1, isRouteVisible: false })] }),
      route(2, "/essential", { menuItem: "Essential", routeOrder: 1 }),
      route(9, "broken"),
    ];
    expect(flattenRoutes(nav).map((o) => [o.path, o.label])).toEqual([
      ["/essential", "Essential"],
      ["/products", "Products"],
      ["/products/iam", "Products › IAM"],
      ["/products/api", "Products › API Platform"],
    ]);
  });

  it("is empty for no navigation", () => {
    expect(flattenRoutes(undefined)).toEqual([]);
  });
});

describe("a tree with entries that aren't pages", () => {
  const broken = [null, 7, route(1, undefined as unknown as string), route(2, "/ok", { children: [null, route(21, 5 as unknown as string), route(22, "/ok/deep")] as unknown as FlightDeckRoute[] }), route(3, "/kids", { children: "no" as unknown as FlightDeckRoute[] })] as unknown as FlightDeckRoute[];

  it("finds a page by path and by name, skipping what can't be read", () => {
    expect(findRoute(broken, "/ok/deep")?.routeId).toBe(22);
    expect(findRoute(broken, "/kids")?.routeId).toBe(3);
    expect(findRoute(broken, "/missing")).toBeUndefined();
    expect(findRouteOrNamed(broken, "/missing", "Page 22")?.routeId).toBe(22);
  });

  it("lists the pages that can be read", () => {
    expect(flattenRoutes(broken).map((r) => r.routeId)).toEqual([2, 22, 3]);
  });

  it("answers with nothing for a tree that isn't a list", () => {
    expect(findRoute("x" as unknown as FlightDeckRoute[], "/ok")).toBeUndefined();
    expect(flattenRoutes({} as unknown as FlightDeckRoute[])).toEqual([]);
  });
});

describe("isProductPage", () => {
  const products: FlightDeckRoute[] = [
    route(3, "/products", { children: [route(31, "/products/api", { children: [route(311, "/products/api/deep")] }), route(32, "/products/old", { isRouteVisible: false })] }),
    route(4, "/essential"),
  ];

  it("is true for a page directly under Products, hidden or not", () => {
    expect(isProductPage(products, 31)).toBe(true);
    expect(isProductPage(products, 32)).toBe(true);
  });

  it("is false for Products itself, a page under a product, any other page, and a page that is not there", () => {
    for (const id of [3, 311, 4, 999]) expect(isProductPage(products, id)).toBe(false);
  });

  it("is false when there is no tree or no Products page", () => {
    expect(isProductPage(undefined, 31)).toBe(false);
    expect(isProductPage([route(4, "/essential")], 4)).toBe(false);
  });

  it("finds Products by its name when its address is different", () => {
    expect(isProductPage([route(3, "/other", { menuItem: "Products", children: [route(31, "/other/a")] })], 31)).toBe(true);
  });
});

describe("findProductBySlug", () => {
  const products: FlightDeckRoute[] = [
    route(3, "/products", { children: [route(31, "/products/api-manager", { children: [route(311, "/products/api-manager/deep")] }), route(32, "/products/Old-One", { isRouteVisible: false })] }),
    route(4, "/essential", { children: [route(41, "/essential/api-manager")] }),
  ];

  it("finds a product by the last part of its page's path, whatever the case, hidden or not", () => {
    expect(findProductBySlug(products, "api-manager")?.routeId).toBe(31);
    expect(findProductBySlug(products, "API-Manager")?.routeId).toBe(31);
    expect(findProductBySlug(products, "old-one")?.routeId).toBe(32);
  });

  it("finds only pages directly under Products, not a page under a product or under another page", () => {
    expect(findProductBySlug(products, "deep")).toBeUndefined();
    expect(findProductBySlug(products, "essential")).toBeUndefined();
    expect(findProductBySlug(products, "products")).toBeUndefined();
  });

  it("finds nothing for an empty name, an unknown one, no tree or no Products page", () => {
    for (const slug of ["", "  ", "nope"]) expect(findProductBySlug(products, slug)).toBeUndefined();
    expect(findProductBySlug(undefined, "api-manager")).toBeUndefined();
    expect(findProductBySlug([route(4, "/essential", { children: [route(41, "/essential/a")] })], "a")).toBeUndefined();
  });
});
