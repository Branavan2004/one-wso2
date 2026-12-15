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
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import { authedGet } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { foldIdentityError } from "@hooks/useAsgardeoSub";
import { useRewardsBasis, type RewardsKey } from "@features/rewards/api/rewardsBasis";
import type {
  RewardsAdminCatalog,
  RewardsAuditEntry,
  RewardsAuditList,
} from "@features/rewards/api/rewardsTypes";
import { joinPagesBy, nextOffset } from "@features/rewards/util/pagedList";
import { rewardsRetry } from "@features/rewards/util/rewardsError";
import type { AuditFilter } from "../rewardsAdminItems";

/** How many changes one request asks for; the backend's own default. */
export const AUDIT_PAGE_SIZE = 50;

/**
 * Other managers write too, so the tree and the history count as stale once they are 30 seconds old, and at once
 * when a write has marked them stale. Stale only matters at a trigger, and the app's QueryClient sets none:
 * `refetchOnMount` and `refetchOnWindowFocus` are off. So both hooks turn them on themselves. On mount, so a screen
 * never shows the catalog as it was before a write; on window focus, so a manager who leaves the Catalog open and
 * comes back sees another manager's change then, not at their own next write, as a conflict.
 */
const ADMIN_CATALOG_STALE_MS = 30_000;

/** What {@link useAdminCatalog} can be told. */
interface AdminCatalogOptions {
  /** Whether to read the tree. False asks nothing, and an answer already cached is still returned. Default true. */
  readonly enabled?: boolean;
}

/**
 * The whole catalog as its manager sees it (GET /admin/catalog): retired items too, each with the version a write
 * names. Catalog Managers only: anyone else is refused with a 403, which is the query's error. A failed identity
 * lookup shows as the query's error as well, and its refetch retries the lookup.
 *
 * @param options - `enabled: false` for a screen that only sometimes needs the tree (the History names an item by it)
 */
export function useAdminCatalog({
  enabled = true,
}: AdminCatalogOptions = {}): UseQueryResult<RewardsAdminCatalog, Error> {
  const { getToken, ready, key, subState, retryIdentity } = useRewardsBasis();
  const query = useQuery<RewardsAdminCatalog, Error>({
    queryKey: key("admin", "catalog"),
    queryFn: async () => authedGet<RewardsAdminCatalog>(rewardsServiceUrls.adminCatalog, await getToken()),
    enabled: ready && enabled,
    staleTime: ADMIN_CATALOG_STALE_MS,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    retry: rewardsRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

/** Every change loaded so far for one history, and how many the history holds. */
export interface RewardsAuditView {
  /** Newest first, each change once. */
  readonly items: readonly RewardsAuditEntry[];
  /** The changes that match the filter, loaded or not. */
  readonly total: number;
}

/** The pages as one list, each change once, with the total the newest page reported. */
function toView(data: InfiniteData<RewardsAuditList, number>): RewardsAuditView {
  return { items: joinPagesBy(data.pages, (entry) => entry.id), total: data.pages[data.pages.length - 1].total };
}

/**
 * The catalog's change history, newest first, fifty at a time (GET /admin/catalog/audit). `fetchNextPage` asks
 * for the next fifty at the offset of the changes already loaded; `hasNextPage` says whether any are left. A
 * filter narrows it to one item, by its kind and id together (an id is unique only within a kind), and none gives
 * every change. The history of another item is another list: while it loads, nothing of the earlier one stays on
 * screen, so a heading that names one item never sits over the changes of another.
 *
 * @param filter - What to narrow the history to: an item's kind and id; empty for every change
 */
export function useCatalogAudit(filter: AuditFilter): UseInfiniteQueryResult<RewardsAuditView, Error> {
  const { getToken, ready, key, subState, retryIdentity } = useRewardsBasis();
  const { entityType, entityId } = filter;
  const query = useInfiniteQuery<RewardsAuditList, Error, RewardsAuditView, RewardsKey, number>({
    queryKey: key("admin", "catalog-audit", entityType ?? "all", entityId ?? ""),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams();
      if (entityType) params.set("entityType", entityType);
      if (entityId) params.set("entityId", entityId);
      params.set("limit", String(AUDIT_PAGE_SIZE));
      params.set("offset", String(pageParam));
      return authedGet<RewardsAuditList>(`${rewardsServiceUrls.adminCatalogAudit}?${params}`, await getToken());
    },
    getNextPageParam: nextOffset,
    select: toView,
    enabled: ready,
    staleTime: ADMIN_CATALOG_STALE_MS,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    retry: rewardsRetry,
  });
  // The folded result spreads the whole query, so `fetchNextPage` and `hasNextPage` come through it.
  return foldIdentityError(query, subState, retryIdentity) as UseInfiniteQueryResult<RewardsAuditView, Error>;
}
