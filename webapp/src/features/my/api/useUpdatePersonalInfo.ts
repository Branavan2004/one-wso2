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

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authedPatch } from "@api/http";
import { useAccessToken } from "@hooks/useAccessToken";
import { peopleServiceUrls } from "@config/apiConfig";
import { EMPLOYEE_RECORD_KEYS } from "@features/people-ops/api/useRecordResignation";
import type { UpdatePersonalInfoPayload } from "./types";

// PATCH /employees/{employeeId}/personal-info. On success, awaits the
// refetches so the parent re-renders with fresh data BEFORE per-call
// onSuccess handlers flip editing off — without the await,
// PersonalInfo / EmergencyContacts briefly re-seeded their form from
// the stale `initial` snapshot, flashing pre-save values in read mode.
//
// Fetched again, not merely invalidated: the app never refetches on mount,
// so a list that isn't on screen — All Employees, My Team, a History opened
// earlier — would otherwise show the old name, email or phone when next
// opened. ["user-info"] is a cheap hedge for the profile menu.
export function useUpdatePersonalInfo(employeeId: string | undefined) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<void, Error, UpdatePersonalInfoPayload>({
    mutationFn: async (payload) => {
      if (!employeeId) throw new Error("Missing employeeId");
      const accessToken = await getAccessToken();
      await authedPatch<void>(
        peopleServiceUrls.employeePersonalInfo(employeeId),
        accessToken,
        payload,
      );
    },
    onSuccess: async () => {
      // React Query awaits Promise-returning onSuccess handlers before
      // firing per-call ones, so these all finish before the save is "done".
      await Promise.all([
        // The record, its History, My Team and All Employees.
        ...EMPLOYEE_RECORD_KEYS.map((queryKey) => qc.refetchQueries({ queryKey })),
        // Personal details are a separate query since they became load-on-demand;
        // without this an edit saved but the card kept showing the old values.
        qc.refetchQueries({ queryKey: ["me-personal"] }),
        qc.refetchQueries({ queryKey: ["user-info"] }),
      ]);
    },
  });
}
