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

import { useState } from "react";
import { Link as RouterLink } from "react-router";
import { Alert, Box, Link, MenuItem, Skeleton, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@wso2/oxygen-ui";
import { isEchoBackendConfigured, useDeals } from "../../meddpicc/api/useMeddpiccData";
import { SALES_REGIONS } from "../../meddpicc/util/salesRegions";
import { formatSalesforceDate } from "../../meddpicc/util/meddpiccFormat";
import type { DealSummary } from "../../meddpicc/types";
import { describeError, isForbidden } from "../../util/salesError";
import {
  CLOSING_SOON_DAYS,
  OVERVIEW_LIST_LIMIT,
  dealsByOwner,
  dealsByRegion,
  dealsNeedingAttention,
  mostCommonRegion,
  summariseDeals,
  type DealGroupRow,
  type DealShow,
} from "../util/overviewDeals";
import { dealListSx, opportunitiesPath, type OpportunitiesFilter } from "../util/dealListLayout";
import { DealLine, SeeAll, Stat } from "./DealParts";
import { useApprovalFlowAccess } from "../util/useApprovalFlowAccess";
import ApprovalFlowSection from "./ApprovalFlowSection";
import OverviewCard from "./OverviewCard";

const REGION_STORAGE_KEY = "sales-overview-region";

function readStoredRegion(): string | null {
  try {
    const value = window.localStorage.getItem(REGION_STORAGE_KEY);
    return value && SALES_REGIONS.includes(value) ? value : null;
  } catch {
    return null;
  }
}

function storeRegion(region: string) {
  try {
    window.localStorage.setItem(REGION_STORAGE_KEY, region);
  } catch {
    // Private mode or blocked storage: the choice only lasts for this visit.
  }
}

const valueText = (value: Record<string, number>) =>
  Object.entries(value)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => `${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}${currency ? ` ${currency}` : ""}`)
    .join(" · ") || "—";

function lastCallText(lastCallAt: string | null): string {
  return lastCallAt ? formatSalesforceDate(lastCallAt.slice(0, 10)) : "—";
}

/** A breakdown of open deals: per owner in a region, per region overall. */
function BreakdownTable({
  title,
  groupLabel,
  rows,
  showLastCall,
  base,
}: {
  title: string;
  groupLabel: string;
  rows: DealGroupRow[];
  showLastCall: boolean;
  base: OpportunitiesFilter;
}) {
  // A count opens that group's deals, narrowed to the slice the column counts.
  const rowFilter = (row: DealGroupRow, show?: DealShow): OpportunitiesFilter => ({
    ...base,
    owner: row.owner ?? base.owner,
    region: row.region ?? base.region,
    show,
  });
  const count = (row: DealGroupRow, n: number, show?: DealShow) =>
    n > 0 && (row.owner || row.region) ? (
      <Link component={RouterLink} to={opportunitiesPath(rowFilter(row, show))} underline="hover">
        {n}
      </Link>
    ) : (
      n
    );
  return (
    <OverviewCard title={title}>
      {rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No open deals.
        </Typography>
      ) : (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small" aria-label={title}>
            <TableHead>
              <TableRow>
                <TableCell>{groupLabel}</TableCell>
                <TableCell align="right">Open</TableCell>
                <TableCell align="right">Flagged</TableCell>
                <TableCell align="right">Proposals</TableCell>
                <TableCell align="right">Closing in {CLOSING_SOON_DAYS} days</TableCell>
                <TableCell align="right">Value</TableCell>
                {showLastCall ? <TableCell align="right">Last call</TableCell> : null}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.key}>
                  <TableCell component="th" scope="row">
                    {row.label}
                  </TableCell>
                  <TableCell align="right">{count(row, row.open)}</TableCell>
                  <TableCell align="right">{count(row, row.flagged, "attention")}</TableCell>
                  <TableCell align="right">{count(row, row.withProposals, "proposals")}</TableCell>
                  <TableCell align="right">{count(row, row.closingSoon, "closing")}</TableCell>
                  <TableCell align="right">{valueText(row.value)}</TableCell>
                  {showLastCall ? <TableCell align="right">{lastCallText(row.lastCallAt)}</TableCell> : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </OverviewCard>
  );
}

/** The numbers, the breakdown and the flagged deals for a list of open deals that are not just the caller's. */
function TeamDealsBody({
  deals,
  now,
  byRegion,
  scopeText,
  base,
}: {
  deals: DealSummary[];
  now: Date;
  byRegion: boolean;
  scopeText: string;
  /** The Opportunities filter that matches these deals. */
  base: OpportunitiesFilter;
}) {
  const link = (show?: DealShow) => opportunitiesPath({ ...base, show });
  const summary = summariseDeals(deals, now);
  const attention = dealsNeedingAttention(deals);
  return (
    <Stack spacing={2}>
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" } }}>
        <Stat label="Open deals" value={summary.open} to={link()} />
        <Stat label="Need attention" value={summary.needingAttention} to={link("attention")} />
        <Stat label="With proposals to review" value={summary.withProposals} to={link("proposals")} />
        <Stat label={`Closing in ${CLOSING_SOON_DAYS} days`} value={summary.closingSoon} to={link("closing")} />
      </Box>
      {byRegion ? (
        <BreakdownTable title="By region" groupLabel="Region" rows={dealsByRegion(deals, now)} showLastCall={false} base={base} />
      ) : (
        <BreakdownTable title="By owner" groupLabel="Owner" rows={dealsByOwner(deals, now)} showLastCall base={base} />
      )}
      <OverviewCard title="Needs attention" action={<SeeAll count={attention.length} to={link("attention")} />}>
        {attention.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            None of {scopeText} open deals is flagged.
          </Typography>
        ) : (
          <Box component="ul" sx={dealListSx}>
            {attention.slice(0, OVERVIEW_LIST_LIMIT).map((deal) => (
              <DealLine key={deal.opportunityId} deal={deal}>
                <Typography variant="caption" color="text.secondary" component="div">
                  {deal.ownerName ?? deal.ownerEmail ?? "No owner"}
                  {deal.salesRegion ? ` · ${deal.salesRegion}` : ""}
                </Typography>
                {(deal.flags ?? []).map((flag) => (
                  <Typography key={flag.code} variant="caption" component="div" sx={{ mt: 0.5 }}>
                    <Box component="span" sx={{ fontWeight: 700 }}>
                      {flag.title}.
                    </Box>{" "}
                    {flag.nextStep}
                  </Typography>
                ))}
              </DealLine>
            ))}
          </Box>
        )}
      </OverviewCard>
    </Stack>
  );
}

