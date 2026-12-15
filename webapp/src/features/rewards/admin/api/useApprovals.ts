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

import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { authedGet } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { foldIdentityError } from "@hooks/useAsgardeoSub";
import { useRewardsBasis, type RewardsKey } from "@features/rewards/api/rewardsBasis";
import { CLAIM_REFRESH_MS } from "@features/rewards/api/useClaims";
import type {
  RewardsApprovalClaim,
  RewardsApprovalItem,
  RewardsApprovalList,
} from "@features/rewards/api/rewardsTypes";
import { isClaimNumber } from "@features/rewards/util/claimView";
import {
  hasGap,
  isSkewed,
  joinPages,
  nextOffsetOverlapping,
  previousOfSubject,
  useRereadWhenSkewed,
} from "@features/rewards/util/pagedList";
import { rewardsRetry } from "@features/rewards/util/rewardsError";
import type { ApprovalsTab } from "../rewardsAdminItems";

/** How many claims one request asks for, as My Claims does. */
export const APPROVALS_PAGE_SIZE = 50;

/**
 * Decisions arrive from elsewhere, so a list or a claim is asked again once it is 30 seconds old, and at once
 * when a decision has marked it stale. The app's QueryClient asks nothing again on mount, so both hooks say
 * `refetchOnMount: true` themselves. A claim's evidence links last 15 minutes, so its answer never stands for long.
 */
const APPROVALS_STALE_MS = 30_000;

/** What My Approvals and All Waiting may be narrowed to: catalog ids, as the backend takes them. */
export interface ApprovalFilters {
  readonly categoryId?: string;
  readonly activityId?: string;
}

/** Every claim loaded so far for one list, and how many the list holds. */
export interface RewardsApprovalsView {
  /** Each claim once, in the order the backend gave them. */
  readonly items: readonly RewardsApprovalItem[];
  /** The claims in the list, loaded or not. */
  readonly total: number;
  /** True when the pages were not read from one list: see {@link isSkewed} and {@link hasGap}. */
  readonly skewed: boolean;
  /** How many pages are loaded: a skew is read again once for each. */
  readonly pages: number;
}

/** Where each tab's list is read from. */
const TAB_URLS: Readonly<Record<ApprovalsTab, string>> = {
  mine: rewardsServiceUrls.approvalsQueue,
  waiting: rewardsServiceUrls.approvalsWaiting,
  decided: rewardsServiceUrls.approvalsDecided,
};

/**
 * The pages as one list, each claim once, with the total the newest page reported, and whether the pages were read
 * from one list. An item carries no `updatedAt`, so a claim that came on two pages is shown as its first copy (the
 * claim every page after the first repeats, for one, is shown where it stood).
 */
function toView(data: InfiniteData<RewardsApprovalList, number>): RewardsApprovalsView {
  return {
    items: joinPages(data.pages),
    total: data.pages[data.pages.length - 1].total,
    skewed: isSkewed(data.pages) || hasGap(data.pages),
    pages: data.pages.length,
  };
}

/**
 * One of the approver's lists, fifty at a time: `mine` is the claims routed to the caller (GET
 * /approvals/queue), `waiting` every waiting claim but their own, for People Operations (GET /approvals/waiting),
 * and `decided` the claims they decided (GET /approvals/decided). `fetchNextPage` asks for the next fifty from the
 * last claim already loaded, so the page repeats it (shown once) and the list can show it was not shifted
 * in between; `hasNextPage` says whether any are left. The lists the filters narrow are
 * `mine` and `waiting`: Decided by Me sends none, and ignores any it is given. The earlier filter's list stays on
 * screen while another filter of the same tab loads, but never another tab's or another person's. The backend pages
 * by offset and reports only a total, so a claim that was decided or sent in between two pages can shift the next
 * one, whether or not the total changed. A page that does not start with the last claim loaded, or pages that
 * disagree about the total, are read again from the start: once for each Load more, so a list that keeps changing
 * waits for the next Load more or the next refresh, and a read that fails is left to Retry.
 *
 * @param tab - Which list to read
 * @param filters - Catalog ids to narrow the list to; resolve them against the catalog first
 */
