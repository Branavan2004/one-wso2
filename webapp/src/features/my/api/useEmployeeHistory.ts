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

import { useQuery } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedGet, defaultQueryRetry } from "@api/http";
import { useAccessToken } from "@hooks/useAccessToken";
import { peopleBackendUrl, peopleServiceUrls } from "@config/apiConfig";
import { foldIdentityError, useAsgardeoSub } from "@hooks/useAsgardeoSub";
import type { EmployeeHistoryResponse } from "./types";

// GET /employees/{id}/history — the employment history timeline.
//
// When it's fetched depends on the page:
// - Me page: only once the History section is opened (the section mounts its
//   children only then), so nothing is requested for a section nobody opened.
// - A team member's page (My Team) and an employee's record (People Ops): with
//   the page, for each field's history icon, as the People App did; the
//   History section shares that fetch. Not on your own record, where those
//   icons aren't shown.
//
// What comes back depends on who asks, and that is the backend's call: on
// your own profile it leaves out who made each change and the system runs.
export function useEmployeeHistory(employeeId: string | undefined) {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;

  const query = useQuery<EmployeeHistoryResponse>({
    // userSub keeps the cache per signed-in user; employeeId keeps one
    // employee's timeline from being served for another's.
    queryKey: ["employee-history", userSub, employeeId ?? null],
    enabled: isSignedIn && Boolean(peopleBackendUrl) && Boolean(userSub) && Boolean(employeeId),
    queryFn: async () => {
      const accessToken = await getAccessToken();
      return authedGet<EmployeeHistoryResponse>(peopleServiceUrls.employeeHistory(employeeId!), accessToken);
    },
    staleTime: 5 * 60 * 1000,
    retry: defaultQueryRetry,
  });

  return foldIdentityError(query, subState, retryIdentity);
}
