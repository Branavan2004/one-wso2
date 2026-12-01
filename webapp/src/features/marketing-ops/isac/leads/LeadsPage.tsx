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

import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Alert, Box, Button, CircularProgress, Pagination, Snackbar, Typography } from "@wso2/oxygen-ui";
import { WandSparkles, X } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useAccessToken } from "@hooks/useAccessToken";
import { saveBlob } from "../../events/lib/download";
import type { IsacLeadRow } from "../api/isacTypes";
import {
  fetchIsacLeadExport,
  useIsacBulkRun,
  useIsacLeadFacets,
  useIsacLeadFunnel,
  useIsacLeads,
  useIsacRegionMap,
  useIsacSubdivisions,
  useStartIsacBulkEnrich,
} from "../api/useIsac";
import IsacShell from "../components/IsacShell";
import { isacErrorMessage } from "../lib/isacError";
import { leadName } from "../lib/leadFormat";
import { BulkEnrichProgress, ConfirmBulkEnrichDialog, MAX_BULK } from "./BulkEnrich";
import EnrichLeadDialog from "./EnrichLeadDialog";
import LeadFilterBar from "./LeadFilterBar";
import LeadFunnel from "./LeadFunnel";
import LeadTable from "./LeadTable";
import {
  LEADS_PAGE_SIZE,
  type LeadFilterKey,
  leadExportParams,
  leadFunnelParams,
  leadListParams,
  readLeadFilters,
  writeLeadFilters,
} from "./leadFilters";

// ISAC → Leads, ported from ISAC's own Leads page: the funnel, the filtered list,
// CSV export, and single and bulk enrichment.
export default function IsacLeadsPage() {
  return (
    <IsacShell
      title="Leads"
      subtitle="Every lead with its funnel stage, region and enrichment state. Filter, export, and enrich them from Apollo, ZoomInfo and AI."
    >
      <LeadsScreen />
    </IsacShell>
  );
}

