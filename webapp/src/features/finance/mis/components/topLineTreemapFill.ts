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

import { contrastRatio, parseColor } from "@utils/contrastText";

// The treemap's fills: green at the period's largest region through a pale middle
// to red at its smallest.
//
// Colour encodes rank here, not region identity, and not the raw value: region
// ARR is heavily skewed, so scaling by value crushes everything below the leader
// into the last fifth of the ramp. Green-to-red is the classic colour-blindness
// trap, so colour only reinforces the ranking; every cell also prints its region,
// share and value, and carries a tooltip. The stops differ in lightness, so no
// single ink suits every fill and `inkForFill` picks per cell.

export const MAGNITUDE_RAMP = ["#008300", "#1baf7a", "#E3BEAE", "#D78A71", "#CB4727"] as const;

const DARK_INK = "#0f172a";
const LIGHT_INK = "#ffffff";

type Rgb = NonNullable<ReturnType<typeof parseColor>>;

const rgbOf = (colour: string): Rgb => parseColor(colour) ?? { r: 0, g: 0, b: 0 };

const toHexPair = (channel: number): string => channel.toString(16).padStart(2, "0");
const rgbToHex = ({ r, g, b }: Rgb): string => `#${toHexPair(r)}${toHexPair(g)}${toHexPair(b)}`;

/** A colour off the ramp, blended between its stops. 0 is the largest, 1 the smallest; outside that is clamped. */
export function fillForRatio(ratio: number): string {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
  const scaled = clamped * (MAGNITUDE_RAMP.length - 1);
  const lower = Math.floor(scaled);
  const upper = Math.min(MAGNITUDE_RAMP.length - 1, lower + 1);
  const weight = scaled - lower;
  const from = rgbOf(MAGNITUDE_RAMP[lower]);
  const to = rgbOf(MAGNITUDE_RAMP[upper]);
  return rgbToHex({
    r: Math.round(from.r + (to.r - from.r) * weight),
    g: Math.round(from.g + (to.g - from.g) * weight),
    b: Math.round(from.b + (to.b - from.b) * weight),
  });
}

/** The label ink for a fill, and the halo in the other ink so it stays legible either side of the crossover. */
export function inkForFill(fill: string): { ink: string; halo: string } {
  const background = rgbOf(fill);
  return contrastRatio(background, rgbOf(DARK_INK)) >= contrastRatio(background, rgbOf(LIGHT_INK))
    ? { ink: DARK_INK, halo: LIGHT_INK }
    : { ink: LIGHT_INK, halo: DARK_INK };
}

/**
 * Each value's 0–1 position in the ranking of the distinct values, largest first.
 * Ties share a position, and when every value ties they all read as the largest.
 */
export function rankRatios(values: readonly number[]): number[] {
  const distinct = [...new Set(values)].sort((a, b) => b - a);
  const lastRank = distinct.length - 1;
  const rankOf = new Map(distinct.map((value, index) => [value, index]));
  return values.map((value) => (lastRank > 0 ? (rankOf.get(value) as number) / lastRank : 0));
}
