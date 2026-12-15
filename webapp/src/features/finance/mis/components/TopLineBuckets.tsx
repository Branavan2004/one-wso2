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


import { useEffect, useMemo, useState } from "react";
import {
  Card,
  LinearProgress,
  ListingTable,
  Stack,
  Typography,
} from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useMisAppConfigs } from "../api/useMisAppConfigs";
import { useTopLineSnapshots } from "../api/useTopLineSnapshots";
import { useQueryState } from "../util/useQueryState";
import { misExportFilename, misFilenameWord } from "../export/misExportFilename";
import MisExportMenu from "./MisExportMenu";
import { ALL_SUB_REGIONS, GLOBAL_REGION, plainOptions as plain, useRegionMenus } from "./topLineRegionMenus";
import TopLineSelectFilter from "./TopLineSelectFilter";
import MisSegmentedControl from "./MisSegmentedControl";
import { analysisSurfaceSx, negativeFigureSx, totalRowSx } from "./misLookTokens";
import TopLineTable, { stickyFirstColumnSx, tableMinWidth } from "./TopLineTable";
import { BUCKET_VIEWS, bucketPeriods, snapshotDatesFor, type BucketView } from "./topLineBucketPeriods";
import {
  ALL_CUSTOMER_SIZES,
  BUCKET_VALUE_MODES,
  bucketsTableModel,
  netMovementModel,
  summarizeBucketPeriods,
  unavailableByPeriod,
  unavailableNotice,
  type BucketRow,
  type BucketValueMode,
} from "./topLineBucketsTable";
import { bucketsExportHeading, bucketsWorkbook } from "./topLineBucketsWorkbook";
import {
  ARR_CATEGORIES,
  EMPLOYEE_BUCKETS,
  MEASURE_FIELD,
  SALE_TYPE_OPTIONS,
  type ArrCategory,
  type SaleTypeValue,
} from "./topLineDealSize";

// ARR Customer Buckets: for each ARR Category, how ARR and the customers behind it
// break down by contract size across the last four years or eight quarters.
// Ported from the MIS app's `ArrCustomerBuckets`.
//
// Only the View, Region and Sub Region ask for different books. Sale Type and
// Customer Size are read out of the books already fetched, so changing either
// costs no request.

const CATEGORY_OPTIONS = ARR_CATEGORIES.map((value) => ({ value, label: value }));

const BUCKET_VIEW_VALUES = BUCKET_VIEWS.map((view) => view.value);
const VALUE_MODE_VALUES = BUCKET_VALUE_MODES.map((mode) => mode.value);
const SALE_TYPE_VALUES = SALE_TYPE_OPTIONS.map((option) => option.value);
const CUSTOMER_SIZE_VALUES = [ALL_CUSTOMER_SIZES, ...EMPLOYEE_BUCKETS.map((bucket) => bucket.key)];

