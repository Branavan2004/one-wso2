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

// What the General information editor needs beyond the filter lists: each
// company's work locations with their probation periods, houses, designations
// with their job bands, employment types with whether they're still offered,
// every leadership attribute including retired ones, and the earlier
// employments under a work email.
//
// Companies, designations and employment types are read under the filter
// lists' own keys (useOrgReference), so they're one request either way — the
// filter lists just keep less of each record.

import { useQueries, useQuery } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedGet, authedPost } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { peopleServiceUrls } from "@config/apiConfig";
import { ORG_REFERENCE_KEY } from "@features/my/api/useOrgReference";
import { isPeopleBackendConfigured } from "@features/my/api/useMeProfile";
import { LEADERSHIP_GROUPS_KEY } from "./useLeadershipGroups";
import {
  EmployeeStatus,
  type EmployeeSearchPayload,
  type FilteredEmployeesResponse,
  type LeadershipGroup,
} from "./peopleOpsTypes";

export interface CompanyLocations {
  id: number;
  name: string;
  allowedLocations?: { location: string; probationPeriod: number | null }[];
}

export interface DesignationBand {
  id: number;
  designation: string;
  jobBand?: number | null;
}

export interface EmploymentTypeRow {
  id: number;
  name: string;
  isActive?: boolean;
}

export interface House {
  id: number;
  name: string;
}

/** An employment under the same work email, as the relocation lookup returns it. */
export interface ServiceRecord {
  id: number;
  employeeId: string;
  startDate: string;
  employeeStatus: string;
  firstName?: string | null;
  lastName?: string | null;
  // What it was, for checking it's the right one before linking it — the
  // People App's "Continuous Service Record" panel.
  designation?: string | null;
  company?: string | null;
  workLocation?: string | null;
  managerEmail?: string | null;
  /** Comma-separated; "" when there are none. */
  additionalManagerEmails?: string | null;
  businessUnit?: string | null;
  team?: string | null;
  subTeam?: string | null;
  unit?: string | null;
}

export interface EditorLists {
  companies: CompanyLocations[];
  designations: DesignationBand[];
  employmentTypes: EmploymentTypeRow[];
  houses: House[];
  leadershipGroups: LeadershipGroup[];
  isLoading: boolean;
  isError: boolean;
}

const STALE = 12 * 60 * 60 * 1000;
const GC = 24 * 60 * 60 * 1000;

export function useEditorLists(careerFunctionId: number, enabled: boolean): EditorLists {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const ready = enabled && isSignedIn && isPeopleBackendConfigured();
  const get = async <T>(url: string): Promise<T> => (await authedGet<T>(url, await getAccessToken())) as T;
  const base = { enabled: ready, staleTime: STALE, gcTime: GC, retry: httpRetry };
  return useQueries({
    queries: [
      { ...base, queryKey: [...ORG_REFERENCE_KEY, "companies"], queryFn: () => get(peopleServiceUrls.companies) },
      {
        ...base,
        queryKey: [...ORG_REFERENCE_KEY, "designations", careerFunctionId > 0 ? careerFunctionId : "all"],
        queryFn: () => get(peopleServiceUrls.designations(careerFunctionId > 0 ? careerFunctionId : undefined)),
        enabled: ready && careerFunctionId > 0,
      },
      {
        ...base,
        queryKey: [...ORG_REFERENCE_KEY, "employment-types"],
        queryFn: () => get(peopleServiceUrls.employmentTypes),
      },
      { ...base, queryKey: [...ORG_REFERENCE_KEY, "houses"], queryFn: () => get(peopleServiceUrls.houses) },
      {
        ...base,
        // Retired ones too (admin only), so one the employee still holds has a name.
        queryKey: [...LEADERSHIP_GROUPS_KEY, "with-inactive"],
        queryFn: () => get(peopleServiceUrls.leadershipGroupsWithInactive),
      },
    ],
    combine: (results) => ({
      companies: (results[0].data as CompanyLocations[] | undefined) ?? [],
      designations: (results[1].data as DesignationBand[] | undefined) ?? [],
      employmentTypes: (results[2].data as EmploymentTypeRow[] | undefined) ?? [],
      houses: (results[3].data as House[] | undefined) ?? [],
      leadershipGroups: (results[4].data as LeadershipGroup[] | undefined) ?? [],
      isLoading: results.some((r) => r.isLoading),
      isError: results.some((r) => r.isError),
    }),
  });
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** The employments under a work email — asked for only for a whole address. */
export function useServiceRecords(workEmail: string, enabled: boolean) {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const email = workEmail.trim().toLowerCase();
  return useQuery<ServiceRecord[]>({
    queryKey: ["people-ops", "continuous-service-records", email],
    enabled: enabled && isSignedIn && isPeopleBackendConfigured() && EMAIL.test(email),
    queryFn: async () =>
      (await authedGet<ServiceRecord[]>(peopleServiceUrls.continuousServiceRecords(email), await getAccessToken())) ?? [],
    staleTime: 5 * 60 * 1000,
    retry: httpRetry,
  });
}

/**
 * Whether an earlier employment can be the one this employment continues —
 * the backend's rule: it has ended or is ending, started before this one, and
 * isn't this one. A start date still being typed doesn't rule anything out.
 */
export function isEligiblePriorEmployment(record: ServiceRecord, startDate: string, employeeId: string): boolean {
  if (record.employeeStatus !== "Left" && record.employeeStatus !== "Marked leaver") return false;
  if (record.employeeId === employeeId) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || Number(startDate.slice(0, 4)) < 1900) return true;
  return record.startDate.slice(0, 10) < startDate;
}

/** The People App's EPF check, made before a changed EPF is saved or scheduled. */
export function useEpfCheck() {
  const getAccessToken = useAccessToken();
  return async (epf: string): Promise<boolean> => {
    const res = await authedPost<{ epfExists?: boolean }>(peopleServiceUrls.validateEpf, await getAccessToken(), { epf });
    return Boolean(res?.epfExists);
  };
}

/** Who already has a work email: the name and ID the backend's own refusal gives. */
export interface WorkEmailHolder {
  employeeId: string;
  firstName: string;
  lastName: string;
}

/**
 * The current employee (Active or New joiner), other than `employeeId`, whose
 * work email this is — the backend's own rule, which it applies to a change
 * made now but not to one held for later. The search matches part of an
 * address, so only an exact match counts.
 */
export function useWorkEmailHolder() {
  const getAccessToken = useAccessToken();
  return async (email: string, employeeId: string): Promise<WorkEmailHolder | null> => {
    const wanted = email.trim().toLowerCase();
    const payload: EmployeeSearchPayload = {
      searchString: wanted,
      filters: { employeeStatuses: [EmployeeStatus.Active, EmployeeStatus.NewJoiner], excludeFutureStartDate: false },
      pagination: { limit: 100, offset: 0 },
      sort: { sortField: "employeeId", sortOrder: "ASC" },
      leadOnly: false,
    };
    const token = await getAccessToken();
    const res = await authedPost<FilteredEmployeesResponse>(peopleServiceUrls.employeesSearch, token, payload);
    return (
      res?.employees.find((e) => e.workEmail?.trim().toLowerCase() === wanted && e.employeeId !== employeeId) ?? null
    );
  };
}
