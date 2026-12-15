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

import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import type { TopLineSnapshot } from "../api/useTopLineSnapshots";
import { ALL_SUB_REGIONS, GLOBAL_REGION, useRegionMenus } from "./topLineRegionMenus";

// The Region and Sub Region menus: the app-wide lists until a book without a Sub
// Region says which sub regions each region has, and then those, kept while a
// narrowed book is showing.

const options = { salesRegions: ["APAC", "EMEA"], subRegions: ["India", "UK", "DACH"] };
vi.mock("../api/useMisAppConfigs", () => ({ useMisAppConfigs: () => ({ options }) }));

const book = (label: string, accounts: { salesRegions: string; subRegion: string }[]): TopLineSnapshot => ({
  label,
  accounts,
  isError: false,
});
const unfiltered = [
  book("2025-12-31", [
    { salesRegions: "EMEA", subRegion: "UK" },
    { salesRegions: "EMEA", subRegion: "DACH" },
    { salesRegions: "APAC", subRegion: "India" },
  ]),
];

type Input = Parameters<typeof useRegionMenus>[0];
const render = (initial: Input) => renderHook((props: Input) => useRegionMenus(props), { initialProps: initial });
const base: Input = { snapshots: [], isLoading: true, region: "EMEA", subRegion: ALL_SUB_REGIONS };

describe("useRegionMenus", () => {
  it("offers Global then the app-wide regions, and the app-wide sub regions before any book lands", () => {
    const { result } = render(base);
    expect(result.current.regionOptions).toEqual([GLOBAL_REGION, "APAC", "EMEA"]);
    expect(result.current.subRegionOptions).toEqual([ALL_SUB_REGIONS, "India", "UK", "DACH"]);
  });

  it("narrows to the chosen region's own sub regions once unfiltered books load", () => {
    const { result } = render({ ...base, snapshots: unfiltered, isLoading: false });
    expect(result.current.subRegionOptions).toEqual([ALL_SUB_REGIONS, "DACH", "UK"]);
  });

  it("keeps what it learned while a narrowed book is showing", () => {
    const { result, rerender } = render({ ...base, snapshots: unfiltered, isLoading: false });
    rerender({
      ...base,
      snapshots: [book("2025-12-31", [{ salesRegions: "EMEA", subRegion: "UK" }])],
      isLoading: false,
      subRegion: "UK",
    });
    expect(result.current.subRegionOptions).toEqual([ALL_SUB_REGIONS, "DACH", "UK"]);
  });

  it("keeps the learned list while the next books are loading", () => {
    const { result, rerender } = render({ ...base, snapshots: unfiltered, isLoading: false });
    rerender({ ...base, snapshots: [], isLoading: true });
    expect(result.current.subRegionOptions).toEqual([ALL_SUB_REGIONS, "DACH", "UK"]);
  });

  it("falls back to the app-wide list for Global, and for a region no book has named", () => {
    const { result, rerender } = render({ ...base, snapshots: unfiltered, isLoading: false, region: GLOBAL_REGION });
    expect(result.current.subRegionOptions).toEqual([ALL_SUB_REGIONS, "India", "UK", "DACH"]);
    rerender({ ...base, snapshots: unfiltered, isLoading: false, region: "LATAM" });
    expect(result.current.subRegionOptions).toEqual([ALL_SUB_REGIONS, "India", "UK", "DACH"]);
  });

  it("learns nothing from a failed day", () => {
    const failed: TopLineSnapshot = { label: "2025-12-31", isError: true };
    const { result } = render({ ...base, snapshots: [failed], isLoading: false });
    expect(result.current.subRegionOptions).toEqual([ALL_SUB_REGIONS, "India", "UK", "DACH"]);
  });

  it("does not render again for a new snapshots array with the same content", () => {
    let renders = 0;
    const { rerender } = renderHook(
      (props: Input) => {
        renders += 1;
        return useRegionMenus(props);
      },
      { initialProps: { ...base, snapshots: unfiltered, isLoading: false } },
    );
    const settled = renders;
    rerender({ ...base, snapshots: structuredClone(unfiltered), isLoading: false });
    expect(renders).toBe(settled + 1);
  });
});
