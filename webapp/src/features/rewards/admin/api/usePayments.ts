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
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import { authedGet, authedPost } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { foldIdentityError } from "@hooks/useAsgardeoSub";
import { useRewardsBasis, type RewardsKey } from "@features/rewards/api/rewardsBasis";
import type {
  RewardsAdminPayment,
  RewardsPaymentCounts,
  RewardsPaymentList,
  RewardsPaymentStatus,
  RewardsTreasury,
} from "@features/rewards/api/rewardsTypes";
import {
  isSkewed,
  joinPages,
  nextOffset,
  previousOfSubject,
  useRereadWhenSkewed,
} from "@features/rewards/util/pagedList";
import { rewardsRetry } from "@features/rewards/util/rewardsError";
import { tokenBeforeSend } from "../util/decisionRules";

/** How many payments one request asks for, as My Claims does. */
export const PAYMENTS_PAGE_SIZE = 50;

/**
 * An approval, the retry job and other People Operations staff all move payments, so the list counts as stale once
 * it is 30 seconds old, and at once when an approval or a Retry has marked it stale. The app's QueryClient asks
 * nothing again on mount, so the hooks say `refetchOnMount: true` themselves, or a screen opened after an approval
 * would show the payments as they were before it.
 */
const PAYMENTS_STALE_MS = 30_000;

/**
 * How often Payments asks for the payments and the treasury again while it is shown. The retry job pays the approved
 * and the retried payments every 30 seconds, so a payment that was queued turns paid or failed on screen without a
 * reload. A tab in the background does not ask (the default of `refetchIntervalInBackground`), and a hook that is not
 * mounted asks nothing, so nothing polls while Payments is not on screen. The payments ask for their first page only
 * (see {@link usePayments}).
 */
export const PAYMENTS_REFRESH_MS = 30_000;

/** How many beats in a row must fail before {@link usePayments} gives the failure: one is a blip. */
const BEATS_BEFORE_FAILURE = 2;

/** The treasury's balance moves with every payment, but it is a read of another service's wallet: a minute will do. */
const TREASURY_STALE_MS = 60_000;

/** How the beats of one list are going: the beats in a row that have failed, and the latest failure. */
interface BeatRecord {
  readonly missed: number;
  readonly error: Error | null;
}

/** No beat has failed, or a read has succeeded since. */
const NO_BEAT_FAILED: BeatRecord = { missed: 0, error: null };

/** The payments' list as a query gives it. */
type PaymentsListQuery = UseInfiniteQueryResult<RewardsPaymentsView, Error>;

/** What {@link usePayments} gives: the query, and how the beats behind it are going. */
export type RewardsPaymentsQuery = PaymentsListQuery & {
  /**
   * The failure of the beats once {@link BEATS_BEFORE_FAILURE} in a row have failed, or null: the list on screen is
   * then as it was some time ago, and nothing else says so. Cleared by the next beat that succeeds, or by any read
   * of the list that does.
   */
  readonly pollError: Error | null;
};

/** Every payment loaded so far for one list, with the totals the newest page reported. */
export interface RewardsPaymentsView {
  /** In the order the backend gave them (the open ones oldest first, the paid ones newest first), each once. */
  readonly items: readonly RewardsAdminPayment[];
  /** The payments in the list, loaded or not. */
  readonly total: number;
  /** The payments in each status, whatever list is shown. */
  readonly counts: RewardsPaymentCounts;
  /** True when the pages were not read from one list: see {@link isSkewed}. */
  readonly skewed: boolean;
}

/**
 * The pages as one list, each payment once, with the totals the newest page reported, and whether the pages were
 * read from one list. A payment carries no `updatedAt`, so one that came on two pages is shown as its first copy.
 */
function toView(data: InfiniteData<RewardsPaymentList, number>): RewardsPaymentsView {
  const newest = data.pages[data.pages.length - 1];
  return { items: joinPages(data.pages), total: newest.total, counts: newest.counts, skewed: isSkewed(data.pages) };
}