export default function TopLineBuckets() {
  const [view, setView] = useQueryState<BucketView>("buckets", "view", "annual", BUCKET_VIEW_VALUES);
  const [category, setCategory] = useQueryState<ArrCategory>("buckets", "category", "Exit", ARR_CATEGORIES);
  const [region, setRegion] = useQueryState<string>("buckets", "region", GLOBAL_REGION);
  const [chosenSubRegion, setSubRegion] = useQueryState<string>("buckets", "subRegion", ALL_SUB_REGIONS);
  // Choosing a Region cannot also clear the Sub Region in the same handler (the second address write
  // would overwrite the first), so a Sub Region chosen under another Region reads as All until the effect clears it.
  const [subRegionRegion, setSubRegionRegion] = useState(region);
  const subRegion = subRegionRegion === region ? chosenSubRegion : ALL_SUB_REGIONS;
  useEffect(() => {
    if (subRegionRegion !== region && chosenSubRegion !== ALL_SUB_REGIONS) setSubRegion(ALL_SUB_REGIONS);
  }, [region, subRegionRegion, chosenSubRegion, setSubRegion]);
  const [customerSize, setCustomerSize] = useQueryState<string>("buckets", "customerSize", ALL_CUSTOMER_SIZES, CUSTOMER_SIZE_VALUES);
  const [saleType, setSaleType] = useQueryState<SaleTypeValue>("buckets", "saleType", "ALL_BU", SALE_TYPE_VALUES);
  const [valueMode, setValueMode] = useQueryState<BucketValueMode>("buckets", "valueMode", "absolute", VALUE_MODE_VALUES);

  // Read once per view: a value that moved mid-session would re-key every request at midnight Pacific.
  const periods = useMemo(() => bucketPeriods(view), [view]);
  const dates = useMemo(() => snapshotDatesFor(periods), [periods]);
  const snapshotPeriods = useMemo(() => dates.map(({ key, date }) => ({ label: key, asOf: date })), [dates]);

  const configs = useMisAppConfigs();
  const { snapshots, isLoading, retry } = useTopLineSnapshots(snapshotPeriods, {
    region: region === GLOBAL_REGION ? undefined : region,
    subRegion: subRegion === ALL_SUB_REGIONS ? undefined : subRegion,
  });

  const books = useMemo(
    () => Object.fromEntries(snapshots.map((snapshot) => [snapshot.label, snapshot.accounts])),
    [snapshots],
  );

  const { regionOptions, subRegionOptions } = useRegionMenus({ snapshots, isLoading, region, subRegion });

  const summaries = useMemo(
    () => summarizeBucketPeriods({ periods, books, measureField: MEASURE_FIELD[saleType] }),
    [periods, books, saleType],
  );
  const table = useMemo(
    () => bucketsTableModel({ periods, summaries, category, customerSize, valueMode, view }),
    [periods, summaries, category, customerSize, valueMode, view],
  );
  const movement = useMemo(() => netMovementModel(periods, summaries, customerSize), [periods, summaries, customerSize]);

  const unavailableColumns = useMemo(
    () =>
      unavailableByPeriod({
        periods,
        failedBooks: new Set(snapshots.filter((snapshot) => snapshot.isError).map((snapshot) => snapshot.label)),
        measureField: MEASURE_FIELD[saleType],
      }),
    [periods, snapshots, saleType],
  );
  const saleTypeLabel = SALE_TYPE_OPTIONS.find((option) => option.value === saleType)?.label ?? saleType;
  const customerSizeLabel = EMPLOYEE_BUCKETS.find((bucket) => bucket.key === customerSize)?.label ?? customerSize;
  const filterWords = [
    `Region: ${region}`,
    `Sub Region: ${subRegion}`,
    `Customer Size: ${customerSizeLabel}`,
    `Sale Type: ${saleTypeLabel}`,
  ];
  const hasFigures = !isLoading && summaries.some((summary) => Object.keys(summary).length > 0);
  const minWidth = tableMinWidth(periods.length);

  return (
    <Stack spacing={2}>
      {isLoading && <LinearProgress aria-label="Loading ARR customer buckets" />}
      {unavailableColumns.length > 0 && <ErrorNotice onRetry={retry}>{unavailableNotice(unavailableColumns)}</ErrorNotice>}
      {configs.isError && (
        <ErrorNotice onRetry={configs.retry}>Couldn&apos;t load the region lists. {configs.errorMessage}</ErrorNotice>
      )}

      <Card sx={(theme) => ({ ...analysisSurfaceSx(theme), p: 2 })}>
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={2}
          sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", md: "center" }, mb: 2 }}
        >
          <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: "wrap" }}>
            <TopLineSelectFilter
              id="top-line-buckets-region"
              label="Region"
              value={region}
              options={plain(regionOptions)}
              onChange={setRegion}
            />
            <TopLineSelectFilter
              id="top-line-buckets-sub-region"
              label="Sub Region"
              value={subRegion}
              options={plain(subRegionOptions)}
              onChange={(next) => {
                setSubRegionRegion(region);
                setSubRegion(next);
              }}
            />
            <TopLineSelectFilter
              id="top-line-buckets-customer-size"
              label="Customer Size"
              value={customerSize}
              options={[{ value: ALL_CUSTOMER_SIZES, label: ALL_CUSTOMER_SIZES }, ...EMPLOYEE_BUCKETS.map(({ key, label }) => ({ value: key, label }))]}
              onChange={setCustomerSize}
            />
            <TopLineSelectFilter
              id="top-line-buckets-sale-type"
              label="Sale Type"
              value={saleType}
              options={SALE_TYPE_OPTIONS}
              onChange={(next) => setSaleType(next as SaleTypeValue)}
            />
          </Stack>

          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap" }}>
            <MisSegmentedControl flush label="View" value={view} options={BUCKET_VIEWS} onChange={setView} />
            <MisSegmentedControl flush label="Value" value={valueMode} options={BUCKET_VALUE_MODES} onChange={setValueMode} />
            {hasFigures && (
              <MisExportMenu
                scale="thousands"
                heading={() => bucketsExportHeading({ periods, category, valueMode, filters: filterWords })}
                workbook={() => bucketsWorkbook({ table, movement, valueMode, category })}
                filename={() =>
                  misExportFilename([
                    "top_line",
                    "arr_customer_buckets",
                    misFilenameWord(view),
                    misFilenameWord(category),
                    misFilenameWord(region),
                    ...(subRegion === ALL_SUB_REGIONS ? [] : [misFilenameWord(subRegion)]),
                    ...(customerSize === ALL_CUSTOMER_SIZES ? [] : [misFilenameWord(customerSizeLabel)]),
                    misFilenameWord(saleTypeLabel),
                    ...(valueMode === "percent" ? [misFilenameWord(valueMode)] : []),
                  ])
                }
              />
            )}
          </Stack>
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
          {valueMode === "percent"
            ? "Every band shows its share of that period's total for the measure it sits in."
            : "ARR in USD '000, by contract size, across the periods below."}{" "}
          The sheet&apos;s LTV row is omitted here: its formula could not be reproduced from this data.
        </Typography>

        <MisSegmentedControl label="Category" value={category} options={CATEGORY_OPTIONS} onChange={setCategory} />

        <Stack spacing={3}>
          <TopLineTable label={`${category} by ARR band`} minWidth={minWidth}>
            <ListingTable.Head>
              <ListingTable.Row>
                <ListingTable.Cell scope="col" sx={{ ...stickyFirstColumnSx, zIndex: 3 }}>
                  ARR Band
                </ListingTable.Cell>
                {periods.map((period) => (
                  <ListingTable.Cell key={period.key} scope="col" align="right">
                    {period.label}
                  </ListingTable.Cell>
                ))}
              </ListingTable.Row>
            </ListingTable.Head>
            <ListingTable.Body>
              {table.sections.map((section) => (
                <SectionRows key={section.title} title={section.title} rows={section.rows} columns={periods.length} category={category} />
              ))}
            </ListingTable.Body>
          </TopLineTable>

          <TopLineTable label="Net ARR Movement" minWidth={minWidth}>
            <ListingTable.Head>
              <ListingTable.Row>
                <ListingTable.Cell scope="col" sx={{ ...stickyFirstColumnSx, zIndex: 3 }}>
                  ARR in $&apos;000&apos;
                </ListingTable.Cell>
                {periods.map((period) => (
                  <ListingTable.Cell key={period.key} scope="col" align="right">
                    {period.label}
                  </ListingTable.Cell>
                ))}
              </ListingTable.Row>
            </ListingTable.Head>
            <ListingTable.Body>
              {movement.rows.map((row) => (
                <FigureRow key={row.label} category={category} row={{ ...row, kind: row.kind === "total" ? "total" : "band" }} />
              ))}
            </ListingTable.Body>
          </TopLineTable>
        </Stack>
      </Card>
    </Stack>
  );
}

