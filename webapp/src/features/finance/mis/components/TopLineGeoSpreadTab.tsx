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


import { Suspense, lazy, useMemo } from "react";
import { Box, Card, LinearProgress, ListingTable, Stack, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useMisAppConfigs } from "../api/useMisAppConfigs";
import { useTopLineSnapshots } from "../api/useTopLineSnapshots";
import { misExportFilename, misFilenameWord } from "../export/misExportFilename";
import { useQueryState } from "../util/useQueryState";
import MisExportMenu from "./MisExportMenu";
import { analysisSurfaceSx } from "./misLookTokens";
import TopLineGeoMapBoundary from "./TopLineGeoMapBoundary";
import TopLineSelectFilter from "./TopLineSelectFilter";
import TopLineTable from "./TopLineTable";
import {
  SALES_MODEL_COLUMNS,
  formatCompactUsd,
  geoSpreadPeriods,
  summarizeGeoSpread,
  type GeoSpreadSummary,
} from "./topLineGeoSpread";
import { geoSpreadExportHeading, geoSpreadWorkbook } from "./topLineGeoSpreadWorkbook";
import { GLOBAL_REGION } from "./topLineRegionMenus";

// Customer Geo Spread: how many countries WSO2 earns ARR in, split by whether a
// country sells direct, through partners, or both, for the newest closed period
// and the financial year before it, optionally narrowed to one sales region. Ported
// from the MIS app's `CustomerGeoSpread`.
//
// The map is its own chunk: it pulls in the geometry packages, which no other
// screen needs.
const TopLineGeoMap = lazy(() => import("./TopLineGeoMap"));

const countryCount = (n: number) => `${n} ${n === 1 ? "Country" : "Countries"}`;

export default function TopLineGeoSpreadTab() {
  // Read once per mount: a value that moved mid-session would re-key every request at midnight Pacific.
  const periods = useMemo(() => geoSpreadPeriods(), []);
  const [region, setRegion] = useQueryState<string>("geo", "region", GLOBAL_REGION);
  const configs = useMisAppConfigs();
  const snapshotPeriods = useMemo(() => periods.map(({ key, asOf }) => ({ label: key, asOf })), [periods]);

  const { snapshots, isLoading, retry } = useTopLineSnapshots(snapshotPeriods, {
    region: region === GLOBAL_REGION ? undefined : region,
  });

  const results = useMemo(
    () =>
      periods.map((period, index) => ({
        period,
        summary: snapshots[index]?.accounts ? summarizeGeoSpread(snapshots[index].accounts) : undefined,
        failed: snapshots[index]?.isError ?? false,
      })),
    [periods, snapshots],
  );

  const regionOptions = useMemo(
    () => [{ value: GLOBAL_REGION, label: "All Regions" }, ...configs.taxonomy.salesRegions.map((value) => ({ value, label: value }))],
    [configs.taxonomy.salesRegions],
  );
  const regionLabel = regionOptions.find((option) => option.value === region)?.label ?? region;
  const scope = region === GLOBAL_REGION ? GLOBAL_REGION : regionLabel;
  const resultsOldestFirst = useMemo(() => [...results].reverse(), [results]);
  const loadedPeriods = resultsOldestFirst.flatMap(({ period, summary }) => (summary ? [period] : []));
  const hasSummary = loadedPeriods.length > 0;
  const failed = results.filter((result) => result.failed).map((result) => result.period.label);
  const everyPeriodsCountries = useMemo(() => results.map(({ summary }) => summary?.countries ?? []), [results]);
  const nothingToReport = !isLoading && results.every(({ summary }) => summary && summary.total.countries === 0);

  return (
    <Stack spacing={2}>
      {isLoading && <LinearProgress aria-label="Loading customer geo spread" />}
      {failed.length > 0 && <ErrorNotice onRetry={retry}>Data unavailable for {failed.join(", ")}.</ErrorNotice>}
      {configs.isError && (
        <ErrorNotice onRetry={configs.retry}>Couldn&apos;t load the region list. {configs.errorMessage}</ErrorNotice>
      )}

      <Card sx={(theme) => ({ ...analysisSurfaceSx(theme), p: 2 })}>
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={2}
          sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", md: "flex-start" }, mb: 2 }}
        >
          <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Customer Geo Spread
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Every account as of each period&apos;s date, optionally narrowed to one sales region; no product or partner
              filter applied.
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
            <TopLineSelectFilter
              id="top-line-geo-region"
              label="Sales Region"
              value={region}
              options={regionOptions}
              onChange={setRegion}
            />
            {!isLoading && hasSummary && (
              <MisExportMenu
                heading={() => geoSpreadExportHeading({ periods: loadedPeriods, region: regionLabel })}
                workbook={() =>
                  geoSpreadWorkbook({
                    periods: resultsOldestFirst.map(({ period, summary }) => ({ label: period.label, summary })),
                    region: regionLabel,
                    scope,
                  })
                }
                filename={() => misExportFilename(["top_line", "customer_geo_spread", misFilenameWord(regionLabel)])}
              />
            )}
          </Stack>
        </Stack>

        <Box
          sx={{
            display: "grid",
            gap: 3,
            alignItems: "start",
            gridTemplateColumns: { xs: "1fr", lg: "repeat(2, minmax(0, 1fr))" },
          }}
        >
          {/* Oldest on the left and the newest closed period on the right, so it reads chronologically. */}
          {resultsOldestFirst.map(({ period, summary, failed: didFail }) => (
            <Stack key={period.key} spacing={1} sx={{ minWidth: 0 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {period.label}
              </Typography>
              {summary ? (
                <>
                  <GeoSpreadTable label={period.label} summary={summary} scope={scope} />
                  {summary.noCountryArr > 0 && (
                    <Typography variant="caption" color="text.secondary">
                      {formatCompactUsd(summary.noCountryArr)} ARR has no billing country and is not in this table.
                    </Typography>
                  )}
                  <TopLineGeoMapBoundary>
                    <Suspense fallback={<Typography variant="caption" color="text.secondary">Loading the map…</Typography>}>
                      <TopLineGeoMap
                        label={period.label}
                        countries={summary.countries}
                        globalArr={summary.total.arr}
                        region={region}
                        everyPeriodsCountries={everyPeriodsCountries}
                      />
                    </Suspense>
                  </TopLineGeoMapBoundary>
                </>
              ) : (
                !isLoading &&
                didFail && (
                  <Typography variant="body2" color="text.secondary">
                    Data unavailable for this period.
                  </Typography>
                )
              )}
            </Stack>
          ))}
        </Box>

        {nothingToReport && (
          <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: "center" }}>
            No customer countries to report.
          </Typography>
        )}
      </Card>
    </Stack>
  );
}

