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
import { BUBBLE_STROKE, MAX_RADIUS, VIEW_HEIGHT, VIEW_WIDTH, ZOOM_MARGIN } from "./topLineGeoBubbles";
import { resolveCountryPoint } from "./topLineCountryPoint";
import { buildMapView } from "./topLineGeoView";

// The geometry: one projection for the whole world, and one fitted to a region.

const inBox = (point: [number, number] | null) =>
  point !== null && point[0] >= 0 && point[0] <= VIEW_WIDTH && point[1] >= 0 && point[1] <= VIEW_HEIGHT;

describe("buildMapView", () => {
  it("is the same whole-world view for the global cut, whatever the countries", () => {
    const world = buildMapView("Global", []);
    expect(buildMapView("Global", [[{ country: "Japan", arr: 1 }]])).toBe(world);
    expect(buildMapView("", [[{ country: "Japan", arr: 1 }]])).toBe(world);
  });

  it("outlines countries, without Antarctica", () => {
    const { paths } = buildMapView("Global", []);
    expect(paths.length).toBeGreaterThan(150);
    expect(paths.some((path) => path.name === "Antarctica")).toBe(false);
    expect(paths.some((path) => path.name === "Japan")).toBe(true);
  });

  it("puts every point of the world inside the box", () => {
    const { projection } = buildMapView("Global", []);
    expect(inBox(projection([138, 36]))).toBe(true);
    expect(inBox(projection([-122, 37]))).toBe(true);
  });

  it("zooms to the countries a region has, so they fill more of the box than the world does", () => {
    const countries = [{ country: "Japan", arr: 1 }, { country: "South Korea", arr: 1 }];
    const zoomed = buildMapView("APAC", [countries]);
    const world = buildMapView("Global", []);
    const span = (view: typeof zoomed) => view.projection([140, 36])![0] - view.projection([127, 36])![0];
    expect(span(zoomed)).toBeGreaterThan(span(world) * 5);
  });

  it("leaves room for the largest bubble and its ring at the fitted edge", () => {
    expect(ZOOM_MARGIN).toBeGreaterThanOrEqual(MAX_RADIUS + BUBBLE_STROKE);
    const { projection } = buildMapView("APAC", [[{ country: "Japan", arr: 1 }, { country: "India", arr: 1 }]]);
    const [x] = projection(resolveCountryPoint("Japan") as [number, number])!;
    expect(x + MAX_RADIUS + BUBBLE_STROKE).toBeLessThanOrEqual(VIEW_WIDTH + 1);
  });

  it("keeps the fitted countries inside the margin", () => {
    const { projection } = buildMapView("APAC", [[{ country: "Japan", arr: 1 }, { country: "India", arr: 1 }]]);
    for (const name of ["Japan", "India"]) {
      const [x, y] = projection(resolveCountryPoint(name) as [number, number])!;
      expect(x).toBeGreaterThanOrEqual(ZOOM_MARGIN - 1);
      expect(x).toBeLessThanOrEqual(VIEW_WIDTH - ZOOM_MARGIN + 1);
      expect(y).toBeGreaterThanOrEqual(ZOOM_MARGIN - 1);
      expect(y).toBeLessThanOrEqual(VIEW_HEIGHT - ZOOM_MARGIN + 1);
    }
  });

  it("keeps a country near the 180° line inside the box, zoomed in rather than fitted to the whole world", () => {
    const world = buildMapView("Global", []);
    const { projection } = buildMapView("APAC", [[{ country: "New Zealand", arr: 1 }]]);
    expect(inBox(projection(resolveCountryPoint("New Zealand") as [number, number]))).toBe(true);
    expect(projection.scale()).toBeGreaterThan(world.projection.scale() * 2);
  });

  it("zooms to Australia and Samoa as the short arc across the 180° line, with every bubble in the box", () => {
    const world = buildMapView("Global", []);
    const names = ["Australia", "Samoa", "Japan"];
    const { projection } = buildMapView("APAC", [names.map((country) => ({ country, arr: 1 }))]);
    for (const name of names) expect(inBox(projection(resolveCountryPoint(name) as [number, number]))).toBe(true);
    expect(projection.scale()).toBeGreaterThan(world.projection.scale());
  });

  it("falls back to the world when none of a region's countries can be placed", () => {
    expect(buildMapView("APAC", [[{ country: "Atlantis", arr: 1 }]])).toBe(buildMapView("Global", []));
  });

  it("ignores countries with no ARR, so a far-off churned account does not zoom the map out", () => {
    const earning = [{ country: "Japan", arr: 5 }, { country: "South Korea", arr: 3 }];
    const withChurned = buildMapView("APAC", [[...earning, { country: "Brazil", arr: 0 }]]);
    const without = buildMapView("APAC", [earning]);
    expect(withChurned.projection.scale()).toBe(without.projection.scale());
    expect(withChurned.projection([138, 36])).toEqual(without.projection([138, 36]));
  });

  it("falls back to the world when no country in the region earns ARR", () => {
    expect(buildMapView("APAC", [[{ country: "Japan", arr: 0 }]])).toBe(buildMapView("Global", []));
  });

  it("shares one view across periods when given every period's countries", () => {
    const view = buildMapView("APAC", [[{ country: "Japan", arr: 1 }], [{ country: "India", arr: 1 }]]);
    const alone = buildMapView("APAC", [[{ country: "Japan", arr: 1 }]]);
    expect(view.projection([138, 36])![0]).not.toBe(alone.projection([138, 36])![0]);
  });
});