export function useApprovals(
  tab: ApprovalsTab,
  filters: ApprovalFilters = {},
): UseInfiniteQueryResult<RewardsApprovalsView, Error> {
  const { getToken, ready, key, sub, subState, retryIdentity } = useRewardsBasis();
  // Decided by Me is not filtered, so whatever filters a caller holds, it is one list with one key.
  const f: ApprovalFilters = tab === "decided" ? {} : filters;
  const list = `${sub}/${tab}/${f.categoryId ?? ""}/${f.activityId ?? ""}`;
  const query = useInfiniteQuery<RewardsApprovalList, Error, RewardsApprovalsView, RewardsKey, number>({
    queryKey: key("approvals", tab, f.categoryId ?? "", f.activityId ?? ""),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams();
      if (f.categoryId) params.set("categoryId", f.categoryId);
      if (f.activityId) params.set("activityId", f.activityId);
      params.set("limit", String(APPROVALS_PAGE_SIZE));
      params.set("offset", String(pageParam));
      return authedGet<RewardsApprovalList>(`${TAB_URLS[tab]}?${params}`, await getToken());
    },
    getNextPageParam: nextOffsetOverlapping,
    select: toView,
    enabled: ready,
    staleTime: APPROVALS_STALE_MS,
    refetchOnMount: true,
    // Another filter of the same tab keeps the list on screen while it loads; another tab's claims are another
    // list, and another person's are never shown.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === tab ? previousOfSubject(sub, previous, previousQuery) : undefined,
    retry: rewardsRetry,
  });
  // Once for each Load more: a skew that comes back in the read itself waits for the next one, or the next refresh.
  useRereadWhenSkewed(query, `${list}/${query.data?.pages ?? 0}`);
  // The folded result spreads the whole query, so `fetchNextPage` and `hasNextPage` come through it.
  return foldIdentityError(query, subState, retryIdentity) as UseInfiniteQueryResult<RewardsApprovalsView, Error>;
}

/**
 * One whole claim as its approver sees it (GET /approvals/claims/{claimNo}), with the claimant, its note, files,
 * links and history. Its files carry download URLs that last 15 minutes, so a claim is asked again on every
 * mount once it is 30 seconds old, every ten minutes while it is shown, and when the window gets focus back (a
 * tab in the background does not ask on the timer). Asks nothing for a claim number that does not look like one,
 * so an address typed by hand never reaches the backend.
 *
 * @param claimNo - The claim number, such as "RW-0012"
 */
export function useApprovalClaim(claimNo: string | undefined): UseQueryResult<RewardsApprovalClaim, Error> {
  const { getToken, ready, key, subState, retryIdentity } = useRewardsBasis();
  const query = useQuery<RewardsApprovalClaim, Error>({
    queryKey: key("approvals", "claim", claimNo),
    queryFn: async () =>
      authedGet<RewardsApprovalClaim>(rewardsServiceUrls.approvalClaim(String(claimNo)), await getToken()),
    enabled: ready && isClaimNumber(claimNo),
    staleTime: APPROVALS_STALE_MS,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: CLAIM_REFRESH_MS,
    retry: rewardsRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

/**
 * How long after an approval the drawer asks for the claim once more. An approval answers with the claim's payment
 * PENDING, and the backend's retry job pays it every 30 seconds, so by now the claim most likely reads PAID.
 */
export const PAYOUT_REREAD_MS = 45_000;

/**
 * Asks for one claim once more, {@link PAYOUT_REREAD_MS} after the function it returns is called: the drawer calls it
 * when an approval has gone through, so a claim that was answered "coins on the way" turns to paid without a reload.
 * Decided by Me is marked stale with it, as its row for the claim says the same thing. A second call starts the wait
 * again. Nothing is asked once the component has unmounted (the drawer is closed) or been given another claim: the
 * timer goes with it.
 *
 * @param claimNo - The claim to read again, such as "RW-0012"
 */
export function useRereadClaimAfterPayout(claimNo: string): () => void {
  const { key } = useRewardsBasis();
  const client = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), [claimNo]);
  return useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void client.invalidateQueries({ queryKey: key("approvals", "claim", claimNo) });
      // The row under the approved claim in Decided by Me says where its coins are, so it turns paid with the drawer.
      void client.invalidateQueries({ queryKey: key("approvals", "decided") });
    }, PAYOUT_REREAD_MS);
  }, [client, key, claimNo]);
}

/**
 * The keys of the three lists, whatever their filters, for a decision to invalidate: every decision moves a claim
 * out of My Approvals and All Waiting and into Decided by Me. The claim's own key is not among them.
 *
 * @param key - `useRewardsBasis().key`
 */
export function approvalListKeys(key: (...parts: readonly unknown[]) => RewardsKey): RewardsKey[] {
  return [key("approvals", "mine"), key("approvals", "waiting"), key("approvals", "decided")];
}
