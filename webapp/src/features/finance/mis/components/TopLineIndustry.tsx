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

import { useMemo, useState } from "react";
import {
  Box,
  Card,
  LinearProgress,
  ListingTable,
  Stack,
  Typography,
} from "@wso2/oxygen-ui";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useMisAppConfigs } from "../api/useMisAppConfigs";
import { useTopLineSnapshots } from "../api/useTopLineSnapshots";
import { misExportFilename, misFilenameWord } from "../export/misExportFilename";
import MisExportMenu from "./MisExportMenu";
import { useQueryState } from "../util/useQueryState";
import MisSegmentedControl from "./MisSegmentedControl";
import { analysisSurfaceSx, totalRowSx } from "./misLookTokens";
import { GLOBAL_REGION, plainOptions } from "./topLineRegionMenus";
import TopLineSelectFilter from "./TopLineSelectFilter";
import TopLineTable, { stickyFirstColumnSx, tableMinWidth } from "./TopLineTable";
import {
  industryPeriods,
  industryTableModel,
  summarizeByIndustry,
  type IndustrySort,
  type IndustryView,
} from "./topLineIndustryTable";
import { INDUSTRY_VIEW_LABELS, industryExportHeading, industryScale, industryWorkbook } from "./topLineIndustryWorkbook";

// ARR By Industry: yearly ARR (and, outside Q1, the last closed quarter) per
// industry beside how many accounts sit in each, filtered by Sale Type and
// Region. The two measures share one table shape, so a toggle swaps between
// them.

const ALL = "all";

const SALE_TYPES = [
  { value: ALL, label: "All" },
  { value: "Direct", label: "Direct" },
  { value: "Channel", label: "Channel" },
] as const;

const VIEW_VALUES = Object.keys(INDUSTRY_VIEW_LABELS) as IndustryView[];
const VIEWS = VIEW_VALUES.map((value) => ({ value, label: INDUSTRY_VIEW_LABELS[value] }));
const SALE_TYPE_VALUES = SALE_TYPES.map((option) => option.value);

const TAB = "industry";

