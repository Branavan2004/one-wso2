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

// The General information changes queued against an employee for a later
// date, and cancelling one — the People App's scheduled changes.
//
// The backend serves the list to admin, Employee View and Resignation (a lead
// as such is refused) and lets only admin cancel. Pending ones only: applied,
// failed and superseded changes are history, not something about to happen.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedDelete, authedGet } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { foldIdentityError, useAsgardeoSub } from "@hooks/useAsgardeoSub";
import { peopleBackendUrl, peopleServiceUrls } from "@config/apiConfig";
import type { ScheduledChange } from "./peopleOpsTypes";

export const SCHEDULED_CHANGES_KEY = ["people-ops", "scheduled-changes"] as const;

export function useScheduledChanges(employeeId: string | undefined, enabled = true) {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;

  const query = useQuery<ScheduledChange[]>({
    queryKey: [...SCHEDULED_CHANGES_KEY, userSub, employeeId],
    enabled: enabled && isSignedIn && Boolean(peopleBackendUrl) && Boolean(userSub) && Boolean(employeeId),
    queryFn: async () => {
      const rows =
        (await authedGet<ScheduledChange[]>(
          `${peopleServiceUrls.scheduledChanges(employeeId as string)}?pendingOnly=true`,
          await getAccessToken(),
        )) ?? [];
      // A change for anyone else must never be shown against this record —
      // the People App guarded the same way.
      return rows.filter((c) => !c.employeeIdentifier || c.employeeIdentifier === employeeId);
    },
    staleTime: 60 * 1000,
    retry: httpRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

export function useCancelScheduledChange(employeeId: string) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<void, Error, number>({
    mutationFn: async (changeId) =>
      authedDelete(peopleServiceUrls.scheduledChange(employeeId, changeId), await getAccessToken()),
    // Refetched rather than edited in place: with refetchOnMount off, a list
    // only patched here could disagree with the server for as long as it's cached.
    onSuccess: () => qc.refetchQueries({ queryKey: SCHEDULED_CHANGES_KEY }),
  });
}