function SectionRows({ title, rows, columns, category }: { title: string; rows: readonly BucketRow[]; columns: number; category: string }) {
  return (
    <>
      <ListingTable.Row>
        <ListingTable.Cell
          component="th"
          scope="rowgroup"
          colSpan={columns + 1}
          sx={{ ...stickyFirstColumnSx, fontWeight: 700 }}
        >
          {title}
        </ListingTable.Cell>
      </ListingTable.Row>
      {rows.map((row) => (
        <FigureRow key={row.label} category={category} row={row} />
      ))}
    </>
  );
}

/** Under Lost and Reduction a smaller figure is the better outcome, so a fall is not painted as a warning. */
const FALL_IS_GOOD_CATEGORIES: ReadonlySet<string> = new Set(["Lost", "Reduction"]);

function FigureRow({ row, category }: { row: BucketRow; category: string }) {
  const bold = row.kind === "total";
  return (
    <ListingTable.Row>
      <ListingTable.Cell scope="row" sx={{ ...stickyFirstColumnSx, ...(bold ? totalRowSx : undefined) }}>
        {row.label}
      </ListingTable.Cell>
      {row.cells.map((cell, index) => (
        <ListingTable.Cell
          key={index}
          align="right"
          sx={{
            ...(bold ? totalRowSx : undefined),
            color: row.kind === "yoy" ? "text.secondary" : undefined,
            ...(row.kind === "yoy" || bold ? negativeFigureSx(cell.value, { fallIsGood: row.kind === "yoy" && FALL_IS_GOOD_CATEGORIES.has(category) }) : undefined),
          }}
        >
          {cell.text}
        </ListingTable.Cell>
      ))}
    </ListingTable.Row>
  );
}
