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


import { Fragment, useMemo, useState } from "react";
import { ButtonBase, Card, LinearProgress, ListingTable, Stack, Typography } from "@wso2/oxygen-ui";
import { ChevronDownIcon, ChevronRightIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useMisAppConfigs } from "../api/useMisAppConfigs";
import { useTopLineDiscounts } from "../api/useTopLineDiscounts";
import { misExportFilename, misFilenameWord } from "../export/misExportFilename";
import MisExportMenu from "./MisExportMenu";
import { analysisSurfaceSx, cssVar } from "./misLookTokens";
import TopLineSelectFilter from "./TopLineSelectFilter";
import TopLineTable, { stickyFirstColumnSx, tableMinWidth } from "./TopLineTable";
import {
  OPPORTUNITY_TYPE_OPTIONS,
  RECURRING_OPTIONS,
  SALES_CHANNEL_OPTIONS,
  SECTION_GROUPS,
  discountPeriods,
  sectionsInResponse,
  summarizeDiscountResponse,
} from "./topLineDiscounts";
import { discountsTableModel, type DiscountBlock, type DiscountColumn } from "./topLineDiscountsTable";
import { discountsExportHeading, discountsWorkbook } from "./topLineDiscountsWorkbook";
import { GLOBAL_REGION, plainOptions } from "./topLineRegionMenus";
import { useQueryState } from "../util/useQueryState";

// Discounts Provided: bookings, discount and net bookings per fiscal year and the
// year in progress, by Opportunity Type, Recurring or not, Sales Channel and Region.
// Software and Cloud show as one Software + Cloud section that unfolds to each, and
// PSO as its own. Ported from the MIS app's `DiscountsProvided`.
//
// The tab exists only while the service switches it on and the reader holds 456 (see
// `useMisGate`); the page decides that. A request the service refuses shows a failure
// with a retry and no table, because no figures would read as no discounts.

const TONE_COLOR = { up: "success.main", down: "error.main" } as const;

const valuesOf = (options: readonly { value: string }[]) => options.map(({ value }) => value);
const OPPORTUNITY_TYPE_VALUES = valuesOf(OPPORTUNITY_TYPE_OPTIONS);
const RECURRING_VALUES = valuesOf(RECURRING_OPTIONS);
const SALES_CHANNEL_VALUES = valuesOf(SALES_CHANNEL_OPTIONS);

const allGroupsUnfolded = Object.fromEntries(SECTION_GROUPS.map(({ key }) => [key, true]));

export default function TopLineDiscountsTab() {
  // Read once per mount: a value that moved mid-session would re-key the request at midnight Pacific.
  const periods = useMemo(() => discountPeriods(), []);
  const [opportunityType, setOpportunityType] = useQueryState("discounts", "opportunityType", "all", OPPORTUNITY_TYPE_VALUES);
  const [recurring, setRecurring] = useQueryState("discounts", "recurring", "all", RECURRING_VALUES);
  const [salesChannel, setSalesChannel] = useQueryState("discounts", "salesChannel", "all", SALES_CHANNEL_VALUES);
  const [region, setRegion] = useQueryState<string>("discounts", "region", GLOBAL_REGION);
  // Never reset: a group stays unfolded across filter changes, including through a filter where it cannot fold, as Finance asked.
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const configs = useMisAppConfigs();
  const { rows, isLoading, isError, errorMessage, retry } = useTopLineDiscounts(periods, {
    opportunityType,
    recurring,
    salesChannel,
    region,
  });

  const { table, exportTable } = useMemo(() => {
    if (!rows) return { table: undefined, exportTable: undefined };
    const base = { periods, summary: summarizeDiscountResponse(periods, rows), sections: sectionsInResponse(rows) };
    return {
      table: discountsTableModel({ ...base, expandedGroups }),
      exportTable: discountsTableModel({ ...base, expandedGroups: allGroupsUnfolded }),
    };
  }, [rows, periods, expandedGroups]);

  const regionOptions = useMemo(
    () => plainOptions([GLOBAL_REGION, ...configs.taxonomy.salesRegions]),
    [configs.taxonomy.salesRegions],
  );
  const labelOf = (options: readonly { value: string; label: string }[], value: string) =>
    options.find((option) => option.value === value)?.label ?? value;
  const filterWords = [
    `Opp Type: ${labelOf(OPPORTUNITY_TYPE_OPTIONS, opportunityType)}`,
    `Rec vs Non Rec: ${labelOf(RECURRING_OPTIONS, recurring)}`,
    `Sales Channel: ${labelOf(SALES_CHANNEL_OPTIONS, salesChannel)}`,
    `Region: ${region}`,
  ];

  return (
    <Stack spacing={2}>
      {isLoading && <LinearProgress aria-label="Loading discount summary" />}
      {isError && (
        <ErrorNotice onRetry={retry}>Couldn&apos;t load the discount summary. {errorMessage}</ErrorNotice>
      )}
      {configs.isError && (
        <ErrorNotice onRetry={configs.retry}>Couldn&apos;t load the region list. {configs.errorMessage}</ErrorNotice>
      )}

      <Card sx={(theme) => ({ ...analysisSurfaceSx(theme), p: 2 })}>
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={2}
          sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", md: "center" }, mb: 2 }}
        >
          <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: "wrap" }}>
            <TopLineSelectFilter id="top-line-discounts-opp-type" label="Opp Type" value={opportunityType} options={OPPORTUNITY_TYPE_OPTIONS} onChange={setOpportunityType} />
            <TopLineSelectFilter id="top-line-discounts-recurring" label="Rec vs Non Rec" value={recurring} options={RECURRING_OPTIONS} onChange={setRecurring} />
            <TopLineSelectFilter id="top-line-discounts-channel" label="Sales Channel" value={salesChannel} options={SALES_CHANNEL_OPTIONS} onChange={setSalesChannel} />
            <TopLineSelectFilter id="top-line-discounts-region" label="Region" value={region} options={regionOptions} onChange={setRegion} />
          </Stack>
          {exportTable && (
            <MisExportMenu
              scale="thousands"
              heading={() => discountsExportHeading({ periods, filters: filterWords })}
              workbook={() => discountsWorkbook({ ...exportTable, filters: filterWords })}
              filename={() =>
                misExportFilename([
                  "top_line",
                  "discounts_provided",
                  misFilenameWord(labelOf(OPPORTUNITY_TYPE_OPTIONS, opportunityType)),
                  misFilenameWord(labelOf(RECURRING_OPTIONS, recurring)),
                  misFilenameWord(labelOf(SALES_CHANNEL_OPTIONS, salesChannel)),
                  misFilenameWord(region),
                ])
              }
            />
          )}
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
          Bookings and discount in USD &apos;000, by segment.
        </Typography>

        {table && (
          <TopLineTable label="Discounts provided by segment" minWidth={tableMinWidth(table.columns.length)}>
            <DiscountsHead columns={table.columns} />
            <ListingTable.Body>
              {table.blocks.length === 0 && (
                <ListingTable.Row>
                  <ListingTable.Cell colSpan={table.columns.length + 1}>
                    <Typography variant="body2" color="text.secondary">
                      No closed-won bookings match these filters.
                    </Typography>
                  </ListingTable.Cell>
                </ListingTable.Row>
              )}
              {table.blocks.map((block) => (
                <BlockRows
                  key={block.key}
                  block={block}
                  columns={table.columns}
                  onToggle={() => setExpandedGroups((current) => ({ ...current, [block.key]: !block.expanded }))}
                />
              ))}
            </ListingTable.Body>
          </TopLineTable>
        )}
      </Card>
    </Stack>
  );
}

