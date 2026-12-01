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

// The active leadership attributes, as {id, label} options sorted by name —
// what a filter or an assignment picker offers.
//
// GET /leadership-groups serves the active list to any signed-in caller, so
// the cache isn't scoped per user. Attributes change when People Ops edits
// them, not during a session, hence the long stale time.

import { useQuery } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedGet } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { peopleBackendUrl, peopleServiceUrls } from "@config/apiConfig";
import type { LeadershipGroup, OrgOption } from "./peopleOpsTypes";

export const LEADERSHIP_GROUPS_KEY = ["people", "org", "leadership-groups"] as const;

export function useLeadershipGroups(enabled = true) {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();

  return useQuery<LeadershipGroup[], Error, OrgOption[]>({
    queryKey: LEADERSHIP_GROUPS_KEY,
    enabled: enabled && isSignedIn && Boolean(peopleBackendUrl),
    queryFn: async () =>
      (await authedGet<LeadershipGroup[]>(peopleServiceUrls.leadershipGroups, await getAccessToken())) ??
      [],
    select: (rows) =>
      rows
        .map((r) => ({ id: r.id, label: r.name }))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" })),
    staleTime: 30 * 60 * 1000,
    retry: httpRetry,
  });
}
