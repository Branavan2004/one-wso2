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


import { useCallback, useEffect, useState } from "react";

/** A row with fewer cards than this is still laid out as if it had this many, so its cards start where a fuller row's start. */
const BLOCK_MIN = 3;

/**
 * A row of cards that looks even at any width and any count. It works out how many fit, then spreads them over the fewest rows, so five
 * cards are never four and one. The block of cards sits in the middle; a row with one or two cards starts at the left edge that block
 * would have, so a lone card isn't pushed into the exact centre. With `lastRow: "center"` (for buttons) a short last row is centred instead,
 * at the same width as the rows above it. With `balance: false` (content cards) each row is filled with as many cards as fit, and only the last
 * row is shorter, and a section with only one or two cards begins at the same left edge as a full one. Give `attach` (as its ref) and `sx` to the row's container; every child is a card.
 */
export function useBalancedRow(count: number, min: number, max: number, gap: number, lastRow: "start" | "center" = "start", balance = true, align: "start" | "center" = "center") {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  // Given to the row's container as its ref. The width is read when the container is attached, and again whenever it changes size.
  const attach = useCallback((node: HTMLElement | null) => {
    setEl(node);
    if (node) setWidth(node.clientWidth);
  }, []);
  useEffect(() => {
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  const centred = lastRow === "center";
  const shown = centred ? Math.max(count, 1) : Math.max(count, BLOCK_MIN);
  const fit = Math.max(1, Math.floor((width + gap) / (min + gap)));
  const rows = Math.max(1, Math.ceil(shown / fit));
  // Content cards (no balancing) always lay out as a full row of what fits, so every section of a page has the same width and left edge,
  // whether it holds one card or twenty.
  const cols = balance ? Math.max(1, Math.ceil(shown / rows)) : fit;
  if (centred) {
    return {
      attach,
      sx: {
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: `${gap}px`,
        "& > *": { flex: `0 0 min(${max}px, calc((100% - ${(cols - 1) * gap}px) / ${cols}))`, minWidth: 0 },
      },
    } as const;
  }
  return {
    attach,
    sx: {
      display: "grid",
      justifyContent: align,
      gap: `${gap}px`,
      gridTemplateColumns: `repeat(${cols}, min(${max}px, calc((100% - ${(cols - 1) * gap}px) / ${cols})))`,
      "& > *": { minWidth: 0 },
    },
  } as const;
}
