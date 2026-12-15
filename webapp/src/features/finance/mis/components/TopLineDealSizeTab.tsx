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
import { Card, LinearProgress, ListingTable, Stack, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useTopLineSnapshots } from "../api/useTopLineSnapshots";
import { misExportFilename, misFilenameWord } from "../export/misExportFilename";
import { useQueryState } from "../util/useQueryState";
import MisExportMenu from "./MisExportMenu";
import { analysisSurfaceSx, negativeFigureSx, totalRowSx } from "./misLookTokens";
import TopLineSelectFilter from "./TopLineSelectFilter";
import TopLineTable, { stickyFirstColumnSx, tableMinWidth } from "./TopLineTable";
import { summarizeBucketPeriods } from "./topLineBucketsTable";
import {
  ARR_CATEGORIES,
  EMPLOYEE_BUCKETS,
  MEASURE_FIELD,
  SALE_TYPE_OPTIONS,
  type ArrCategory,
  type SaleTypeValue,
} from "./topLineDealSize";
import { dealSizePeriods, dealSizeSnapshotDates, dealSizeTableModel, type DealSizeRow } from "./topLineDealSizeTable";
import { dealSizeExportHeading, dealSizeWorkbook } from "./topLineDealSizeWorkbook";
import { ALL_SUB_REGIONS, GLOBAL_REGION, plainOptions, useRegionMenus } from "./topLineRegionMenus";

// Deal Size VS Customer Size: for the newest closed period and the financial year
// before it, how ARR and the customers behind it break down by contract size
// against the employee count of the customer holding it. Ported from the MIS
// app's `DealSizeVsCustomerSize`.
//
// Only Region, Sub Region and whether the category is Exit decide which books are
// asked for. Sale Type and the other categories read the books already fetched.

const SCOPE = "dealSize";
const CATEGORY_OPTIONS = plainOptions(ARR_CATEGORIES);
const SALE_TYPE_VALUES = SALE_TYPE_OPTIONS.map((option) => option.value);

