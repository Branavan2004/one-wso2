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

// ISAC data layer — the ISAC backend's endpoints as TanStack Query hooks.
//
// ISAC's own frontend drove these with useEffect + useState per page, with its own
// debounce, retry-with-backoff and polling loop. Each of those is a query key, a
// `retry` policy or a `refetchInterval` here.
//
// Lead data is org-wide, so only the identity query carries the user's `sub`; the
// list keys carry their serialized filters instead, so two filter sets are two
// caches and returning to one is instant.

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedGet, authedPost, fetchWithReauth, HttpError } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { foldIdentityError, useAsgardeoSub } from "@hooks/useAsgardeoSub";
import { isIsacBackendConfigured, isacServiceUrls as urls } from "@config/apiConfig";
import type {
  IsacApplyBody,
  IsacBulkRun,
  IsacDashboard,
  IsacFollowedCompany,
  IsacTrendMonth,
  IsacFunnelStage,
  IsacGeoMap,
  IsacHistoryKind,
  IsacHistoryPage,
  IsacLeadDetail,
  IsacLeadFacets,
  IsacLeadPage,
  IsacLeadSyncState,
  IsacMe,
  IsacPreview,
  IsacSyncRun,
} from "./isacTypes";

const ROOT = ["isac"] as const;
const LEADS = [...ROOT, "leads"] as const;

const KEY = {
  me: (sub: string | undefined) => [...ROOT, "me", sub] as const,
  leadList: (qs: string) => [...LEADS, "list", qs] as const,
  leadFunnel: (qs: string) => [...LEADS, "funnel", qs] as const,
  leadFacets: [...LEADS, "facets"] as const,
  bulkRun: (runId: string) => [...LEADS, "bulk", runId] as const,
  detail: (leadId: number) => [...LEADS, "detail", leadId] as const,
  history: (leadId: number, kind: IsacHistoryKind) => [...LEADS, "history", leadId, kind] as const,
  syncState: (leadId: number) => [...LEADS, "sync", leadId] as const,
  syncRun: (runId: string) => [...ROOT, "sync-run", runId] as const,
  dashboard: [...ROOT, "dashboard"] as const,
  trends: [...ROOT, "trends"] as const,
  follows: (sub: string | undefined) => [...ROOT, "follows", sub] as const,
  regionMap: [...ROOT, "countries", "region-map"] as const,
  subdivisions: [...ROOT, "countries", "subdivisions"] as const,
};

// How often a running job is re-read. ISAC's own pages used 1.5 s.
export const RUN_POLL_MS = 1500;

function useBase() {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  return { getAccessToken, ready: isSignedIn && isIsacBackendConfigured() };
}

// authedPost returns null for an empty body. None of these endpoints answers with
// one on success, so an empty body is a broken response, not data.
function required<T>(value: T | null, what: string): T {
  if (value === null) throw new Error(`ISAC returned no ${what}.`);
  return value;
}

// ---- identity --------------------------------------------------------------

// GET /users/me — admin or user. Keyed per user so switching accounts in the same
// tab never serves the previous person's role from cache.
export function useIsacMe(enabled = true) {
  const { getAccessToken, ready } = useBase();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;

  const query = useQuery<IsacMe>({
    queryKey: KEY.me(userSub),
    enabled: enabled && ready && Boolean(userSub),
    queryFn: async () => authedGet<IsacMe>(urls.me, await getAccessToken()),
    staleTime: 5 * 60 * 1000,
    retry: httpRetry,
  });

  return foldIdentityError(query, subState, retryIdentity);
}

// ---- dashboard -------------------------------------------------------------

export function useIsacDashboard() {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacDashboard>({
    queryKey: KEY.dashboard,
    enabled: ready,
    queryFn: async () => authedGet<IsacDashboard>(urls.dashboard, await getAccessToken()),
    retry: httpRetry,
  });
}

export function useIsacTrends() {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacTrendMonth[]>({
    queryKey: KEY.trends,
    enabled: ready,
    queryFn: async () => {
      const res = await authedGet<{ months: IsacTrendMonth[] }>(urls.trends, await getAccessToken());
      return res.months;
    },
    retry: httpRetry,
  });
}

// Keyed per user: it's what this person follows.
export function useIsacFollows() {
  const { getAccessToken, ready } = useBase();
  const { state, retry } = useAsgardeoSub();
  const sub = state.status === "ready" ? state.sub : undefined;
  const query = useQuery<IsacFollowedCompany[]>({
    queryKey: KEY.follows(sub),
    enabled: ready && Boolean(sub),
    queryFn: async () => authedGet<IsacFollowedCompany[]>(urls.myFollows, await getAccessToken()),
    retry: httpRetry,
  });
  return foldIdentityError(query, state, retry);
}

