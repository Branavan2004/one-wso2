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

// Onboarding's requests (admin): who a NIC/Passport belongs to, creating one
// employee, and creating a CSV's worth at once.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedPost, authedPostForm } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { peopleServiceUrls } from "@config/apiConfig";
import { isPeopleBackendConfigured } from "@features/my/api/useMeProfile";
import type { CreateEmployeePayload, ReturningEmployee } from "../onboarding/onboarding";
import { refetchOrgCounts } from "./useRecordResignation";

/** Asked as the job details open; the NIC/Passport is on the step before. */
export function useReturningEmployee(nicOrPassport: string, enabled: boolean) {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const nic = nicOrPassport.trim();
  return useQuery<ReturningEmployee | null>({
    // Kept in memory only, never in a URL.
    queryKey: ["people-ops", "returning-employee", nic],
    enabled: enabled && isSignedIn && isPeopleBackendConfigured() && nic.length > 0,
    queryFn: async () =>
      authedPost<ReturningEmployee>(peopleServiceUrls.returningEmployee, await getAccessToken(), { nicOrPassport: nic }),
    staleTime: 60 * 1000,
    retry: httpRetry,
  });
}

// Everything that lists employees — the new one belongs in them.
const EMPLOYEE_LISTS = [["people-ops", "employee-search"], ["people-ops", "employees-basic-info"]];

export function useCreateEmployee() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<unknown, Error, CreateEmployeePayload>({
    mutationFn: async (payload) => authedPost(peopleServiceUrls.employees, await getAccessToken(), payload),
    onSuccess: () => {
      refetchOrgCounts(qc);
      return Promise.all(EMPLOYEE_LISTS.map((queryKey) => qc.refetchQueries({ queryKey })));
    },
  });
}

/** A row the backend refused, and why. */
export interface BulkRowError {
  row: number;
  field: string;
  message: string;
}

export interface BulkResult {
  created: number;
  skipped: number;
}

export function useBulkOnboard() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<BulkResult, Error, File>({
    mutationFn: async (file) => {
      const form = new FormData();
      form.append("file", file);
      const result = await authedPostForm<Partial<BulkResult>>(peopleServiceUrls.employeesBulk, await getAccessToken(), form);
      return { created: result?.created ?? 0, skipped: result?.skipped ?? 0 };
    },
    onSuccess: () => {
      refetchOrgCounts(qc);
      return Promise.all(EMPLOYEE_LISTS.map((queryKey) => qc.refetchQueries({ queryKey })));
    },
  });
}