/**
 * The payments of approved claims, fifty at a time (GET /admin/payments?status=&limit=&offset=). People Operations
 * only: anyone else is refused with a 403, which is the query's error. With no status it is the open payments, the
 * pending and the failed together, oldest first; a status narrows it to that one (the paid ones newest first).
 * `fetchNextPage` asks for the next fifty at the offset of the payments already loaded; `hasNextPage` says whether any
 * are left. The counts do not depend on the status asked for, so the page keeps showing them while another list
 * loads, but never another person's. The backend pages by offset, so when the pages loaded disagree about the totals
 * or the counts (a payment was paid, or approved, in between), they are read again from the start, once, and a read
 * that fails is left to Retry.
 *
 * Every {@link PAYMENTS_REFRESH_MS}, while it is mounted and the tab is in front, it asks for the first page only,
 * however many pages are loaded, and puts it in place of the first page it holds: one request a beat, where asking
 * for every page again would be one for each page, in turn, for as long as the tab stays open. The first page says
 * the counts and the top of the list as they are now. If it also says the list has changed (its totals or counts
 * differ from those of the pages after it), those pages were read either side of the change, so the list is read
 * again from the start, once, as it is when a change comes between two pages. A beat that fails is not the list's
 * error, and the next one asks again; but once two in a row have failed, `pollError` gives the latest failure, so
 * the page can say the payments it shows may be out of date. The next beat that succeeds clears it, and so does any
 * read of the list that does (a Retry, say); a beat that is not asked, because a read is on its way, counts as
 * neither. What the person asked for (Load more, a Retry, an approval elsewhere) is read in full, and fails as the
 * list. The cache key starts with `key("admin", "payments")`, which an approval and a Retry mark stale.
 *
 * @param status - Only the payments in this status; omit for the open ones
 */
export function usePayments(status?: RewardsPaymentStatus): RewardsPaymentsQuery {
  const { getToken, ready, key, sub, subState, retryIdentity } = useRewardsBasis();
  const client = useQueryClient();
  const queryKey = key("admin", "payments", status ?? "open");
  const beatKey = key("admin", "payments-first-page", status ?? "open");
  const readPage = async (offset: number): Promise<RewardsPaymentList> => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    params.set("limit", String(PAYMENTS_PAGE_SIZE));
    params.set("offset", String(offset));
    return authedGet<RewardsPaymentList>(`${rewardsServiceUrls.adminPayments}?${params}`, await getToken());
  };
  const query = useInfiniteQuery<RewardsPaymentList, Error, RewardsPaymentsView, RewardsKey, number>({
    queryKey,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const page = await readPage(pageParam);
      // The backend answered, so whatever the beats have missed is over.
      if ((client.getQueryData<BeatRecord>(beatKey)?.missed ?? 0) > 0) client.setQueryData(beatKey, NO_BEAT_FAILED);
      return page;
    },
    getNextPageParam: nextOffset,
    select: toView,
    enabled: ready,
    staleTime: PAYMENTS_STALE_MS,
    refetchOnMount: true,
    placeholderData: (previous, previousQuery) => previousOfSubject(sub, previous, previousQuery),
    retry: rewardsRetry,
  });
  // The beat. Its key is not under `key("admin", "payments")`, so an approval or a Retry that marks the payments
  // stale does not ask for the first page a second time; and it holds no answer of its own but how it is going
  // (`initialData`, never stale), so it asks nothing on mount, only on the beat. What it reads goes to the list's own
  // cache. A failed beat is kept as a count, not thrown: it is the page's to say, once it has happened twice.
  const beat = useQuery<BeatRecord, Error>({
    queryKey: beatKey,
    queryFn: async () => {
      const record = (): BeatRecord => client.getQueryData<BeatRecord>(beatKey) ?? NO_BEAT_FAILED;
      // Not while a read of the list is on its way, whoever asked for it: it would be put over by that read.
      if (client.isFetching({ queryKey, exact: true }) > 0) return record();
      try {
        const first = await readPage(0);
        client.setQueryData<InfiniteData<RewardsPaymentList, number>>(queryKey, (held) =>
          held ? { ...held, pages: [first, ...held.pages.slice(1)] } : held,
        );
        return NO_BEAT_FAILED;
      } catch (error) {
        // Counted from what the cache holds after the wait: a read of the list that succeeded meanwhile cleared it.
        return { missed: record().missed + 1, error: error instanceof Error ? error : new Error(String(error)) };
      }
    },
    initialData: NO_BEAT_FAILED,
    staleTime: Infinity,
    enabled: ready && query.data !== undefined && !query.isPlaceholderData,
    refetchInterval: PAYMENTS_REFRESH_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: false,
  });
  useRereadWhenSkewed(query);
  // The folded result spreads the whole query, so `fetchNextPage` and `hasNextPage` come through it.
  const folded = foldIdentityError(query, subState, retryIdentity) as PaymentsListQuery;
  return { ...folded, pollError: beat.data.missed >= BEATS_BEFORE_FAILURE ? beat.data.error : null };
}