// ---- leads -----------------------------------------------------------------

// One page of leads. The previous page stays on screen while the next loads, so
// paging and filtering don't flash an empty table.
export function useIsacLeads(params: URLSearchParams) {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacLeadPage>({
    queryKey: KEY.leadList(params.toString()),
    enabled: ready,
    queryFn: async () => authedGet<IsacLeadPage>(urls.leadList(params), await getAccessToken()),
    placeholderData: keepPreviousData,
    retry: httpRetry,
  });
}

export function useIsacLeadFunnel(params: URLSearchParams) {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacFunnelStage[]>({
    queryKey: KEY.leadFunnel(params.toString()),
    enabled: ready,
    queryFn: async () => {
      const res = await authedGet<{ stages: IsacFunnelStage[] }>(
        urls.leadFunnel(params),
        await getAccessToken(),
      );
      return res.stages;
    },
    placeholderData: keepPreviousData,
    retry: httpRetry,
  });
}

// The filter bar's region and source options. ISAC caches them server-side, and
// they change only with new data, so a long staleTime is right.
export function useIsacLeadFacets() {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacLeadFacets>({
    queryKey: KEY.leadFacets,
    enabled: ready,
    queryFn: async () => authedGet<IsacLeadFacets>(urls.leadFacets, await getAccessToken()),
    staleTime: 10 * 60 * 1000,
    retry: httpRetry,
  });
}

// Static reference data: region → countries, country → states.
function useGeoMap(key: readonly string[], url: string) {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacGeoMap>({
    queryKey: key,
    enabled: ready,
    queryFn: async () => authedGet<IsacGeoMap>(url, await getAccessToken()),
    staleTime: 60 * 60 * 1000,
    retry: httpRetry,
  });
}

export const useIsacRegionMap = () => useGeoMap(KEY.regionMap, urls.regionMap);
export const useIsacSubdivisions = () => useGeoMap(KEY.subdivisions, urls.subdivisions);

// Everything a lead change can move.
function useInvalidateLeads() {
  const qc = useQueryClient();
  return () => {
    for (const part of ["list", "funnel", "detail", "history", "sync"]) {
      void qc.invalidateQueries({ queryKey: [...LEADS, part] });
    }
  };
}

// ---- bulk enrichment -------------------------------------------------------

// POST /lead-enrichment/bulk. Spends provider credits, so never retried (the
// shared QueryClient already doesn't retry mutations), and the caller confirms
// first. The server allows 10 starts an hour; a 429 surfaces as its message.
export function useStartIsacBulkEnrich() {
  const { getAccessToken } = useBase();
  return useMutation({
    mutationFn: async (leadIds: number[]) =>
      required(
        await authedPost<{ run_id: string; total: number }>(
          urls.leadBulkEnrich,
          await getAccessToken(),
          { lead_ids: leadIds },
        ),
        "run id",
      ),
  });
}

// When to read a running job again, given the last read. Keep polling while it
// runs, or after a transient failure (5xx, network). Stop once it has finished, or
// on a 4xx (an unknown or expired run), which re-asking won't change.
export function runPollInterval(state: {
  data?: { status: string };
  error: unknown;
}): number | false {
  if (state.data && state.data.status !== "running") return false;
  if (state.error instanceof HttpError && state.error.status >= 400 && state.error.status < 500) {
    return false;
  }
  return RUN_POLL_MS;
}

// Polls one bulk run until it leaves "running", then refreshes the leads it
// touched. `runId` null means no run to watch.
export function useIsacBulkRun(runId: string | null) {
  const { getAccessToken, ready } = useBase();
  const invalidateLeads = useInvalidateLeads();
  return useQuery<IsacBulkRun>({
    queryKey: KEY.bulkRun(runId ?? ""),
    enabled: ready && runId !== null,
    queryFn: async () => {
      const run = await authedGet<IsacBulkRun>(urls.leadBulkEnrichRun(runId!), await getAccessToken());
      if (run.status !== "running") invalidateLeads();
      return run;
    },
    refetchInterval: (query) => runPollInterval(query.state),
    retry: httpRetry,
  });
}

// ---- one lead --------------------------------------------------------------

