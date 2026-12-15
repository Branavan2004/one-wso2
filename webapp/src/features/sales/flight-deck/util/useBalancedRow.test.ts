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
import { act, renderHook } from "@testing-library/react";
import { useBalancedRow } from "./useBalancedRow";

/** How many cards share a row, read from the columns the hook gives. */
function columns(count: number, width: number, min = 150, max = 220, gap = 14): number {
  const { result } = renderHook(() => useBalancedRow(count, min, max, gap));
  act(() => result.current.attach({ clientWidth: width } as HTMLElement));
  return Number((result.current.sx as { gridTemplateColumns: string }).gridTemplateColumns.match(/repeat\((\d+),/)?.[1]);
}

describe("a row of cards", () => {
  it("puts them all on one row when they fit", () => {
    expect(columns(5, 1126)).toBe(5);
    expect(columns(3, 1126)).toBe(3);
  });

  it("spreads them evenly over the fewest rows, never leaving one alone on a row", () => {
    // 700 wide fits 4 at the smallest size, so 5 cards go 3 and 2, not 4 and 1.
    expect(columns(5, 700)).toBe(3);
    expect(columns(6, 700)).toBe(3);
    expect(columns(9, 700)).toBe(3);
  });

  it("lays out one or two cards as if there were three, so they start where a fuller row starts", () => {
    expect(columns(1, 1126)).toBe(3);
    expect(columns(2, 1126)).toBe(3);
  });

  it("uses one column when the row is narrower than one card", () => {
    expect(columns(5, 100)).toBe(1);
  });

  it("puts the block in the middle and caps the card width", () => {
    const { result } = renderHook(() => useBalancedRow(4, 150, 220, 14));
    expect(result.current.sx.justifyContent).toBe("center");
    expect((result.current.sx as { gridTemplateColumns: string }).gridTemplateColumns).toContain("min(220px");
  });
});

describe("a row of buttons", () => {
  it("centres a short last row at the same width as the rows above it", () => {
    const { result } = renderHook(() => useBalancedRow(7, 150, 220, 8, "center"));
    act(() => result.current.attach({ clientWidth: 400 } as HTMLElement));
    expect(result.current.sx.display).toBe("flex");
    expect(result.current.sx.justifyContent).toBe("center");
    // 400 wide fits 2, so 7 buttons go in rows of 2 (each a half of the row less the gap).
    expect((result.current.sx["& > *"] as { flex: string }).flex).toContain("/ 2)");
  });
});

describe("a row of content cards", () => {
  const layout = (count: number, width: number) => {
    const { result } = renderHook(() => useBalancedRow(count, 300, 300, 20, "start", false));
    act(() => result.current.attach({ clientWidth: width } as HTMLElement));
    const sx = result.current.sx as { gridTemplateColumns: string; justifyContent: string };
    return { cols: Number(sx.gridTemplateColumns.match(/repeat\((\d+),/)?.[1]), where: sx.justifyContent };
  };

  it("always lay out as a full row of what fits, so a section of one card starts where a section of twenty does", () => {
    for (const count of [1, 2, 3, 4, 9, 20]) expect(layout(count, 1030).cols).toBe(3);
    for (const count of [1, 2, 7]) expect(layout(count, 1650).cols).toBe(5);
  });

  it("use fewer columns only when the window is narrower", () => {
    expect(layout(4, 700).cols).toBe(2);
    expect(layout(4, 300).cols).toBe(1);
  });

  it("put that row in the middle, with the cards starting at its left edge", () => {
    expect(layout(2, 1030).where).toBe("center");
  });
});