export default function TopLineDealSizeTab() {
  // Read once per mount: a value that moved mid-session would re-key every request at midnight Pacific.
  const periods = useMemo(() => dealSizePeriods(), []);
  const [region, setRegion] = useQueryState<string>(SCOPE, "region", GLOBAL_REGION);
  const [subRegion, setSubRegion] = useQueryState<string>(SCOPE, "subRegion", ALL_SUB_REGIONS);
  const [saleType, setSaleType] = useQueryState<SaleTypeValue>(SCOPE, "saleType", "ALL_BU", SALE_TYPE_VALUES);
  const [category, setCategory] = useQueryState<ArrCategory>(SCOPE, "category", "Exit", ARR_CATEGORIES);

  // Exit against the rest decides which books are needed, so New, Expansion, Reduction and Lost never refetch.
  const isExit = category === "Exit";
  const dates = useMemo(() => dealSizeSnapshotDates(periods, isExit ? "Exit" : "New"), [periods, isExit]);
  const snapshotPeriods = useMemo(() => dates.map(({ key, date }) => ({ label: key, asOf: date })), [dates]);

  const { snapshots, isLoading, retry } = useTopLineSnapshots(snapshotPeriods, {
    region: region === GLOBAL_REGION ? undefined : region,
    subRegion: subRegion === ALL_SUB_REGIONS ? undefined : subRegion,
  });
  const { regionOptions, subRegionOptions } = useRegionMenus({ snapshots, isLoading, region, subRegion });

  const books = useMemo(
    () => Object.fromEntries(snapshots.map((snapshot) => [snapshot.label, snapshot.accounts])),
    [snapshots],
  );
  const tables = useMemo(() => {
    const summaries = summarizeBucketPeriods({ periods, books, measureField: MEASURE_FIELD[saleType] });
    return periods.map((period, index) => {
      const summary = summaries[index][category];
      return { period, table: summary ? dealSizeTableModel(summary) : undefined };
    });
  }, [periods, books, saleType, category]);

  const failedDays = snapshots.filter((snapshot) => snapshot.isError).map((snapshot) => snapshot.label);
  const saleTypeLabel = SALE_TYPE_OPTIONS.find((option) => option.value === saleType)?.label ?? saleType;
  const exportPeriods = tables.flatMap(({ period, table }) => (table ? [{ label: period.label, table }] : []));

  return (
    <Stack spacing={2}>
      {isLoading && <LinearProgress aria-label="Loading deal size" />}
      {failedDays.length > 0 && (
        <ErrorNotice onRetry={retry}>Data unavailable for {failedDays.join(", ")}.</ErrorNotice>
      )}

      <Card sx={(theme) => ({ ...analysisSurfaceSx(theme), p: 2 })}>
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={2}
          sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", md: "center" }, mb: 2 }}
        >
          <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: "wrap" }}>
            <TopLineSelectFilter
              id="top-line-deal-size-region"
              label="Region"
              value={region}
              options={plainOptions(regionOptions)}
              onChange={(next) => {
                setRegion(next);
                if (subRegion !== ALL_SUB_REGIONS) setSubRegion(ALL_SUB_REGIONS);
              }}
            />
            <TopLineSelectFilter
              id="top-line-deal-size-sub-region"
              label="Sub Region"
              value={subRegion}
              options={plainOptions(subRegionOptions)}
              onChange={setSubRegion}
            />
            <TopLineSelectFilter
              id="top-line-deal-size-sale-type"
              label="Sale Type"
              value={saleType}
              options={SALE_TYPE_OPTIONS}
              onChange={(next) => setSaleType(next as SaleTypeValue)}
            />
            <TopLineSelectFilter
              id="top-line-deal-size-category"
              label="ARR Category"
              value={category}
              options={CATEGORY_OPTIONS}
              onChange={(next) => setCategory(next as ArrCategory)}
            />
          </Stack>
          {!isLoading && exportPeriods.length > 0 && (
            <MisExportMenu
              scale="thousands"
              heading={() =>
                dealSizeExportHeading({
                  periods: exportPeriods,
                  category,
                  filters: [`Region: ${region}`, `Sub Region: ${subRegion}`, `Sale Type: ${saleTypeLabel}`],
                })
              }
              workbook={() => dealSizeWorkbook({ periods: exportPeriods, category })}
              filename={() =>
                misExportFilename([
                  "top_line",
                  "deal_size_vs_customer_size",
                  misFilenameWord(category),
                  misFilenameWord(region),
                  misFilenameWord(saleTypeLabel),
                ])
              }
            />
          )}
        </Stack>

        {!isExit && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 2 }}>
            Every category except Exit is measured against 31 December of the prior year.
          </Typography>
        )}

        <Stack spacing={3}>
          {tables.map(({ period, table }) => (
            <section key={period.key} aria-label={period.label}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                {period.label}
              </Typography>
              {table ? (
                <TopLineTable label={`${period.label} by customer size`} minWidth={tableMinWidth(EMPLOYEE_BUCKETS.length + 1)}>
                  <ListingTable.Head>
                    <ListingTable.Row>
                      <ListingTable.Cell scope="col" sx={{ ...stickyFirstColumnSx, zIndex: 3 }}>
                        Customer size by no. employees
                      </ListingTable.Cell>
                      {table.columns.map((column) => (
                        <ListingTable.Cell key={column} scope="col" align="right">
                          {column}
                        </ListingTable.Cell>
                      ))}
                    </ListingTable.Row>
                  </ListingTable.Head>
                  <ListingTable.Body>
                    {table.sections.map((section) => (
                      <SectionRows key={section.title} title={section.title} rows={section.rows} columns={table.columns.length} />
                    ))}
                  </ListingTable.Body>
                </TopLineTable>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  {isLoading ? "Loading…" : "Data unavailable for this period."}
                </Typography>
              )}
            </section>
          ))}
        </Stack>
      </Card>
    </Stack>
  );
}

function SectionRows({ title, rows, columns }: { title: string; rows: readonly DealSizeRow[]; columns: number }) {
  return (
    <>
      <ListingTable.Row>
        <ListingTable.Cell colSpan={columns + 1} sx={{ ...stickyFirstColumnSx, fontWeight: 700 }}>
          {title}
        </ListingTable.Cell>
      </ListingTable.Row>
      {rows.map((row) => (
        <ListingTable.Row key={row.label}>
          <ListingTable.Cell scope="row" sx={{ ...stickyFirstColumnSx, ...(row.kind === "total" ? totalRowSx : undefined) }}>
            {row.label}
          </ListingTable.Cell>
          {row.cells.map((cell, index) => (
            <ListingTable.Cell
              key={index}
              align="right"
              sx={{
                // The last column is the row's own total.
                ...(row.kind === "total" ? totalRowSx : index === row.cells.length - 1 ? { fontWeight: 700 } : undefined),
                color: row.kind === "percent" ? "text.secondary" : undefined,
                ...negativeFigureSx(row.kind === "percent" ? null : cell.value),
              }}
            >
              {cell.text}
            </ListingTable.Cell>
          ))}
        </ListingTable.Row>
      ))}
    </>
  );
}
