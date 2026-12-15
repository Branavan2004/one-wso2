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
import {
  MAX_RADIUS,
  MIN_RADIUS,
  bubbleRadius,
  placeBubbles,
  unplacedSentence,
  zoomCorners,
  zoomView,
} from "./topLineGeoBubbles";
import type { GeoCountry } from "./topLineGeoSpread";

// The bubble sizing, the unplaced list and the region zoom of the Customer Geo
// Spread map.

const country = (name: string, arr: number): GeoCountry => ({
  country: name,
  arr,
  directArr: arr,
  partnerArr: 0,
  directAccounts: 1,
  partnerAccounts: 0,
  accounts: 1,
  model: "directOnly",
});

describe("bubbleRadius", () => {
  it("gives the largest country the full radius", () => {
    expect(bubbleRadius(500, 500)).toBe(MAX_RADIUS);
  });

  it("sizes by area, so a bubble a quarter the ARR is half as wide", () => {
    expect(bubbleRadius(125, 500)).toBeCloseTo(MAX_RADIUS / 2);
  });

  it("never shrinks below a dot that can still be hovered", () => {
    expect(bubbleRadius(1, 1_000_000_000)).toBe(MIN_RADIUS);
  });
});

describe("placeBubbles", () => {
  const points: Record<string, [number, number]> = { Japan: [138, 36], Brazil: [-52, -10], Chile: [-71, -30] };
  const locate = (name: string) => points[name] ?? null;
  const project = ([lng, lat]: readonly [number, number]): [number, number] => [lng, lat];

  it("draws the largest first, so small bubbles land on top and stay hoverable", () => {
    const { bubbles } = placeBubbles([country("Chile", 10), country("Japan", 500), country("Brazil", 100)], locate, project);
    expect(bubbles.map((b) => b.country)).toEqual(["Japan", "Brazil", "Chile"]);
  });

  it("reports a country with no place on the atlas rather than dropping it, largest first", () => {
    const { bubbles, unplaced } = placeBubbles(
      [country("Japan", 500), country("Atlantis", 30), country("Lemuria", 80)],
      locate,
      project,
    );
    expect(bubbles.map((b) => b.country)).toEqual(["Japan"]);
    expect(unplaced.map((u) => u.country)).toEqual(["Lemuria", "Atlantis"]);
  });

  it("reports a country the projection cannot place", () => {
    const { unplaced } = placeBubbles([country("Japan", 500)], locate, () => [Number.NaN, 0]);
    expect(unplaced.map((u) => u.country)).toEqual(["Japan"]);
  });

  it("leaves out a country that earns nothing", () => {
    const { bubbles, unplaced } = placeBubbles([country("Japan", 0), country("Atlantis", 0)], locate, project);
    expect(bubbles).toEqual([]);
    expect(unplaced).toEqual([]);
  });

  it("sizes against the largest country on the map", () => {
    const { bubbles } = placeBubbles([country("Japan", 400), country("Brazil", 100)], locate, project);
    expect(bubbles[0].r).toBe(MAX_RADIUS);
    expect(bubbles[1].r).toBeCloseTo(MAX_RADIUS / 2);
  });
});

describe("unplacedSentence", () => {
  const unplaced = Array.from({ length: 8 }, (_, i) => country(`Land ${i}`, 1_000_000 * (8 - i)));

  it("names the first six with their ARR and says how many are missing", () => {
    const sentence = unplacedSentence(unplaced);
    expect(sentence).toContain("Not on the map (8)");
    expect(sentence).toContain("Land 0 ($8.00M)");
    expect(sentence).toContain("Land 5 ($3.00M)");
    expect(sentence).not.toContain("Land 6");
    expect(sentence).toContain(", …");
  });

  it("does not trail off when six or fewer are missing", () => {
    expect(unplacedSentence(unplaced.slice(0, 2))).not.toContain("…");
  });
});

describe("zoomCorners", () => {
  it("is nothing to fit when no country resolves", () => {
    expect(zoomCorners([])).toBeNull();
  });

  it("is the box around the countries, centred on them", () => {
    expect(zoomCorners([[0, 0], [60, 40]])).toEqual([[0, 0], [60, 40]]);
  });

  it("never shrinks below a neighbourhood, so one country still has geography around it", () => {
    expect(zoomCorners([[100, 10]])).toEqual([[88, 0], [112, 20]]);
  });

  it("fits the short arc across the 180° line, not the long way round the world", () => {
    const view = zoomView([[170.6, -43.9], [-172.4, -13.6]]);
    expect(view?.centreLng).toBeCloseTo(179.1, 1);
    const [west, east] = view!.corners;
    // Both corners wrap to valid longitudes, and the arc between them is the short one.
    expect(Math.abs(west[0])).toBeLessThanOrEqual(180);
    expect(Math.abs(east[0])).toBeLessThanOrEqual(180);
  });

  it("keeps a lone country near the line within the longitudes the globe has", () => {
    const view = zoomView([[177.973, -17.823]]);
    expect(view?.centreLng).toBeCloseTo(177.973, 3);
    for (const [lng] of view!.corners) expect(Math.abs(lng)).toBeLessThanOrEqual(180);
  });
});