export function useIsacLead(leadId: number) {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacLeadDetail>({
    queryKey: KEY.detail(leadId),
    enabled: ready && Number.isInteger(leadId) && leadId > 0,
    queryFn: async () => authedGet<IsacLeadDetail>(urls.leadDetail(leadId), await getAccessToken()),
    retry: httpRetry,
  });
}

const HISTORY_PAGE_SIZE = 50;

export function useIsacLeadHistory(leadId: number, kind: IsacHistoryKind) {
  const { getAccessToken, ready } = useBase();
  return useInfiniteQuery({
    queryKey: KEY.history(leadId, kind),
    enabled: ready,
    initialPageParam: null as number | null,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({ limit: String(HISTORY_PAGE_SIZE) });
      if (kind !== "all") params.set("kind", kind);
      if (pageParam) params.set("before_id", String(pageParam));
      return authedGet<IsacHistoryPage>(urls.leadHistory(leadId, params), await getAccessToken());
    },
    getNextPageParam: (last) => last.next_before_id,
    retry: httpRetry,
  });
}

export function useIsacLeadSyncState(leadId: number) {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacLeadSyncState>({
    queryKey: KEY.syncState(leadId),
    enabled: ready,
    queryFn: async () => authedGet<IsacLeadSyncState>(urls.leadSyncState(leadId), await getAccessToken()),
    retry: httpRetry,
  });
}

// POST /crm-sync/leads — writes to Salesforce, so never retried.
export function useSendIsacLeadToSalesforce() {
  const { getAccessToken } = useBase();
  return useMutation({
    mutationFn: async (leadId: number) =>
      required(
        await authedPost<{ run_id: string }>(urls.leadSync, await getAccessToken(), { lead_ids: [leadId] }),
        "run id",
      ),
  });
}

export function useIsacSyncRun(runId: string | null) {
  const { getAccessToken, ready } = useBase();
  const invalidateLeads = useInvalidateLeads();
  return useQuery<IsacSyncRun>({
    queryKey: KEY.syncRun(runId ?? ""),
    enabled: ready && runId !== null,
    queryFn: async () => {
      const run = await authedGet<IsacSyncRun>(urls.syncRun(runId!), await getAccessToken());
      if (run.status !== "running") invalidateLeads();
      return run;
    },
    refetchInterval: (query) => runPollInterval(query.state),
    retry: httpRetry,
  });
}

// POST /crm-sync/leads/refresh — asks Salesforce how queued sends turned out.
export function useRefreshIsacLeadSync() {
  const { getAccessToken } = useBase();
  const invalidateLeads = useInvalidateLeads();
  return useMutation({
    mutationFn: async () => authedPost<unknown>(urls.leadSyncRefresh, await getAccessToken(), {}),
    onSuccess: invalidateLeads,
  });
}

// ---- single-lead enrichment ------------------------------------------------

// POST /lead-enrichment/preview — a live lookup at every provider. A mutation, not
// a query, on purpose: it costs credits, so it runs exactly when the dialog asks
// and is never refetched on focus or retried.
export function useIsacLeadPreview() {
  const { getAccessToken } = useBase();
  return useMutation({
    mutationFn: async (leadId: number) =>
      required(
        await authedPost<IsacPreview>(urls.leadPreview(leadId), await getAccessToken(), {}),
        "preview",
      ),
  });
}

export function useApplyIsacLeadEnrichment() {
  const { getAccessToken } = useBase();
  const invalidateLeads = useInvalidateLeads();
  return useMutation({
    mutationFn: async (body: IsacApplyBody) =>
      authedPost<unknown>(urls.leadApply, await getAccessToken(), body),
    onSuccess: invalidateLeads,
  });
}

// ---- CSV export ------------------------------------------------------------

export interface IsacExport {
  blob: Blob;
  filename: string | null;
  total: number | null;
  truncated: boolean;
}

// GET /lead-enrichment/export — a CSV of every matching lead, read with the
// export headers ISAC's CORS exposes for exactly this.
export async function fetchIsacLeadExport(
  params: URLSearchParams,
  accessToken: string,
): Promise<IsacExport> {
  const url = urls.leadExport(params);
  const res = await fetchWithReauth(url, {}, accessToken);
  if (!res.ok) throw new HttpError(url, res.status, await res.text().catch(() => ""));
  const match = (res.headers.get("Content-Disposition") ?? "").match(/filename="?([^";]+)/i);
  const total = res.headers.get("X-Total-Count");
  return {
    blob: await res.blob(),
    filename: match?.[1] ?? null,
    total: total !== null ? Number(total) : null,
    truncated: res.headers.get("X-Export-Truncated") === "true",
  };
}
