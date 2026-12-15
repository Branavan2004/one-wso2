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

import ScrollToTop from "../components/ScrollToTop";
import BrandBar from "../components/BrandBar";
import AdminPageHeader from "../components/AdminPageHeader";
import { NIGHT_CANVAS_SX } from "../flight/bold";
import { useCallback, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Box, Button, Chip, CircularProgress, FormControlLabel, Grid, Paper, Skeleton, Snackbar, Stack, Switch, Tooltip, Typography } from "@wso2/oxygen-ui";
import { ChartColumnIcon, DownloadIcon, EyeIcon, RefreshCwIcon } from "@wso2/oxygen-ui-icons-react";
import { useAsgardeoUser } from "@hooks/useAsgardeoUser";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { ROOT } from "../api/flightDeckClient";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";
import { useFlightDeckAdminGate } from "../admin/useFlightDeckAdminGate";
import type { CardScope } from "../insights/cardScope";
import { capturePage, hasCutOffTable, makeExportCopy, withTimeout } from "../insights/exportCapture";
import { buildExportModel, exportedAtLabel, exporterLabel, filterLines, type ExportCardId } from "../insights/exportModel";
import { markerNumbers, ViewReportContext, type ExportView } from "../insights/exportView";
import { saveInsightsPdf } from "../insights/exportPdf";
import FilterFields from "../insights/FilterFields";
import { DEFAULT_FILTERS, describePeriod, isNarrowed, type InsightsFilters } from "../insights/insightsFilters";
import { routeOptions } from "../insights/insightsParse";
import KpiRow from "../insights/KpiRow";
import { Footnote } from "../insights/kit";
import { LeaderboardCard, PeakCard, RegionalCard, SearchesCard, TopContentCard } from "../insights/ListCards";
import TrendCard from "../insights/TrendCard";
import { failedCardBlocksExport, useInsightsExport, useInsightsRoutes, useToday } from "../insights/useInsights";
import { withFlightScope } from "../flight/FlightScope";

type CardId = ExportCardId;

const TIME_KEY = "flight-deck-insights-show-time";
const CAPTURE_TIMEOUT_MS = 90_000;
const readShowTime = (): boolean => {
  try {
    return window.localStorage.getItem(TIME_KEY) === "true";
  } catch {
    return false;
  }
};