function DiscountsHead({ columns }: { columns: readonly DiscountColumn[] }) {
  const periodColumns = columns.filter((column) => column.kind === "period");
  const yoyColumns = columns.filter((column) => column.kind === "yoy");
  return (
    <ListingTable.Head>
      <ListingTable.Row>
        <ListingTable.Cell scope="col" rowSpan={2} sx={{ ...stickyFirstColumnSx, zIndex: 3 }}>
          Segment
        </ListingTable.Cell>
        {periodColumns.map((column) => (
          <ListingTable.Cell key={column.key} scope="col" rowSpan={2} align="right">
            {column.label}
          </ListingTable.Cell>
        ))}
        {yoyColumns.length > 0 && (
          <ListingTable.Cell scope="colgroup" colSpan={yoyColumns.length} align="center">
            YoY %
          </ListingTable.Cell>
        )}
      </ListingTable.Row>
      {yoyColumns.length > 0 && (
        <ListingTable.Row>
          {yoyColumns.map((column) => (
            <ListingTable.Cell key={column.key} scope="col" align="right">
              {column.label}
            </ListingTable.Cell>
          ))}
        </ListingTable.Row>
      )}
    </ListingTable.Head>
  );
}

function BlockRows({ block, columns, onToggle }: { block: DiscountBlock; columns: readonly DiscountColumn[]; onToggle: () => void }) {
  const heading = (
    <Typography component="span" variant="body2" sx={{ fontWeight: 700 }}>
      {block.label}
    </Typography>
  );
  return (
    <Fragment>
      <ListingTable.Row>
        <ListingTable.Cell colSpan={columns.length + 1} sx={{ ...stickyFirstColumnSx, bgcolor: "action.hover", pl: block.nested ? 4 : undefined }}>
          {block.foldable ? (
            <ButtonBase
              onClick={onToggle}
              aria-expanded={block.expanded}
              sx={{
                gap: 0.5,
                borderRadius: 1,
                pr: 0.5,
                "&.Mui-focusVisible": { outline: `2px solid ${cssVar("primary-main")}`, outlineOffset: 2 },
              }}
            >
              {block.expanded ? <ChevronDownIcon size={16} aria-hidden /> : <ChevronRightIcon size={16} aria-hidden />}
              {heading}
            </ButtonBase>
          ) : (
            heading
          )}
        </ListingTable.Cell>
      </ListingTable.Row>
      {block.rows.map((row) => (
        <ListingTable.Row key={row.key}>
          <ListingTable.Cell scope="row" sx={{ ...stickyFirstColumnSx, pl: block.nested ? 4 : undefined, fontWeight: row.key === "percent" ? 700 : undefined }}>
            {row.label}
          </ListingTable.Cell>
          {row.cells.map((cell, index) => (
            <ListingTable.Cell
              key={columns[index].key}
              align="right"
              sx={{
                fontWeight: row.key === "percent" ? 700 : undefined,
                borderTop: row.key === "percent" ? 2 : undefined,
                color: cell.tone ? TONE_COLOR[cell.tone] : columns[index].kind === "yoy" ? "text.secondary" : undefined,
              }}
            >
              {cell.text}
            </ListingTable.Cell>
          ))}
        </ListingTable.Row>
      ))}
    </Fragment>
  );
}
