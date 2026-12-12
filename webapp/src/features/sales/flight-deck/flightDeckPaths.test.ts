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
import { pagePathFrom, flightDeckPagePath, flightDeckSoonPath, journeyPath, productSlugOf, routeIdFrom, soonPageName, SALES_FLIGHT_DECK_JOURNEYS_PATH } from "./flightDeckPaths";

describe("the Sales Journey addresses", () => {
  it("lists the products at one address and opens a product, and a stage of it, by the name of its page", () => {
    expect(SALES_FLIGHT_DECK_JOURNEYS_PATH).toBe("/sales/flight-deck/journeys");
    expect(journeyPath("/products/api-manager")).toBe("/sales/flight-deck/journeys/api-manager");
    expect(journeyPath("/products/api-manager", "pricing")).toBe("/sales/flight-deck/journeys/api-manager/pricing");
    expect(journeyPath("/products/api-manager/")).toBe("/sales/flight-deck/journeys/api-manager");
  });

  it("falls back to the list when a page path has no name, and encodes what it puts in the address", () => {
    for (const bad of ["", "   ", "/", "///"]) expect(journeyPath(bad)).toBe("/sales/flight-deck/journeys");
    expect(journeyPath("/products/a b&c")).toBe("/sales/flight-deck/journeys/a%20b%26c");
  });

  it("takes the product name from the last part of the page path", () => {
    expect(productSlugOf("/products/choreo")).toBe("choreo");
    expect(productSlugOf("choreo")).toBe("choreo");
    expect(productSlugOf(undefined)).toBeNull();
    expect(productSlugOf("/")).toBeNull();
  });

  it("reads an older address's page id back only when it is a plain positive whole number", () => {
    expect(routeIdFrom("42")).toBe(42);
    for (const bad of [undefined, "", "0", "-1", "1.5", "abc", "12abc", " 7", "1e3", "9999999999", "00x"]) expect(routeIdFrom(bad)).toBeNull();
  });
});

describe("the coming-soon page address", () => {
  it("carries the page name, encoded", () => {
    expect(flightDeckSoonPath("Sales journeys")).toBe("/sales/flight-deck/soon?page=Sales%20journeys");
    expect(flightDeckSoonPath("A&B=C")).toBe("/sales/flight-deck/soon?page=A%26B%3DC");
    // A name cut in the middle of an emoji still gives an address.
    expect(() => flightDeckSoonPath("a".repeat(59) + "😀")).not.toThrow();
    expect(flightDeckSoonPath("a".repeat(59) + "😀")).toBe(`/sales/flight-deck/soon?page=${"a".repeat(59)}`);
  });

  it("caps a very long name", () => {
    const path = flightDeckSoonPath("x".repeat(500));
    expect(decodeURIComponent(path.split("page=")[1])).toHaveLength(60);
  });
});

describe("soonPageName", () => {
  it("trims the name and caps it", () => {
    expect(soonPageName("  Essentials ")).toBe("Essentials");
    expect(soonPageName("y".repeat(200))).toHaveLength(60);
  });

  it("is null when there is no name worth printing", () => {
    expect(soonPageName(null)).toBeNull();
    expect(soonPageName("")).toBeNull();
    expect(soonPageName("   ")).toBeNull();
  });
});

describe("the Flight Deck page address", () => {
  it("carries the page path, encoded", () => {
    expect(flightDeckPagePath("/products/api-platform")).toBe("/sales/flight-deck/library/page?path=%2Fproducts%2Fapi-platform");
  });

  it("reads a plain page path back", () => {
    expect(pagePathFrom("/products")).toBe("/products");
    expect(pagePathFrom("  /products/api ")).toBe("/products/api");
  });

  it("reads a deep page path with brackets, as a page under a page under Products has", () => {
    const path = "/products/example/deep-page-(x)";
    expect(pagePathFrom(path)).toBe(path);
    expect(pagePathFrom(new URLSearchParams(flightDeckPagePath(path).split("?")[1]).get("path"))).toBe(path);
  });

  it("refuses anything that isn't a plain page path", () => {
    for (const bad of [null, "", "   ", "products", "//evil.example.com", "https://evil.example.com/x", "/a b", "/a?b=1", "/a#b", "/a\\b", "/" + "x".repeat(400)]) {
      expect(pagePathFrom(bad)).toBeNull();
    }
  });
});