export default function TopLineIndustry() {
  // Read once per mount: a value that moved mid-session would re-key every
  // request at midnight Pacific.
  const periods = useMemo(() => industryPeriods(), []);
  const [saleType, setSaleType] = useQueryState<string>(TAB, "saleType", ALL, SALE_TYPE_VALUES);
  const [region, setRegion] = useQueryState<string>(TAB, "region", GLOBAL_REGION);
  const [view, setView] = useQueryState<IndustryView>(TAB, "view", "arr", VIEW_VALUES);
  const [sort, setSort] = useState<IndustrySort | null>(null);

  const configs = useMisAppConfigs();
  const { snapshots, isLoading, retry } = useTopLineSnapshots(periods, {
    partnerType: saleType,
    region: region === GLOBAL_REGION ? undefined : region,
  });

  const summaries = useMemo(
    () =>
      snapshots.map((snapshot) =>
        snapshot.accounts ? summarizeByIndustry(snapshot.accounts, configs.taxonomy.industries) : undefined,
      ),
    [snapshots, configs.taxonomy.industries],
  );
  const model = useMemo(
    () => industryTableModel({ periods, summaries, taxonomy: configs.taxonomy.industries, view, sort }),
    [periods, summaries, configs.taxonomy.industries, view, sort],
  );

  const regionOptions = useMemo(
    () => [GLOBAL_REGION, ...configs.options.salesRegions],
    [configs.options.salesRegions],
  );
  const loadedPeriods = periods.filter((_, index) => summaries[index]);
  const exportReady = !isLoading && loadedPeriods.length > 0;
  const failed = snapshots.filter((snapshot) => snapshot.isError).map((snapshot) => snapshot.label);

  // Descending first (biggest on top), then ascending, then the taxonomy's own order.
  const toggleSort = (key: string) =>
    setSort((current) => {
      if (current?.key !== key) return { key, direction: "desc" };
      return current.direction === "desc" ? { key, direction: "asc" } : null;
    });

  const saleTypeLabel = SALE_TYPES.find((option) => option.value === saleType)?.label ?? saleType;

  return (
    <Stack spacing={2}>
      {isLoading && <LinearProgress aria-label="Loading ARR by industry" />}
      {failed.length > 0 && (
        <ErrorNotice onRetry={retry}>Data unavailable for {failed.join(", ")}.</ErrorNotice>
      )}
      {configs.isError && (
        <ErrorNotice onRetry={configs.retry}>
          Couldn&apos;t load the industry and region lists. {configs.errorMessage}
        </ErrorNotice>
      )}

      <Card sx={(theme) => ({ ...analysisSurfaceSx(theme), p: 2 })}>
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={2}
          sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", md: "center" }, mb: 2 }}
        >
          <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: "wrap" }}>
            <TopLineSelectFilter
              id="top-line-industry-sale-type"
              label="Sale Type"
              value={saleType}
              options={SALE_TYPES}
              onChange={setSaleType}
            />
            <TopLineSelectFilter
              id="top-line-industry-region"
              label="Region"
              value={region}
              options={plainOptions(regionOptions)}
              onChange={setRegion}
            />
          </Stack>

          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap" }}>
            <MisSegmentedControl flush label="View" value={view} options={VIEWS} onChange={setView} />
            {exportReady && (
              <MisExportMenu
                scale={industryScale(view)}
                heading={() => industryExportHeading({ periods: loadedPeriods, view, saleType: saleTypeLabel, region })}
                workbook={() => industryWorkbook(model, view)}
                filename={() =>
                  misExportFilename([
                    "top_line",
                    "arr_by_industry",
                    misFilenameWord(view),
                    misFilenameWord(region),
                    misFilenameWord(saleTypeLabel),
                  ])
                }
              />
            )}
          </Stack>
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
          {view === "arr" ? "ARR in USD '000, by industry." : "Number of accounts in Salesforce, by industry."}
        </Typography>

        <TopLineTable label={view === "arr" ? "ARR by industry" : "Accounts by industry"} minWidth={tableMinWidth(model.columns.length)}>
          <ListingTable.Head>
            <ListingTable.Row>
              <ListingTable.Cell scope="col" sx={{ ...stickyFirstColumnSx, zIndex: 3 }}>
                Industry
              </ListingTable.Cell>
              {model.columns.map((column) => {
                const active = sort?.key === column.key;
                const SortIcon = !active ? ArrowUpDownIcon : sort.direction === "desc" ? ArrowDownIcon : ArrowUpIcon;
                const name = column.type === "value" ? column.label : `${column.period.label} ${column.label}`;
                return (
                  <ListingTable.Cell
                    key={column.key}
                    scope="col"
                    align="right"
                    aria-sort={active ? (sort.direction === "desc" ? "descending" : "ascending") : "none"}
                  >
                    <Box
                      component="button"
                      type="button"
                      aria-label={`Sort by ${name}`}
                      onClick={() => toggleSort(column.key)}
                      sx={{
                        all: "unset",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.5,
                        font: "inherit",
                        fontWeight: active ? 700 : "inherit",
                        "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
                      }}
                    >
                      <span>{column.type === "value" ? column.period.label : column.label}</span>
                      <SortIcon size={12} aria-hidden />
                    </Box>
                  </ListingTable.Cell>
                );
              })}
            </ListingTable.Row>
          </ListingTable.Head>
          <ListingTable.Body>
            {model.rows.map((row) => (
              <ListingTable.Row key={row.industry}>
                <ListingTable.Cell scope="row" sx={stickyFirstColumnSx}>
                  {row.industry}
                </ListingTable.Cell>
                {row.cells.map((cell, index) => (
                  <ListingTable.Cell
                    key={model.columns[index].key}
                    align="right"
                    sx={model.columns[index].type === "yoy" ? { color: "text.secondary" } : undefined}
                  >
                    {cell.text}
                  </ListingTable.Cell>
                ))}
              </ListingTable.Row>
            ))}
          </ListingTable.Body>
          <ListingTable.Footer>
            <ListingTable.Row>
              <ListingTable.Cell scope="row" sx={{ ...stickyFirstColumnSx, ...totalRowSx }}>
                Total
              </ListingTable.Cell>
              {model.total.map((cell, index) => (
                <ListingTable.Cell key={model.columns[index].key} align="right" sx={totalRowSx}>
                  {cell.text}
                </ListingTable.Cell>
              ))}
            </ListingTable.Row>
          </ListingTable.Footer>
        </TopLineTable>
      </Card>
    </Stack>
  );
}
