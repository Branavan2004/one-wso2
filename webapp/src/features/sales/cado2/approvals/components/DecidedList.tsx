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

import { useState, type JSX } from "react";
import { Link as RouterLink, useNavigate } from "react-router";
import {
  Box,
  Button,
  InputAdornment,
  Link,
  Paper,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableRow,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { HistoryIcon, SearchIcon } from "@wso2/oxygen-ui-icons-react";
import EmptyState from "@features/sales/cado2/components/empty-state/EmptyState";
import StatusChip from "@features/sales/cado2/components/status-chip/StatusChip";
import SortableHead from "@features/sales/cado2/components/list-table/SortableHead";
import { LIST_CELL, type ListColumn, type ListSort } from "@features/sales/cado2/components/list-table/listTable";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { Choice } from "@features/sales/cado2/insights/components/ReportFilterBar";
import { useDecidedApprovals } from "@features/sales/cado2/approvals/api/useApprovalApi";
import type { DecidedApproval } from "@features/sales/cado2/approvals/api/approvalTypes";
import {
  DECIDED_DECISIONS,
  DECIDED_PAGE,
  DECIDED_PERIODS,
  DEFAULT_DECIDED_PERIOD,
  decidedQuery,
  type DecidedDecision,
  type DecidedFilters,
  type DecidedPeriod,
  type DecidedSort,
} from "@features/sales/cado2/approvals/model/decidedList";
import { STATUS_COLOR, STATUS_LABEL } from "@features/sales/cado2/quotes/lifecycle/lifecycle";
import { formatDate } from "@features/sales/cado2/quotes/form/draftForm";
import { cado2Paths } from "@features/sales/cado2/cado2Paths";
import { formatMoney } from "@features/sales/cado2/utils/money";
import { useDebouncedValue } from "@hooks/useDebouncedValue";

/** The quote's page at the version decided, with a back link to My Approvals. */
const quotePath = (it: DecidedApproval) => cado2Paths.quote(it.quoteId, "quote", true, it.versionNumber);

const COLUMNS: readonly ListColumn<DecidedSort>[] = [
  { label: "Quote", sort: "quote" },
  { label: "Account" },
  { label: "Your decision" },
  { label: "Decided", sort: "decided" },
  { label: "Value (TCV)", align: "right" },
  { label: "Quote now" },
];

/** One decision; clicking anywhere on it opens the quote at that version. */
function DecidedRow({ it }: { it: DecidedApproval }): JSX.Element {
  const navigate = useNavigate();
  const as = it.onBehalf ? `on behalf of ${it.roleLabel}` : `as ${it.roleLabel}`;
  return (
    <TableRow hover onClick={() => navigate(quotePath(it))} sx={{ cursor: "pointer", "& td": LIST_CELL }}>
      <TableCell>
        <Stack direction="row" spacing={0.75} alignItems="baseline">
          <Link
            component={RouterLink}
            to={quotePath(it)}
            underline="hover"
            color="inherit"
            onClick={(e) => e.stopPropagation()}
            sx={{ fontWeight: 600, fontFamily: "monospace", whiteSpace: "nowrap" }}
          >
            {it.quoteNumber}
          </Link>
          <Typography variant="caption" color="text.secondary">
            v{it.versionNumber}
          </Typography>
        </Stack>
      </TableCell>
      <TableCell sx={{ maxWidth: 260 }}>
        <Typography variant="body2" noWrap title={it.accountName ?? undefined}>
          {it.accountName ?? "No account"}
        </Typography>
        <Typography variant="caption" color="text.secondary" component="div" noWrap>
          {it.opportunityName ?? "No opportunity"}
        </Typography>
      </TableCell>
      <TableCell>
        <StatusChip
          color={it.decision === "APPROVED" ? "success" : "error"}
          label={it.decision === "APPROVED" ? "Approved" : "Returned"}
        />
        <Typography variant="caption" color="text.secondary" component="div" noWrap>
          {as}
        </Typography>
      </TableCell>
      <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDate(it.decidedAt.slice(0, 10))}</TableCell>
      <TableCell align="right" sx={{ whiteSpace: "nowrap", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
        {it.currencyIsoCode ? `${it.currencyIsoCode} ${formatMoney(it.tcv)}` : formatMoney(it.tcv)}
      </TableCell>
      <TableCell sx={{ whiteSpace: "nowrap" }}>
        <StatusChip color={STATUS_COLOR[it.quoteStatus]} label={STATUS_LABEL[it.quoteStatus]} />
        {it.latestVersion !== it.versionNumber ? (
          <Typography variant="caption" color="text.secondary" component="div">
            Version {it.latestVersion}
          </Typography>
        ) : null}
      </TableCell>
    </TableRow>
  );
}

/**
 * "Decided by you" (D195): every approval step the caller approved or
 * returned, newest first, read from the server a page at a time. A decision
 * carried over to a resubmission shows once; one Deal Desk gave on behalf of
 * an approver shows for the Deal Desk member.
 */
export default function DecidedList({ regions }: { regions: readonly { value: string; label: string }[] }): JSX.Element {
  const [filters, setFilters] = useState<DecidedFilters>({
    period: DEFAULT_DECIDED_PERIOD,
    decision: "",
    region: "",
    search: "",
    sort: "decided",
    order: "desc",
    page: 0,
  });
  // A change of filter goes back to the first page.
  const change = (patch: Partial<DecidedFilters>) => setFilters((f) => ({ ...f, page: 0, ...patch }));
  const search = useDebouncedValue(filters.search, 300);
  const decided = useDecidedApprovals(decidedQuery({ ...filters, search }));
  const items = decided.data?.items ?? [];
  const total = decided.data?.total ?? 0;
  const sort: ListSort<DecidedSort> = { key: filters.sort, dir: filters.order };
  const filtered = filters.decision !== "" || filters.region !== "" || search.trim() !== "";

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
      <Stack
        direction="row"
        alignItems="center"
        useFlexGap
        sx={{ px: 2, py: 1.25, columnGap: 2, rowGap: 1.25, flexWrap: "wrap", borderBottom: 1, borderColor: "divider" }}
      >
        <Choice<DecidedPeriod> label="Period" value={filters.period} options={DECIDED_PERIODS} onChange={(period) => change({ period })} width={150} />
        <Choice<DecidedDecision> label="Decision" value={filters.decision} options={DECIDED_DECISIONS} onChange={(decision) => change({ decision })} width={150} />
        <Choice label="Region" value={filters.region} options={regions} onChange={(region) => change({ region })} width={150} />
        <TextField
          size="small"
          placeholder="Search quote, account, opportunity or submitter"
          value={filters.search}
          onChange={(e) => change({ search: e.target.value })}
          sx={{ order: { xs: 3, md: 0 }, ml: { md: "auto" }, width: { xs: "100%", md: 360 } }}
          slotProps={{
            htmlInput: { "aria-label": "Search your decisions" },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon size={16} />
                </InputAdornment>
              ),
            },
          }}
        />
      </Stack>

      {decided.isPending ? (
        <Box sx={{ p: 2 }} aria-label="Loading your decisions">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} variant="rounded" height={36} sx={{ my: 1 }} />
          ))}
        </Box>
      ) : decided.error ? (
        <Box sx={{ p: 2 }}>
          <ErrorNotice error={decided.error} onRetry={() => void decided.refetch()} retrying={decided.isFetching}>
            Couldn&apos;t load your decisions.
          </ErrorNotice>
        </Box>
      ) : items.length === 0 ? (
        <Box sx={{ p: 3 }}>
          <EmptyState
            icon={filtered ? <SearchIcon size={28} /> : <HistoryIcon size={26} />}
            title={filtered ? "No decisions match" : "No decisions in this period"}
            body={
              filtered
                ? "Try other filters or another search."
                : filters.period === ""
                  ? "Quotes you approve or return appear here."
                  : "Choose a longer period to see earlier decisions."
            }
          />
        </Box>
      ) : (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small" aria-label="Decided by you">
            <SortableHead
              columns={COLUMNS}
              sort={sort}
              onSort={(s) => change({ sort: s.key, order: s.dir })}
            />
            <TableBody>
              {items.map((it) => (
                <DecidedRow key={it.stepId} it={it} />
              ))}
            </TableBody>
          </Table>
        </Box>
      )}

      {total > 0 ? (
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2, py: 1.25, borderTop: 1, borderColor: "divider" }}>
          <Typography variant="body2" color="text.secondary">
            {`${filters.page * DECIDED_PAGE + 1}–${Math.min((filters.page + 1) * DECIDED_PAGE, total)} of ${total.toLocaleString()}`}
          </Typography>
          <Stack direction="row" spacing={1}>
            <Button size="small" variant="outlined" disabled={filters.page === 0} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}>
              Previous
            </Button>
            <Button
              size="small"
              variant="outlined"
              disabled={(filters.page + 1) * DECIDED_PAGE >= total}
              onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
            >
              Next
            </Button>
          </Stack>
        </Stack>
      ) : null}
    </Paper>
  );
}
