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

// POST /employees/{id}/scheduled-changes (admin): hold an edit of General
// information until a later date. The record doesn't change now; the
// pending-changes banner shows what's coming.

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authedPost } from "@api/http";
import { useAccessToken } from "@hooks/useAccessToken";
import { peopleServiceUrls } from "@config/apiConfig";
import { SCHEDULED_CHANGES_KEY } from "./useScheduledChanges";
import type { JobInfoChanges } from "../employees/generalInfo";

export interface ScheduleRequest {
  effectiveDate: string;
  changes: JobInfoChanges;
}

export function useScheduleChange(employeeId: string) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<unknown, Error, ScheduleRequest>({
    mutationFn: async (request) =>
      authedPost<unknown>(peopleServiceUrls.scheduledChanges(employeeId), await getAccessToken(), request),
    onSuccess: () => qc.refetchQueries({ queryKey: SCHEDULED_CHANGES_KEY }),
  });
}
