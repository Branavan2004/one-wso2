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

// PATCH /employees/{id}/resignation — record a resignation, or change one.
// Admin and Resignation only; an Active or New joiner employee becomes a
// Marked leaver.

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { authedPatch } from "@api/http";
import { useAccessToken } from "@hooks/useAccessToken";
import { peopleServiceUrls } from "@config/apiConfig";

export interface ResignationPayload {
  finalDayInOffice: string;
  finalDayOfEmployment: string;
  resignationReason: string;
}

// Everything that shows this employee's status or departure details. Fetched
// again, not merely marked stale: the app never refetches on mount, so a
// stale copy not on screen would come back as it was.
export const EMPLOYEE_RECORD_KEYS = [
  ["me-profile"],
  ["employee-history"],
  ["my-team"],
  ["people-ops", "employee-search"],
] as const;

export async function refetchEmployeeRecord(qc: QueryClient): Promise<void> {
  await Promise.all(EMPLOYEE_RECORD_KEYS.map((queryKey) => qc.refetchQueries({ queryKey })));
}

export function useRecordResignation(employeeId: string) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<unknown, Error, ResignationPayload>({
    mutationFn: async (payload) =>
      authedPatch<unknown>(peopleServiceUrls.employeeResignation(employeeId), await getAccessToken(), payload),
    onSuccess: () => refetchEmployeeRecord(qc),
  });
}
