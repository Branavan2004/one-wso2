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

import { useMemo } from "react";
import { Box, Typography } from "@wso2/oxygen-ui";
import { ResponsiveContainer, Treemap } from "recharts";
import type { RegionCell } from "./topLineRegions";
import { fillForRatio, inkForFill, rankRatios } from "./topLineTreemapFill";

// One period's treemap for one measure: a header bar carrying the group total,
// then a cell per region sized by its share, squarified. Colour runs the
// magnitude ramp by rank (see topLineTreemapFill), so it is comparable within a
// treemap and never across two. Every cell prints its region, share and value
// when it is big enough, and always carries the full text as a tooltip.
//
// Cells are laid out by Recharts' Treemap, One's chart library.

const HEIGHT = 300;
const CELL_GAP = 2;
// Two lines need about 34px; below that a cell shows its name alone, and below
// 16px nothing fits legibly.
const TWO_LINE_HEIGHT = 34;
const MIN_LABEL_HEIGHT = 16;
// A label is drawn only where it fits: 11px bold text runs about 6.5px a character,
// and the cell keeps a little room either side. A cell too narrow for its label
// shows no label, and still carries the full text as its tooltip.
const CHARACTER_WIDTH = 6.5;
const LABEL_PADDING = 8;

/** The width the text needs, estimated: the SVG is drawn without measuring it. */
export const textWidth = (text: string): number => text.length * CHARACTER_WIDTH + LABEL_PADDING;

interface DrawnCell extends RegionCell {
  // Recharts reads the fields it is not told about off the datum by name.
  [field: string]: string | number;
  name: string;
  fill: string;
  ink: string;
  halo: string;
  label: string;
  formatted: string;
}

interface CellBox {
  /** 0 is the whole chart, 1 a region. */
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  index: number;
}

export default function TopLineRegionTreemap({
  title,
  regions,
  formatValue,
}: {
  title: string;
  regions: readonly RegionCell[];
  formatValue: (value: number) => string;
}) {
  const cells = useMemo<DrawnCell[]>(() => {
    const ratios = rankRatios(regions.map((region) => region.value));
    return regions.map((region, index) => {
      const fill = fillForRatio(ratios[index]);
      return {
        ...region,
        name: region.region,
        fill,
        ...inkForFill(fill),
        label: `${region.region} (${Math.round(region.share)}%)`,
        formatted: formatValue(region.value),
      };
    });
  }, [regions, formatValue]);

  const description = cells
    .map((cell) => `${cell.region} ${Math.round(cell.share)} percent, ${cell.formatted}`)
    .join(". ");

  return (
    <Box>
      <Box sx={{ px: 1, py: 0.75, textAlign: "center", bgcolor: "text.primary" }}>
        <Typography variant="body2" sx={{ color: "background.paper", fontWeight: 700, lineHeight: 1.3 }}>
          {title}
        </Typography>
      </Box>

      {cells.length === 0 ? (
        <Box sx={{ py: 5, textAlign: "center" }}>
          <Typography variant="body2" color="text.secondary">
            Nothing to break down for this period.
          </Typography>
        </Box>
      ) : (
        <Box role="img" aria-label={`${title}. ${description}`} sx={{ width: "100%", height: HEIGHT }}>
          <ResponsiveContainer width="100%" height="100%">
            <Treemap
              data={cells}
              dataKey="value"
              nameKey="name"
              isAnimationActive={false}
              content={<TreemapCell cells={cells} />}
            />
          </ResponsiveContainer>
        </Box>
      )}
    </Box>
  );
}

function TreemapCell({ cells, depth, x, y, width, height, index }: Partial<CellBox> & { cells: DrawnCell[] }) {
  // Recharts asks for the whole chart as a node of its own before its regions.
  if (depth === 0) return null;
  const cell = index === undefined ? undefined : cells[index];
  if (!cell || x === undefined || y === undefined || width === undefined || height === undefined) return null;

  const centre = x + width / 2;
  const labelFits = height >= MIN_LABEL_HEIGHT && width >= textWidth(cell.label);
  const twoLines = labelFits && height >= TWO_LINE_HEIGHT && width >= textWidth(cell.formatted);
  return (
    <g>
      <rect
        x={x + CELL_GAP / 2}
        y={y + CELL_GAP / 2}
        width={Math.max(0, width - CELL_GAP)}
        height={Math.max(0, height - CELL_GAP)}
        fill={cell.fill}
      />
      {labelFits && (
        <text
          x={centre}
          y={y + height / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill={cell.ink}
          stroke={cell.halo}
          strokeWidth={2.5}
          strokeLinejoin="round"
          paintOrder="stroke"
          fontSize={11}
          fontWeight={700}
        >
          {twoLines ? (
            <>
              <tspan x={centre} dy="-0.6em">
                {cell.label}
              </tspan>
              <tspan x={centre} dy="1.2em">
                {cell.formatted}
              </tspan>
            </>
          ) : (
            cell.label
          )}
        </text>
      )}
      <title>{`${cell.region} · ${Math.round(cell.share)}% · ${cell.formatted}`}</title>
    </g>
  );
}
