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

// A report's resting filter state: the status it is for, plus whichever
// toggles it defaults on. "Clear all" returns here rather than to an empty
// object — an Active report with no status filter would not be an Active
// report.
//
// Both reports offer "include marked leavers" and both default it ON, as the
// People App does: on Active, people serving notice are still staff; on
// Resignations, People Ops counts a resignation from the moment it's recorded.
// Getting a default wrong changes a headline count without any visible error.

import { EmployeeStatus, type Filters } from "../api/peopleOpsTypes";

export interface BaselineOptions {
  employeeStatus: EmployeeStatus;
  showExcludeFutureFilter: boolean;
  showIncludeMarkedLeaversFilter: boolean;
  defaultIncludeMarkedLeavers: boolean;
}

export function baselineFiltersFor({
  employeeStatus,
  showExcludeFutureFilter,
  showIncludeMarkedLeaversFilter,
  defaultIncludeMarkedLeavers,
}: BaselineOptions): Filters {
  const base: Filters = { employeeStatus };
  if (showExcludeFutureFilter) base.excludeFutureStartDate = true;
  // Set only when defaulting ON. Left absent otherwise, so an untouched
  // toggle doesn't count toward the "N filters active" badge.
  if (showIncludeMarkedLeaversFilter && defaultIncludeMarkedLeavers) {
    base.includeMarkedLeavers = true;
  }
  return base;
}

/**
 * The filters actually sent, for the preview AND the CSV.
 *
 * Future joiners hold the New joiner status until their start date, so the
 * Active report — filtered to Active — can only include them by asking for
 * that status as well. With "Exclude future joiners" off this adds a status
 * list, which the backend takes over the single status; turning the switch
 * off used to change nothing at all. The single status stays: the CSV export
 * reads it for the file's name and layout. People serving notice stay in or
 * out with their own toggle.
 */
export function requestFiltersFor(applied: Filters): Filters {
  if (applied.employeeStatus !== EmployeeStatus.Active) return applied;
  if (applied.excludeFutureStartDate === true) return applied;
  if ((applied.employeeStatuses?.length ?? 0) > 0) return applied;
  const statuses = [EmployeeStatus.Active, EmployeeStatus.NewJoiner];
  if (applied.includeMarkedLeavers === true) statuses.push(EmployeeStatus.MarkedLeaver);
  return { ...applied, employeeStatuses: statuses };
}