function InsightsPage() {
  const { configured, userSub } = useFlightDeckBasis();
  const gate = useFlightDeckAdminGate(true);
  const queryClient = useQueryClient();
  const today = useToday();
  const [filters, setFilters] = useState<InsightsFilters>(DEFAULT_FILTERS);
  const [own, setOwn] = useState<Partial<Record<CardId, InsightsFilters>>>({});
  const [showTime, setShowTime] = useState<boolean>(readShowTime);
  const user = useAsgardeoUser();
  const exportData = useInsightsExport();
  const [exporting, setExporting] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<ExportView>({});
  const [message, setMessage] = useState<{ text: string; severity: "success" | "error" | "warning" } | null>(null);
  const routesQuery = useInsightsRoutes();
  const options = useMemo(() => (routesQuery.data ? routeOptions(routesQuery.data) : undefined), [routesQuery.data]);
  const routes = useMemo(() => ({ options, loading: routesQuery.isPending, failed: routesQuery.isError }), [options, routesQuery.isPending, routesQuery.isError]);

  const scopeFor = useCallback(
    (id: CardId): CardScope => ({
      filters: own[id] ?? filters,
      own: Boolean(own[id]),
      setOwn: (f) =>
        setOwn((cur) => {
          const next = { ...cur };
          if (f) next[id] = f;
          else delete next[id];
          return next;
        }),
      routes,
      today,
      showTime,
    }),
    [own, filters, routes, today, showTime],
  );

  const toggleTime = (on: boolean) => {
    setShowTime(on);
    try {
      window.localStorage.setItem(TIME_KEY, String(on));
    } catch {
      // The choice just doesn't outlast this visit.
    }
  };
  const refresh = () => void queryClient.invalidateQueries({ queryKey: [ROOT, userSub, "insights"], refetchType: "all" });
  const exportPdf = async () => {
    // The picture is of what is on screen, so wait until the page is finished.
    const insights = { queryKey: [ROOT, userSub, "insights"] };
    if (queryClient.isFetching(insights) > 0) {
      setMessage({ text: "Please wait until every card has finished loading, then export again.", severity: "warning" });
      return;
    }
    if (queryClient.getQueryCache().findAll(insights).some((q) => failedCardBlocksExport(q) && q.getObserversCount() > 0)) {
      setMessage({ text: "Some cards could not be loaded. Reload the page and try again, so the file shows real numbers.", severity: "warning" });
      return;
    }
    if (pageRef.current && hasCutOffTable(pageRef.current)) {
      setMessage({ text: "Some tables are cut off because the window is too narrow. Make the window wider (or zoom out), then export again.", severity: "warning" });
      return;
    }
    setExporting(true);
    const at = new Date();
    // Taken now from the page as it is, with a copy kept off screen so the page stays usable while the file is made.
    const asked = { filters, own: { ...own }, view: { ...viewRef.current }, showTime, routes: routesQuery.data ?? [] };
    let copy: ReturnType<typeof makeExportCopy> | null = null;
    try {
      copy = pageRef.current
        ? makeExportCopy(pageRef.current, markerNumbers(showTime), { exportedBy: exporterLabel(user), exportedAt: exportedAtLabel(at), filterLines: filterLines(filters, today, asked.routes) })
        : null;
      const data = await exportData(asked.filters, (id) => asked.own[id] ?? asked.filters, { content: asked.view.content, leaders: asked.view.leaders, regions: asked.view.regions });
      const snapshot = copy ? await withTimeout(capturePage(copy.root), CAPTURE_TIMEOUT_MS) : null;
      await saveInsightsPdf(buildExportModel({ filters: asked.filters, ownFilters: asked.own, showTime: asked.showTime, routes: asked.routes, today, exportedAt: at, view: asked.view, data }), snapshot);
      setMessage({ text: "PDF downloaded.", severity: "success" });
    } catch {
      setMessage({ text: "Couldn't create the PDF, so nothing was downloaded. Try again.", severity: "error" });
    } finally {
      copy?.discard();
      setExporting(false);
    }
  };

  const hasOwn = Object.keys(own).length > 0;
  const reset = () => {
    setFilters(DEFAULT_FILTERS);
    setOwn({});
  };
  const filtered = isNarrowed(filters) || filters.period.kind !== DEFAULT_FILTERS.period.kind || hasOwn;

  let body: React.ReactNode;
  if (!configured) {
    body = (
      <Alert severity="info">
        Flight Deck isn&apos;t connected yet. Set <code>ONE_WSO2_SMART_SEARCH_BACKEND_URL</code> in <code>public/config.js</code> and reload.
      </Alert>
    );
  } else if (gate.isResolving) {
    body = <Box aria-busy="true" aria-label="Checking your access"><Skeleton variant="rectangular" height={160} sx={{ borderRadius: "14px" }} /></Box>;
  } else if (gate.isError) {
    body = <ErrorNotice severity="warning" onRetry={gate.retry}>Couldn&apos;t check your access to this screen.</ErrorNotice>;
  } else if (!gate.canViewInsights) {
    body = <Alert severity="info">Insights is for Flight Deck admins and the analytics viewer group.</Alert>;
  } else {
    body = (
      <Stack spacing={2}>
        <Paper variant="outlined" sx={{ p: 2, borderRadius: "14px" }}>
          <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: "wrap", alignItems: "flex-start" }}>
            <Box sx={{ flex: "1 1 280px", minWidth: 0, maxWidth: "100%" }}>
              <FilterFields value={filters} onChange={setFilters} routes={options} routesLoading={routes.loading} routesFailed={routes.failed} />
            </Box>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
              {filtered && <Button size="small" onClick={reset} sx={{ textTransform: "none" }}>Reset</Button>}
              <Button size="small" variant="outlined" startIcon={<RefreshCwIcon size={14} aria-hidden />} onClick={refresh} sx={{ textTransform: "none" }}>Refresh</Button>
              {gate.isAdmin && (
                <Button size="small" variant="outlined" data-export-hide disabled={exporting} startIcon={exporting ? <CircularProgress size={14} /> : <DownloadIcon size={14} aria-hidden />} onClick={() => void exportPdf()} sx={{ textTransform: "none" }}>
                  {exporting ? "Exporting…" : "Export PDF"}
                </Button>
              )}
            </Stack>
          </Stack>
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap", mt: 1.5 }}>
            <Typography variant="body2" color="text.secondary">
              Showing <Box component="span" sx={{ fontWeight: 600, color: "text.primary" }}>{describePeriod(filters.period, today)}</Box>
            </Typography>
            {filters.pageRoute && <Chip size="small" variant="outlined" label={`Page: ${filters.pageRoute}`} />}
            {filters.regions.length > 0 && <Chip size="small" variant="outlined" label={`Regions: ${filters.regions.join(", ")}`} />}
            {filters.teams.length > 0 && <Chip size="small" variant="outlined" label={`Teams: ${filters.teams.join(", ")}`} />}
            {filters.emails.length > 0 && <Chip size="small" variant="outlined" label={`${filters.emails.length} ${filters.emails.length === 1 ? "person" : "people"}`} />}
            {hasOwn && <Chip size="small" variant="outlined" color="info" label={`${Object.keys(own).length} ${Object.keys(own).length === 1 ? "card has" : "cards have"} their own filter`} />}
            <Box sx={{ flex: 1 }} />
            <Tooltip title="Shows time spent on pages, and ranks by it. Off to start with; your choice is kept in this browser.">
              <FormControlLabel control={<Switch size="small" checked={showTime} onChange={(_, on) => toggleTime(on)} />} label={<Typography variant="body2">Show time spent</Typography>} sx={{ mr: 0 }} />
            </Tooltip>
          </Stack>
        </Paper>

        <Box>
          <KpiRow filters={filters} showTime={showTime} />
          <Footnote>What admins and the analytics viewer group do is not counted in any number here. Nothing is counted before 21 Aug 2026.</Footnote>
        </Box>

        <Grid container spacing={2}>
          <Grid size={12}><TrendCard scope={scopeFor("trend")} /></Grid>
          <Grid size={{ xs: 12, lg: 7 }}><TopContentCard scope={scopeFor("content")} /></Grid>
          <Grid size={{ xs: 12, lg: 5 }}><LeaderboardCard scope={scopeFor("leaders")} /></Grid>
          <Grid size={12}><RegionalCard scope={scopeFor("regions")} /></Grid>
          <Grid size={{ xs: 12, lg: 6 }}><PeakCard scope={scopeFor("peak")} /></Grid>
          <Grid size={{ xs: 12, lg: 6 }}><SearchesCard scope={scopeFor("searches")} /></Grid>
        </Grid>
      </Stack>
    );
  }

  return (
    <ViewReportContext.Provider value={viewRef}>
    <Box sx={{ position: "relative", flex: "1 0 auto", m: -3, p: 3, pb: 6, minWidth: 0, overflowX: "clip", ...NIGHT_CANVAS_SX }}>
    <Box sx={{ width: "100%", maxWidth: 1400, mx: "auto" }}>
      <ScrollToTop />
      <BrandBar />
      <Box ref={pageRef} sx={{ ...NIGHT_CANVAS_SX, bgcolor: "background.default" }}>
      <AdminPageHeader
        icon={ChartColumnIcon}
        title="Insights"
        text="How Flight Deck is used: who visits, what they open and what they search for."
        aside={configured && !gate.isResolving && gate.canViewInsights && !gate.isAdmin ? (
          <Tooltip title="You can read Insights but not change or export anything.">
            <Chip size="small" variant="outlined" icon={<EyeIcon size={14} aria-hidden />} label="Read-only" />
          </Tooltip>
        ) : undefined}
      />
      {body}
      </Box>
      <Snackbar open={message !== null} autoHideDuration={6000} onClose={() => setMessage(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {message ? <Alert severity={message.severity} variant="filled" onClose={() => setMessage(null)}>{message.text}</Alert> : undefined}
      </Snackbar>
    </Box>
    </Box>
    </ViewReportContext.Provider>
  );
}

export default withFlightScope(InsightsPage);