function LeadsScreen() {
  const [sp, setSp] = useSearchParams();
  const filters = readLeadFilters(sp);
  const listParams = leadListParams(filters);

  const leads = useIsacLeads(listParams);
  const funnel = useIsacLeadFunnel(leadFunnelParams(filters));
  const facets = useIsacLeadFacets();
  const regionMap = useIsacRegionMap();
  const subdivisions = useIsacSubdivisions();

  const setFilters = (patch: Partial<Record<LeadFilterKey, string>>) =>
    setSp(writeLeadFilters({ ...filters, ...patch, page: 1 }), { replace: true });
  const setPage = (page: number) => setSp(writeLeadFilters({ ...filters, page }), { replace: true });
  const pickStage = (stage: string) => setFilters({ stage: filters.stage === stage ? "" : stage });

  // The selection belongs to the page of results it was made on: a new page or
  // filter starts with nothing selected. Cleared for good the moment the list
  // changes (React's "adjust state during render" pattern, not an effect), so
  // going back to an earlier filter doesn't bring its old selection back.
  const listKey = listParams.toString();
  const [selection, setSelection] = useState<{ key: string; ids: Set<number> }>({
    key: listKey,
    ids: new Set(),
  });
  if (selection.key !== listKey) setSelection({ key: listKey, ids: new Set() });
  const selected = selection.key === listKey ? selection.ids : new Set<number>();
  const rows = leads.data?.items ?? [];
  // While the next page or filter loads, the table still shows the previous list's
  // rows. Ticking one then would store a lead that isn't on the list being loaded,
  // so selection is held until the new rows arrive.
  const selectionLocked = leads.isPlaceholderData;
  const toggle = (id: number) => {
    if (selectionLocked) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelection({ key: listKey, ids: next });
  };
  const toggleAll = () => {
    if (selectionLocked) return;
    const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
    setSelection({
      key: listKey,
      ids: allOnPage ? new Set() : new Set(rows.slice(0, MAX_BULK).map((r) => r.id)),
    });
  };
  const clearSelection = () => setSelection({ key: listKey, ids: new Set() });

  // Single-lead enrichment.
  const [enriching, setEnriching] = useState<IsacLeadRow | null>(null);

  // Bulk enrichment.
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [bulkRunId, setBulkRunId] = useState<string | null>(null);
  const startBulk = useStartIsacBulkEnrich();
  const bulkRun = useIsacBulkRun(bulkRunId);
  // A failed poll means the run's state is unknown, so it doesn't hold back a new run.
  const bulkRunning =
    bulkRunId !== null && !bulkRun.isError && (bulkRun.data?.status ?? "running") === "running";
  const runBulk = () =>
    startBulk.mutate(Array.from(selected).slice(0, MAX_BULK), {
      onSuccess: (r) => {
        setConfirmBulk(false);
        clearSelection();
        setBulkRunId(r.run_id);
      },
      onError: () => setConfirmBulk(false),
    });

  // CSV export.
  const getAccessToken = useAccessToken();
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const exportCsv = async (format: "isac" | "linkedin") => {
    setExporting(true);
    try {
      const r = await fetchIsacLeadExport(leadExportParams(filters, format), await getAccessToken());
      saveBlob(r.blob, r.filename ?? "leads-export.csv");
      setExportMsg(
        r.truncated
          ? `Downloaded the first 50,000 of ${r.total?.toLocaleString()} leads. Narrow the filters for the rest.`
          : `Downloaded ${r.total?.toLocaleString() ?? "the"} leads as CSV.`,
      );
    } catch (err) {
      setExportMsg(`CSV export failed. ${isacErrorMessage(err)}`);
    } finally {
      setExporting(false);
    }
  };

  const total = leads.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / LEADS_PAGE_SIZE));

  // A link can ask for a page past the end (page=99 of 1), which returns no rows
  // and reads as "No leads match". Once this list's own answer is in (never a
  // previous list's placeholder total), move the URL to the last real page.
  const pageTooFar = leads.isSuccess && !leads.isPlaceholderData && filters.page > pageCount;
  useEffect(() => {
    if (pageTooFar) setSp(writeLeadFilters({ ...filters, page: pageCount }), { replace: true });
    // `filters` is rebuilt from the URL each render; the two values below decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageTooFar, pageCount]);

  return (
    <Box>
      {funnel.isError ? (
        <ErrorNotice onRetry={() => void funnel.refetch()} sx={{ mb: 2 }}>
          Couldn't load the lead funnel. {isacErrorMessage(funnel.error)}
        </ErrorNotice>
      ) : (
        <LeadFunnel
          stages={funnel.data}
          loading={funnel.isPending}
          selected={filters.stage}
          onSelect={pickStage}
        />
      )}

      <LeadFilterBar
        filters={filters}
        facets={facets.data}
        regionMap={regionMap.data}
        subdivisions={subdivisions.data}
        onChange={setFilters}
        onClear={() => setSp(new URLSearchParams(), { replace: true })}
        canExport={total > 0}
        exporting={exporting}
        onExport={(format) => void exportCsv(format)}
      />

      {startBulk.isError && (
        <Alert severity="error" onClose={() => startBulk.reset()} sx={{ mb: 2 }}>
          Couldn't start the bulk enrichment. {isacErrorMessage(startBulk.error)}
        </Alert>
      )}
      {bulkRunId !== null && (
        <BulkEnrichProgress
          run={bulkRun.data}
          error={bulkRun.error}
          retrying={bulkRun.isFetching}
          onRetry={() => void bulkRun.refetch()}
          onDismiss={() => setBulkRunId(null)}
        />
      )}

      {/* Selection bar: what the selected leads can have done to them. */}
      {selected.size > 0 && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1.5,
            mb: 1,
            px: 1.5,
            py: 0.75,
            borderRadius: 1.5,
            bgcolor: "action.selected",
          }}
        >
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {selected.size} selected
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Button size="small" startIcon={<X size={16} />} onClick={clearSelection}>
            Clear
          </Button>
          <Button
            size="small"
            variant="contained"
            startIcon={<WandSparkles size={16} />}
            disabled={bulkRunning}
            onClick={() => setConfirmBulk(true)}
          >
            Enrich selected
          </Button>
        </Box>
      )}

      <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", mb: 1 }}>
        <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
          {leads.isPending ? "Loading leads…" : `${total.toLocaleString()} leads`}
        </Typography>
        {leads.isFetching && !leads.isPending && <CircularProgress size={14} aria-label="Refreshing" />}
      </Box>

      {leads.isError ? (
        // A failed request is never shown as "no leads match".
        <ErrorNotice onRetry={() => void leads.refetch()} retrying={leads.isFetching}>
          Couldn't load leads. {isacErrorMessage(leads.error)}
        </ErrorNotice>
      ) : leads.isPending ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}>
          <CircularProgress size={22} />
        </Box>
      ) : rows.length === 0 ? (
        <Box sx={{ py: 5, textAlign: "center" }}>
          <Typography variant="body2">No leads match.</Typography>
          <Typography variant="body2" color="text.secondary">
            Change the search, filters or date range.
          </Typography>
        </Box>
      ) : (
        <LeadTable
          rows={rows}
          selected={selected}
          selectionDisabled={selectionLocked}
          onToggle={toggle}
          onToggleAll={toggleAll}
          onEnrich={setEnriching}
        />
      )}

      {pageCount > 1 && !leads.isError && (
        <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 2 }}>
          <Pagination
            count={pageCount}
            page={Math.min(filters.page, pageCount)}
            onChange={(_, p) => setPage(p)}
            size="small"
            shape="rounded"
            color="primary"
            disabled={leads.isFetching}
          />
        </Box>
      )}

      <EnrichLeadDialog
        leadId={enriching?.id ?? null}
        leadName={enriching ? leadName(enriching) : ""}
        onClose={() => setEnriching(null)}
      />
      <ConfirmBulkEnrichDialog
        open={confirmBulk}
        count={selected.size}
        starting={startBulk.isPending}
        onCancel={() => setConfirmBulk(false)}
        onConfirm={runBulk}
      />
      <Snackbar
        open={exportMsg !== null}
        autoHideDuration={6000}
        onClose={() => setExportMsg(null)}
        message={exportMsg}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      />
    </Box>
  );
}