/**
 * The treasury wallet Rewards pays from, its balance and whether it is low (GET /admin/treasury). People Operations
 * only: anyone else is refused with a 403. A failed read of the wallet (503 `coins_unavailable`) is the query's
 * error, which blanks the treasury strip and nothing else. A failed identity lookup shows as the error as well, and
 * its refetch retries the lookup.
 *
 * The cache key is `key("admin", "treasury")`, which an approval and a Retry mark stale.
 *
 * @param enabled - Whether to read it. False asks nothing, and an answer already cached is still returned.
 *   Default true.
 * @param refreshEvery - How often, in milliseconds, to read it again while it is mounted and the tab is in front;
 *   Payments gives {@link PAYMENTS_REFRESH_MS}. Default false: the banner on Approvals reads it once, and asks no more.
 */
export function useTreasury(
  enabled = true,
  refreshEvery: number | false = false,
): UseQueryResult<RewardsTreasury, Error> {
  const { getToken, ready, key, subState, retryIdentity } = useRewardsBasis();
  const query = useQuery<RewardsTreasury, Error>({
    queryKey: key("admin", "treasury"),
    queryFn: async () => authedGet<RewardsTreasury>(rewardsServiceUrls.adminTreasury, await getToken()),
    enabled: ready && enabled,
    staleTime: TREASURY_STALE_MS,
    refetchOnMount: true,
    refetchInterval: refreshEvery,
    retry: rewardsRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

/**
 * Queue a claim's payment for the retry job (POST /admin/payments/{claimNo}/retry, with an empty body). The job makes
 * the attempt within a minute, and it looks the claim's transfer reference up first, so coins never move twice. The
 * variable is the claim number. It answers at once with the payment as it now stands, still FAILED (or PENDING),
 * with `nextAttemptAt` about now; the answer is null when the response had no body. A Retry made again before the job
 * runs answers the same. It never retries by itself: a Retry of a payment that is now paid is refused (409
 * `already_paid`), and of one that is being sent (409 `payment_in_progress`), so the person who tries again is told
 * what became of the first. See `retryErrorText` for the words.
 *
 * However it ends, an answer, a refusal or a failure with no answer (the payment may have been queued before it was
 * lost), it marks the payments of every list, the treasury, the claim's own detail and Decided by Me stale, and settles
 * once the ones on screen have been read again, so the page never shows the payment as it was beside the answer.
 * Refetching does not fail the Retry: a read that fails shows on the part of the page that asked for it. Nothing else
 * is touched.
 */
export function useRetryPayment(): UseMutationResult<RewardsAdminPayment | null, Error, string> {
  const { getToken, key } = useRewardsBasis();
  const client = useQueryClient();
  return useMutation<RewardsAdminPayment | null, Error, string>({
    mutationFn: async (claimNo) =>
      authedPost<RewardsAdminPayment>(
        rewardsServiceUrls.adminPaymentRetry(claimNo),
        await tokenBeforeSend(getToken),
        {},
      ),
    onSettled: async (_payment, _error, claimNo) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: key("admin", "payments") }),
        client.invalidateQueries({ queryKey: key("admin", "treasury") }),
        // A claim's drawer shows its payment: an approver who has it open sees the Retry's result.
        client.invalidateQueries({ queryKey: key("approvals", "claim", claimNo) }),
        // So does Decided by Me, in the line under each approved claim's status. A payment never moves a claim between
        // the queues, so My Approvals and All Waiting stay as they are.
        client.invalidateQueries({ queryKey: key("approvals", "decided") }),
      ]);
    },
  });
}
