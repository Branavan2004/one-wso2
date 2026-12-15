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
import { MAGNITUDE_RAMP, fillForRatio, inkForFill, rankRatios } from "./topLineTreemapFill";

// The treemap's colour says "how large, in rank", and only that: every cell also
// prints its region, share and value. Ported from the MIS app's `RegionTreemap`.

describe("fillForRatio", () => {
  it("is the first stop at the largest and the last at the smallest", () => {
    expect(fillForRatio(0).toLowerCase()).toBe(MAGNITUDE_RAMP[0].toLowerCase());
    expect(fillForRatio(1).toLowerCase()).toBe(MAGNITUDE_RAMP[MAGNITUDE_RAMP.length - 1].toLowerCase());
  });

  it("lands exactly on a stop a whole step along", () => {
    expect(fillForRatio(0.5).toLowerCase()).toBe(MAGNITUDE_RAMP[2].toLowerCase());
  });

  it("blends between two stops", () => {
    expect(fillForRatio(0.125)).not.toBe(fillForRatio(0));
    expect(fillForRatio(0.125)).not.toBe(fillForRatio(0.25));
  });

  it.each([-1, 2, Number.NaN])("clamps %s into the ramp", (ratio) => {
    expect(MAGNITUDE_RAMP.map((s) => s.toLowerCase())).toContain(fillForRatio(ratio).toLowerCase());
  });
});

describe("inkForFill", () => {
  it("picks whichever ink clears more contrast, and haloes in the other", () => {
    expect(inkForFill("#E3BEAE")).toEqual({ ink: "#0f172a", halo: "#ffffff" });
    expect(inkForFill("#CB4727")).toEqual({ ink: "#ffffff", halo: "#0f172a" });
  });
});

describe("rankRatios", () => {
  it("ranks by position, so one dominant region does not crush the rest into the last colour", () => {
    expect(rankRatios([1000, 20, 10, 5])).toEqual([0, 1 / 3, 2 / 3, 1]);
  });

  it("gives ties one colour", () => {
    expect(rankRatios([10, 10, 5])).toEqual([0, 0, 1]);
  });

  it("reads green when every region ties for largest", () => {
    expect(rankRatios([7, 7, 7])).toEqual([0, 0, 0]);
  });

  it("is empty for no regions", () => {
    expect(rankRatios([])).toEqual([]);
  });
});
