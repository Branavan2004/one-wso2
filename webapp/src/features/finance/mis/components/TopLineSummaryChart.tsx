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


import { Box, Stack, Typography, useTheme } from "@wso2/oxygen-ui";
import { summaryPalette } from "./misLookTokens";
import type { SummaryChart, SummaryChartRow } from "./topLineSummary";

// The two small charts on the Summary cards, ported from the MIS app's `BarList` and
// `DonutChart`: plain DOM and SVG, so they need no chart library. Every row prints its
// own figure and the chart names them all in its label, so colour carries nothing alone.

/** A negative figure (a negative discount, an industry whose ARR sums below zero) is drawn as nothing; its row still prints the real figure. */
const drawn = (value: number) => Math.max(0, value);
const percent = (value: number, digits = 1) => `${value.toFixed(digits)}%`;
const figureOf = (row: SummaryChartRow) => row.text ?? percent(row.value);
const describe = (chart: SummaryChart) => `${chart.title}: ${chart.rows.map((row) => `${row.label} ${figureOf(row)}`).join(", ")}`;

function ChartTitle({ children }: { children: string }) {
  return (
    <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
      {children}
    </Typography>
  );
}

/** One row per entry, bar length relative to the largest value, the figure at the end. */
function BarList({ chart, color }: { chart: SummaryChart; color: string }) {
  const max = Math.max(...chart.rows.map((row) => drawn(row.value)), 0);
  if (chart.rows.length === 0 || max <= 0) return null;
  return (
    <Box role="img" aria-label={describe(chart)}>
      <ChartTitle>{chart.title}</ChartTitle>
      <Stack spacing={0.5}>
        {chart.rows.map((row) => (
          <Box key={row.label} sx={{ display: "grid", gridTemplateColumns: "minmax(0, 7.5rem) 1fr auto", gap: 1, alignItems: "center" }}>
            <Typography variant="caption" noWrap title={row.label}>
              {row.label}
            </Typography>
            <Box sx={{ height: 8, borderRadius: 1, bgcolor: "action.hover", overflow: "hidden" }}>
              <Box sx={{ height: "100%", width: `${(drawn(row.value) / max) * 100}%`, bgcolor: color }} />
            </Box>
            <Typography variant="caption" sx={{ fontWeight: 700, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
              {figureOf(row)}
            </Typography>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

/** Slices of a ring drawn as stacked SVG circle strokes, with a legend beside it. The "All other" slice is neutral. */
function DonutChart({ chart }: { chart: SummaryChart }) {
  const theme = useTheme();
  const palette = summaryPalette(theme.palette.mode === "dark" ? "dark" : "light");
  const total = chart.rows.reduce((sum, row) => sum + drawn(row.value), 0);
  if (chart.rows.length === 0 || total <= 0) return null;

  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const colorFor = (row: SummaryChartRow, index: number) => (row.muted ? theme.palette.grey[400] : palette[index % palette.length]);

  const slices = chart.rows.map((row, index) => ({
    row,
    index,
    length: (drawn(row.value) / total) * circumference,
    offset: chart.rows.slice(0, index).reduce((sum, earlier) => sum + (drawn(earlier.value) / total) * circumference, 0),
  }));

  return (
    <Box role="img" aria-label={describe(chart)}>
      <ChartTitle>{chart.title}</ChartTitle>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
        <Box component="svg" viewBox="0 0 100 100" aria-hidden sx={{ width: 96, height: 96, flex: "none" }}>
          <g transform="rotate(-90 50 50)">
            {slices.map(({ row, index, length, offset: start }) => (
              <circle
                key={row.label}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={colorFor(row, index)}
                strokeWidth={16}
                strokeDasharray={`${length} ${circumference - length}`}
                strokeDashoffset={-start}
              />
            ))}
          </g>
        </Box>
        <Stack spacing={0.25} sx={{ minWidth: 0, flex: 1 }}>
          {chart.rows.map((row, index) => (
            <Box key={row.label} sx={{ display: "grid", gridTemplateColumns: "10px minmax(0, 1fr) auto", gap: 0.75, alignItems: "center" }}>
              <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: colorFor(row, index) }} />
              <Typography variant="caption" noWrap title={row.label}>
                {row.label}
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                {figureOf(row)}
              </Typography>
            </Box>
          ))}
        </Stack>
      </Stack>
    </Box>
  );
}

export default function TopLineSummaryChart({ chart, accent }: { chart: SummaryChart; accent: string }) {
  return chart.type === "donut" ? <DonutChart chart={chart} /> : <BarList chart={chart} color={accent} />;
}
