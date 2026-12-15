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

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { authedGet } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { foldIdentityError } from "@hooks/useAsgardeoSub";
import { rewardsRetry } from "../util/rewardsError";
import { useRewardsBasis } from "./rewardsBasis";
import type { RewardsMe } from "./rewardsTypes";

/** How a caller wants the answer kept. */
export interface RewardsUserInfoOptions {
  /**
   * Ask again when the screen that holds this mounts, and when the window regains focus while it is shown, whatever
   * the age of the answer held: the app's QueryClient asks nothing again by itself, and the 5-minute `staleTime`
   * triggers nothing on its own. For the screens a role opens, since a role can be granted in the middle of a
   * session (a claim is routed to someone, who becomes a named approver). Never on a timer.
   */
  readonly refresh?: boolean;
}

/**
 * The caller as Rewards' backend sees them (GET /users/me): who they are, what HR says (for the approver
 * line on the claim form) and their Rewards roles. Decides whether Rewards opens at all; the backend
 * re-checks every call on its own.
 *
 * @param enabled - Off where nothing needs the answer, such as the rail outside People Ops
 * @param options - See {@link RewardsUserInfoOptions}
 */
export function useRewardsUserInfo(
  enabled = true,
  { refresh = false }: RewardsUserInfoOptions = {},
): UseQueryResult<RewardsMe, Error> {
  const { getToken, ready, key, subState, retryIdentity } = useRewardsBasis();
  const query = useQuery<RewardsMe, Error>({
    queryKey: key("me"),
    queryFn: async () => authedGet<RewardsMe>(rewardsServiceUrls.me, await getToken()),
    enabled: ready && enabled,
    staleTime: 5 * 60 * 1000,
    // Left out, not set to false, unless asked: the other screens keep the app's defaults.
    ...(refresh ? { refetchOnMount: "always" as const, refetchOnWindowFocus: "always" as const } : {}),
    retry: rewardsRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}