// The dashboards read Channel as brand orange and Direct as slate, so the two
// single-channel columns carry those hues and the mixed column stays neutral between.
const MODEL_TINT = {
  directOnly: "action.hover",
  mixed: "transparent",
  partnerOnly: "action.selected",
} as const;

function GeoSpreadTable({ label, summary, scope }: { label: string; summary: GeoSpreadSummary; scope: string }) {
  return (
    <TopLineTable label={`Customer geo spread, ${label}`} minWidth={0}>
      <ListingTable.Head>
        <ListingTable.Row>
          {SALES_MODEL_COLUMNS.map((column) => (
            <ListingTable.Cell key={column.key} scope="col" align="center" sx={{ bgcolor: MODEL_TINT[column.key] }}>
              {column.label}
            </ListingTable.Cell>
          ))}
        </ListingTable.Row>
      </ListingTable.Head>
      <ListingTable.Body>
        <ListingTable.Row>
          {SALES_MODEL_COLUMNS.map((column) => {
            const figure = summary.byModel[column.key];
            return (
              <ListingTable.Cell key={column.key} align="center" sx={{ bgcolor: MODEL_TINT[column.key], py: 2 }}>
                <Stack spacing={0.75}>
                  <Typography variant="body2">{countryCount(figure.countries)}</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {formatCompactUsd(figure.arr)} ARR
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {figure.share.toFixed(1)}% of {scope} ARR
                  </Typography>
                </Stack>
              </ListingTable.Cell>
            );
          })}
        </ListingTable.Row>
      </ListingTable.Body>
      <ListingTable.Footer>
        <ListingTable.Row>
          <ListingTable.Cell colSpan={SALES_MODEL_COLUMNS.length} align="center" sx={{ py: 1.5, fontWeight: 700 }}>
            <Stack spacing={0.5}>
              <Typography variant="body2">{countryCount(summary.total.countries)}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {formatCompactUsd(summary.total.arr)} {scope} ARR
              </Typography>
            </Stack>
          </ListingTable.Cell>
        </ListingTable.Row>
      </ListingTable.Footer>
    </TopLineTable>
  );
}
