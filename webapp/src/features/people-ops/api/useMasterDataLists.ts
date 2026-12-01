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

// Master Data's Career Functions and Leadership Attributes: every one, retired
// ones included, with their counts — and adding or changing one (admin).
//
// Kept under the shared org-list root (ORG_REFERENCE_KEY), so a save fetches
// every copy again in one go: these screens, the report filters and the
// General information editor's pickers. Fetched, not merely marked stale —
// the app never refetches on mount, so a copy not on screen would come back
// as it was.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedGet, authedPatch, authedPost } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { peopleServiceUrls } from "@config/apiConfig";
import { ORG_REFERENCE_KEY } from "@features/my/api/useOrgReference";
import { isPeopleBackendConfigured } from "@features/my/api/useMeProfile";
import { LEADERSHIP_GROUPS_KEY } from "./useLeadershipGroups";
import type { CareerFunction, CareerFunctionPatch, Designation, DesignationPatch } from "../masterdata/careerFunctions";
import type { AttributePatch, LeadershipAttribute } from "../masterdata/leadershipAttributes";

export const CAREER_FUNCTIONS_KEY = [...ORG_REFERENCE_KEY, "career-functions", "with-inactive"] as const;
export const DESIGNATIONS_KEY = [...ORG_REFERENCE_KEY, "designations", "with-inactive"] as const;
// Shared with the General information editor, which reads the same list.
const ATTRIBUTES_KEY = [...LEADERSHIP_GROUPS_KEY, "with-inactive"] as const;

function useList<T>(queryKey: readonly unknown[], url: string, enabled: boolean) {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  return useQuery<T[]>({
    queryKey,
    enabled: enabled && isSignedIn && isPeopleBackendConfigured(),
    queryFn: async () => (await authedGet<T[]>(url, await getAccessToken())) ?? [],
    staleTime: 5 * 60 * 1000,
    retry: httpRetry,
  });
}

export const useAllCareerFunctions = (enabled = true) =>
  useList<CareerFunction>(CAREER_FUNCTIONS_KEY, peopleServiceUrls.careerFunctionsWithInactive, enabled);

export const useAllDesignations = (enabled = true) =>
  useList<Designation>(DESIGNATIONS_KEY, peopleServiceUrls.designationsWithInactive, enabled);

export const useAllLeadershipAttributes = (enabled = true) =>
  useList<LeadershipAttribute>(ATTRIBUTES_KEY, peopleServiceUrls.leadershipGroupsWithInactive, enabled);

/** Add one (no id) or change one (id + only what changed). */
type Save<Create, Patch> = { id?: undefined; body: Create } | { id: number; body: Patch };

function useSave<Create, Patch>(collectionUrl: string, itemUrl: (id: number) => string) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<unknown, Error, Save<Create, Patch>>({
    mutationFn: async ({ id, body }) => {
      const token = await getAccessToken();
      return id === undefined ? authedPost(collectionUrl, token, body) : authedPatch(itemUrl(id), token, body);
    },
    onSuccess: () => qc.refetchQueries({ queryKey: ORG_REFERENCE_KEY }),
  });
}

export const useSaveCareerFunction = () =>
  useSave<{ careerFunction: string }, CareerFunctionPatch>(peopleServiceUrls.careerFunctions, peopleServiceUrls.careerFunction);

export const useSaveDesignation = () =>
  useSave<{ designation: string; jobBand: number | null; careerFunctionId: number }, DesignationPatch>(
    peopleServiceUrls.designationsCollection,
    peopleServiceUrls.designation,
  );

export const useSaveLeadershipAttribute = () =>
  useSave<{ name: string }, AttributePatch>(peopleServiceUrls.leadershipGroups, peopleServiceUrls.leadershipGroup);
