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
import { Box, Card, LinearProgress, Stack, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useTopLineSnapshots } from "../api/useTopLineSnapshots";
import { topLinePeriods } from "../util/misTopLinePeriods";
import { analysisSurfaceSx } from "./misLookTokens";
import TopLineRegionTreemap from "./TopLineRegionTreemap";
import { summarizeRegions, type RegionSummary } from "./topLineRegions";

// Treemaps: ARR by region beside the customer count by region, for the last
// closed quarter and the last three closed years. No filters and no export: it
// is a whole-book view.

const CLOSED_YEARS = 3;

const compactUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const wholeNumber = new Intl.NumberFormat("en-US");

const MEASURES = [
  {
    key: "arr",
    columnTitle: "ARR by Region",
    groupLabel: "WSO2 Group ARR",
    format: (value: number) => compactUsd.format(value),
  },
  {
    key: "customers",
    columnTitle: "Sub customers count by region",
    groupLabel: "WSO2 Group Sub customer count",
    format: (value: number) => wholeNumber.format(value),
  },
] as const;

export default function TopLineTreemaps() {
  // Read once per mount: a value that moved mid-session would re-key every
  // request at midnight Pacific.
  const periods = useMemo(() => topLinePeriods(CLOSED_YEARS), []);
  const { snapshots, isLoading, isError, errorMessage, retry } = useTopLineSnapshots(periods);

  const summaries = useMemo(
    () =>
      snapshots.map((snapshot) =>
        snapshot.accounts ? summarizeRegions(snapshot.accounts) : undefined,
      ),
    [snapshots],
  );
  // Every account counts as a customer, so no customers means no accounts at
  // all; an empty ARR column alone is reported by its own panels.
  const nothingToShow =
    !isLoading &&
    summaries.every(
      (summary): summary is RegionSummary =>
        summary !== undefined && summary.customers.total === 0,
    );

  return (
    <Stack spacing={2}>
      {isLoading && <LinearProgress aria-label="Loading regional treemaps" />}

      <Typography variant="caption" color="text.secondary">
        Colour shows rank within each chart.
      </Typography>

      <Card sx={(theme) => ({ ...analysisSurfaceSx(theme), p: 2 })}>
        {isError ? (
          <ErrorNotice onRetry={retry}>
            Couldn&apos;t load the regional treemaps. {errorMessage}
          </ErrorNotice>
        ) : nothingToShow ? (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ py: 4, textAlign: "center" }}
          >
            No regional ARR to break down.
          </Typography>
        ) : (
          <Box
            sx={{
              display: "grid",
              gap: 3,
              gridTemplateColumns: {
                xs: "1fr",
                lg: "repeat(2, minmax(0, 1fr))",
              },
            }}
          >
            {MEASURES.map((measure) => (
              <Typography
                key={measure.key}
                variant="subtitle2"
                sx={{
                  fontWeight: 700,
                  textDecoration: "underline",
                  display: { xs: "none", lg: "block" },
                }}
              >
                {measure.columnTitle}
              </Typography>
            ))}

            {snapshots.map((snapshot, index) => {
              const summary = summaries[index];
              if (snapshot.isError) {
                return (
                  <Box key={snapshot.label} sx={{ gridColumn: "1 / -1" }}>
                    <Typography variant="caption" sx={{ fontWeight: 700 }}>
                      {snapshot.label}
                    </Typography>
                    <ErrorNotice onRetry={retry} sx={{ mt: 0.5 }}>
                      Data unavailable for {snapshot.label}.
                    </ErrorNotice>
                  </Box>
                );
              }
              if (!summary) return null;
              return MEASURES.map((measure) => (
                <Box
                  key={`${snapshot.label}-${measure.key}`}
                  sx={{ minWidth: 0 }}
                >
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, display: "block", mb: 0.5 }}
                  >
                    {/* On one column the heading repeats per treemap, since the column heading above is hidden. */}
                    <Box
                      component="span"
                      sx={{ display: { xs: "inline", lg: "none" } }}
                    >
                      {measure.columnTitle} ·{" "}
                    </Box>
                    {snapshot.label}
                  </Typography>
                  <TopLineRegionTreemap
                    title={`${measure.groupLabel} ${measure.format(summary[measure.key].total)} (${snapshot.label})`}
                    regions={summary[measure.key].regions}
                    formatValue={measure.format}
                  />
                </Box>
              ));
            })}
          </Box>
        )}
      </Card>
    </Stack>
  );
}