const Loading = () => (
  <Stack spacing={2} aria-busy="true" aria-label="Loading deals">
    <Skeleton variant="rectangular" height={72} sx={{ borderRadius: 1.5 }} />
    <Skeleton variant="rectangular" height={200} sx={{ borderRadius: 1.5 }} />
  </Stack>
);

/**
 * Every open deal in a Sales Region, by owner. The region starts as the one most of the
 * caller's own open deals are in (nothing says which region a person belongs to), can be changed
 * here, and is remembered in this browser.
 *
 * Read from `GET /deals?hideClosed=true&region=`, the same call as Opportunities with a region
 * chosen, and added up in the browser. Shows nothing when the Echo backend is not configured or
 * refuses the caller.
 */
export function RegionDealsSection({ now }: { now: Date }) {
  const configured = isEchoBackendConfigured();
  const [chosen, setChosen] = useState<string | null>(readStoredRegion);
  // Shares its cache entry with My deals, so switching views asks once.
  const mine = useDeals({ search: null, owner: null, stage: null, hideClosed: true, mine: true, region: null });
  // The quote approvals in a region do not depend on the Echo backend, so they stay when it is off or refuses.
  const approvals = useApprovalFlowAccess();
  const dealsAvailable = configured && !isForbidden(mine.error);
  const region = chosen ?? (dealsAvailable ? mostCommonRegion(mine.data?.items ?? []) : null);
  if (!dealsAvailable && !approvals) return null;

  const picker = (
    <TextField
      select
      size="small"
      label="Region"
      value={region ?? ""}
      onChange={(event) => {
        setChosen(event.target.value);
        storeRegion(event.target.value);
      }}
      sx={{ minWidth: 160, alignSelf: "flex-start" }}
    >
      {SALES_REGIONS.map((r) => (
        <MenuItem key={r} value={r}>
          {r}
        </MenuItem>
      ))}
    </TextField>
  );

  // Without a region the deals call would list every region, so wait for one to be known.
  if (region === null) {
    if (dealsAvailable && mine.isLoading) return <Loading />;
    return (
      <Stack spacing={2}>
        {picker}
        {!dealsAvailable ? (
          <Typography variant="body2" color="text.secondary">
            Pick the region to see its quote approvals.
          </Typography>
        ) : mine.error ? (
          <Alert severity="error">
            Your deals did not load, so no region could be chosen for you. {describeError(mine.error)} Pick a region to continue.
          </Alert>
        ) : (
          <Typography variant="body2" color="text.secondary">
            You own no open deals to take a region from. Pick the region to look at.
          </Typography>
        )}
      </Stack>
    );
  }
  return (
    <Stack spacing={2}>
      {picker}
      {/* Keyed by region so a new region never shows the previous region's deals while it loads. */}
      {dealsAvailable ? <RegionDeals key={region} region={region} now={now} /> : null}
      <ApprovalFlowSection key={`approvals-${region}`} region={region} />
    </Stack>
  );
}

/** The deals of one known region; a component of its own so the call is only made once a region is. */
function RegionDeals({ region, now }: { region: string; now: Date }) {
  const query = useDeals({ search: null, owner: null, stage: null, hideClosed: true, mine: false, region });
  if (isForbidden(query.error)) return null;
  if (query.error) return <Alert severity="error">The deals in {region} did not load. {describeError(query.error)}</Alert>;
  if (query.isLoading || !query.data) return <Loading />;
  return <TeamDealsBody deals={query.data.items} now={now} byRegion={false} scopeText={`${region}'s`} base={{ scope: "all", region }} />;
}

/**
 * Every open deal, by region. Read from `GET /deals?hideClosed=true` and added up in the
 * browser. Shows nothing when the Echo backend is not configured or refuses the caller.
 */
export function GlobalDealsSection({ now }: { now: Date }) {
  const configured = isEchoBackendConfigured();
  const query = useDeals({ search: null, owner: null, stage: null, hideClosed: true, mine: false, region: null });
  if (!configured || isForbidden(query.error)) return null;
  if (query.error) return <Alert severity="error">The deals did not load. {describeError(query.error)}</Alert>;
  if (query.isLoading || !query.data) return <Loading />;
  return <TeamDealsBody deals={query.data.items} now={now} byRegion scopeText="the" base={{ scope: "all" }} />;
}
