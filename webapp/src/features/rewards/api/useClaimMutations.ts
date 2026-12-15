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

import { useMutation, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import { HttpError, authedPost } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { errorCodeOf } from "../util/rewardsError";
import { useRewardsBasis } from "./rewardsBasis";
import type { RewardsClaim, RewardsCreateClaim } from "./rewardsTypes";

const NO_CLAIM = "We didn't get a clear answer from Rewards. Retry sends the same claim, never a second one.";

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/**
 * Whether an answer is a claim the form can act on. `authedPost` only casts the JSON, and the form reads more than
 * the number: `claimNo` for the list it moves to, and `activity`, `evidence` (each file's `id`) and `links` to tell
 * whether the claim is the one it sent and to let go of the files the claim took. Anything else is read with `===`
 * and cannot throw, so it is not checked here.
 */
function isStoredClaim(answer: unknown): answer is RewardsClaim {
  return (
    isObject(answer) &&
    typeof answer.claimNo === "string" &&
    answer.claimNo !== "" &&
    isObject(answer.activity) &&
    Array.isArray(answer.evidence) &&
    answer.evidence.every((file) => isObject(file) && typeof file.id === "string") &&
    Array.isArray(answer.links)
  );
}

/**
 * Send a claim (POST /claims). A 201 and a 200 (a repeat of the first send, found by its `clientRequestId`) are
 * both a sent claim. It never retries by itself: the page decides, and keeps the same id when it does. A 2xx
 * whose body is not a claim (empty, not JSON, or lacking what the form reads of one) fails as a plain `Error`, not
 * an `HttpError`: the claim may have been stored, and only an `HttpError` of a 4xx is a refusal.
 *
 * On success it marks the claim's detail, the claims lists and every year of limits stale, so the next screen
 * asks again. The answer is NOT copied into the detail cache: its files carry `url: null`, and the claim drawer
 * needs signed URLs, which only GET /claims/{claimNo} gives. It does not wait for the refetches: the page moves
 * on to the list, which asks for itself.
 */
export function useSubmitClaim(): UseMutationResult<RewardsClaim, Error, RewardsCreateClaim> {
  const { getToken, key } = useRewardsBasis();
  const client = useQueryClient();
  return useMutation<RewardsClaim, Error, RewardsCreateClaim>({
    // Never paused for a lost connection: a paused send stays in the shared client when the form is left, and goes out
    // on reconnect, after the claimant cancelled. Offline, the send fails like any lost one, and the form offers Retry.
    networkMode: "always",
    mutationFn: async (body) => {
      const claim = await authedPost<RewardsClaim>(rewardsServiceUrls.claims, await getToken(), body).catch(
        (err: unknown) => {
          // `authedPost` throws an `HttpError` of the answer's own status for a 2xx body it cannot read.
          throw err instanceof HttpError && err.status < 300 ? new Error(NO_CLAIM) : err;
        },
      );
      // The same send again returns the claim, so a retry is safe where the answer was lost or empty.
      if (!isStoredClaim(claim)) throw new Error(NO_CLAIM);
      return claim;
    },
    onSuccess: (claim) => {
      void client.invalidateQueries({ queryKey: key("claim", claim.claimNo) });
      void client.invalidateQueries({ queryKey: key("claims") });
      void client.invalidateQueries({ queryKey: key("limits") });
    },
  });
}

/** True for the withdrawal's 409 `state_conflict`: the claim is no longer waiting, so it was decided first. */
export function isStateConflict(err: unknown): boolean {
  return err instanceof HttpError && err.status === 409 && errorCodeOf(err) === "state_conflict";
}

/**
 * Withdraw a waiting claim (POST /claims/{claimNo}/withdrawal). It never retries by itself.
 *
 * On success the answer, which is the whole claim with signed file URLs, seeds the claim's detail
 * (`setQueryData`, after cancelling any detail request still in flight), so the drawer shows the withdrawn claim at
 * once and nothing asks for it again; then the claims lists and every year of limits are marked stale and refetch
 * behind it, without being waited for. The claim's own detail is not invalidated. (An answer with no claim in it
 * cannot seed anything, so then the detail is invalidated too and the mutation waits for its refetch.)
 *
 * A 409 `state_conflict` (the claim was decided first) means the claim is not what the drawer shows, and nothing
 * was answered to put in its place: the detail, the lists and the limits are all marked stale, and the mutation
 * settles once the claim's own refetch has, so the drawer never shows a stale Withdraw button after the dialog
 * has closed. Any other failure changes nothing.
 *
 * @param claimNo - The claim to withdraw, such as "RW-0012"
 */
export function useWithdrawClaim(claimNo: string): UseMutationResult<RewardsClaim | null, Error, void> {
  const { getToken, key } = useRewardsBasis();
  const client = useQueryClient();
  const refreshLists = (): void => {
    void client.invalidateQueries({ queryKey: key("claims") });
    void client.invalidateQueries({ queryKey: key("limits") });
  };
  const refreshClaim = (): Promise<void> => client.invalidateQueries({ queryKey: key("claim", claimNo) });
  return useMutation<RewardsClaim | null, Error, void>({
    // Never paused for a lost connection: the dialog cannot be closed while the withdrawal is pending, so a paused one
    // would hold it on "Withdrawing…" until the connection came back. Offline, it fails, and the dialog says so.
    networkMode: "always",
    mutationFn: async () => authedPost<RewardsClaim>(rewardsServiceUrls.claimWithdrawal(claimNo), await getToken(), {}),
    onSuccess: async (claim) => {
      refreshLists();
      if (!claim?.claimNo) return refreshClaim();
      // A detail request sent before the withdrawal can still be on its way, with the claim as it was. It is cancelled
      // first, or its late answer would replace the withdrawn claim and bring the Withdraw button back.
      await client.cancelQueries({ queryKey: key("claim", claimNo) });
      client.setQueryData(key("claim", claimNo), claim);
    },
    onError: (err) => {
      if (!isStateConflict(err)) return;
      refreshLists();
      return refreshClaim();
    },
  });
}
