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

// The General information editor's lists, narrowed by what the draft has
// chosen, and what the rules need from them: names for the confirmation,
// whether the team has sub teams, which attributes are retired, the work
// location's probation period and the earlier employments a relocation can
// carry service from.

import type { Employee } from "@features/my/api/types";
import { useOrgReference } from "@features/my/api/useOrgReference";
import { isEmailAddress } from "@features/my/util/emailAddress";
import type { OrgOption } from "@features/my/api/orgTypes";
import { useEmployeesBasicInfo } from "../api/useOrgChartEntities";
import { isEligiblePriorEmployment, useEditorLists, useServiceRecords, type ServiceRecord } from "../api/useEditorLists";
import { NONE, draftFromEmployee, type ChangeNames, type GeneralDraft, type ProblemContext } from "./generalInfo";

export interface GeneralEditorData {
  options: {
    businessUnits: OrgOption[];
    teams: OrgOption[];
    subTeams: OrgOption[];
    units: OrgOption[];
    careerFunctions: OrgOption[];
    designations: OrgOption[];
    companies: OrgOption[];
    offices: OrgOption[];
    employmentTypes: OrgOption[];
    houses: OrgOption[];
    leadershipGroups: OrgOption[];
    workLocations: string[];
    leads: string[];
  };
  isLoading: boolean;
  isError: boolean;
  names: ChangeNames;
  context: ProblemContext;
  nameOfEmploymentType: (id: number) => string | undefined;
  /** The draft's work location's probation period in months, if it has one. */
  probationMonths: number | null;
  /**
   * Any company and work location's — for the probation end date a change
   * implies, read from the values being changed to, not the ones before.
   */
  probationMonthsAt: (companyId: number, workLocation: string) => number | null;
  /** Earlier employments this one can continue, newest first. */
  priorEmployments: ServiceRecord[];
  /** Whether priorEmployments is the answer for the draft's work email. */
  priorEmploymentsSettled: boolean;
  /**
   * The lookup for the draft's work email failed, so nothing can be said
   * about earlier employments — not even that there are none.
   */
  priorEmploymentsFailed: boolean;
  /** Asks again after a failure; `priorEmploymentsChecking` while it does. */
  retryPriorEmployments: () => void;
  priorEmploymentsChecking: boolean;
  /**
   * The draft's relocation link can't be sent, so it's dropped rather than
   * refused: there's no whole work email to check it against (the backend
   * refuses a link without one), or the earlier employments under the email
   * don't include it (the start date moved before it, or the email changed).
   * A link the record already holds is never stale while the work email and
   * start date are unchanged.
   */
  staleLink: boolean;
  /** Every employment under the work email, eligible or not — onboarding names who holds it. */
  serviceRecords: ServiceRecord[];
}

const byLabel = (a: OrgOption, b: OrgOption) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" });

/**
 * The employee's own value stays offerable even when the list no longer has
 * it (retired, or not yet loaded), so a select never shows blank for what's
 * on the record.
 */
function withCurrent(options: OrgOption[], id: number, recordId: number | null | undefined, name: string | null) {
  if (id <= 0 || id !== recordId || !name || options.some((o) => o.id === id)) return options;
  return [...options, { id, label: name }];
}

export function useGeneralEditorData(
  employee: Employee,
  draft: GeneralDraft,
  lookupEmail: string,
  enabled: boolean,
): GeneralEditorData {
  const org = useOrgReference(
    {
      businessUnitId: draft.businessUnitId > 0 ? draft.businessUnitId : null,
      teamId: draft.teamId > 0 ? draft.teamId : null,
      subTeamId: draft.subTeamId > 0 ? draft.subTeamId : null,
      careerFunctionId: draft.careerFunctionId > 0 ? draft.careerFunctionId : null,
      companyId: draft.companyId > 0 ? draft.companyId : null,
    },
    enabled,
  );
  const extra = useEditorLists(draft.careerFunctionId, enabled);
  const staff = useEmployeesBasicInfo(enabled);
  const records = useServiceRecords(lookupEmail, enabled);

  // A child list means nothing until its parent is chosen: unnarrowed, it's
  // every team in the organisation.
  const teams = draft.businessUnitId > 0 ? org.teams : [];
  const subTeams = draft.teamId > 0 ? org.subTeams : [];
  const units = draft.subTeamId > 0 ? org.units : [];
  const offices = draft.companyId > 0 ? org.offices : [];

  const designations =
    draft.careerFunctionId > 0
      ? [...extra.designations]
          // By band, unbanded last, so the band a designation implies is seen first.
          .sort((a, b) => (a.jobBand ?? Number.MAX_SAFE_INTEGER) - (b.jobBand ?? Number.MAX_SAFE_INTEGER))
          .map((d) => ({ id: d.id, label: d.jobBand != null ? `${d.designation} (JB ${d.jobBand})` : d.designation }))
      : [];
  // Only types still offered, and whatever the employee has now.
  const employmentTypes = extra.employmentTypes
    .filter((t) => t.isActive !== false || t.id === draft.employmentTypeId)
    .map((t) => ({ id: t.id, label: t.name }))
    .sort(byLabel);
  const houses = extra.houses.map((h) => ({ id: h.id, label: h.name })).sort(byLabel);
  const leadership = extra.leadershipGroups
    .filter((g) => g.isActive !== false || draft.leadershipGroupIds.includes(g.id))
    .map((g) => ({ id: g.id, label: g.name }))
    .sort(byLabel);
  const company = extra.companies.find((c) => c.id === draft.companyId);
  const workLocations = (company?.allowedLocations ?? [])
    .map((l) => l.location)
    .sort((a, b) => a.localeCompare(b));
  const probationMonthsAt = (companyId: number, workLocation: string) =>
    extra.companies
      .find((c) => c.id === companyId)
      ?.allowedLocations?.find((l) => l.location.trim().toUpperCase() === workLocation.trim().toUpperCase())
      ?.probationPeriod ?? null;
  const leads = [...new Set((staff.data ?? []).map((s) => s.workEmail).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );

  const options = {
    businessUnits: withCurrent(org.businessUnits, draft.businessUnitId, employee.businessUnitId, employee.businessUnit),
    teams: withCurrent(teams, draft.teamId, employee.teamId, employee.team),
    subTeams: withCurrent(subTeams, draft.subTeamId, employee.subTeamId, employee.subTeam),
    units: withCurrent(units, draft.unitId, employee.unitId, employee.unit),
    careerFunctions: org.careerFunctions,
    designations: withCurrent(designations, draft.designationId, employee.designationId, employee.designation),
    companies: withCurrent(org.companies, draft.companyId, employee.companyId, employee.company),
    offices: withCurrent(offices, draft.officeId, employee.officeId, employee.office),
    employmentTypes: withCurrent(employmentTypes, draft.employmentTypeId, employee.employmentTypeId, employee.employmentType),
    houses: withCurrent(houses, draft.houseId, employee.houseId, employee.house),
    leadershipGroups: leadership,
    workLocations,
    leads,
  };

  const lists: Record<string, OrgOption[]> = {
    employmentTypeId: options.employmentTypes,
    designationId: options.designations,
    companyId: options.companies,
    officeId: options.offices,
    teamId: options.teams,
    subTeamId: options.subTeams,
    businessUnitId: options.businessUnits,
    unitId: options.units,
    houseId: options.houses,
  };
  const labelIn = (list: OrgOption[] | undefined, id: number) => list?.find((o) => o.id === id)?.label;

  const priorEmployments = (records.data ?? [])
    .filter((r) => isEligiblePriorEmployment(r, draft.startDate, employee.employeeId))
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const lookedUpThisEmail = lookupEmail.trim().toLowerCase() === draft.workEmail.trim().toLowerCase();
  const priorEmploymentsSettled = records.isSuccess && lookedUpThisEmail;
  // A link the record already holds is re-checked only when this edit changes
  // what it rests on, the work email or the start date, as the backend
  // re-checks it. The lookup lists only Permanent employments under the
  // current email, so it can miss a link that's still valid.
  const saved = draftFromEmployee(employee);
  const keepsSavedLink =
    draft.continuousServiceRecord != null &&
    draft.continuousServiceRecord === saved.continuousServiceRecord &&
    draft.workEmail.trim().toLowerCase() === saved.workEmail.trim().toLowerCase() &&
    draft.startDate === saved.startDate;
  // Without the email, the Relocation option isn't shown — a link kept then
  // would be sent unseen, and refused at create.
  const staleLink =
    draft.continuousServiceRecord != null &&
    !keepsSavedLink &&
    (!isEmailAddress(draft.workEmail.trim()) ||
      (priorEmploymentsSettled && !priorEmployments.some((r) => r.id === draft.continuousServiceRecord)));

  return {
    options,
    isLoading: org.isLoading || extra.isLoading,
    // The lead list counts: failed, the Lead and Additional leads lists are
    // just empty — the People App said so ("Error fetching manager emails").
    isError: org.isError || extra.isError || Boolean(staff.isError),
    names: {
      // A designation reads without its band in the confirmation.
      of: (field, id) =>
        field === "designationId"
          ? extra.designations.find((d) => d.id === id)?.designation ?? labelIn(lists[field], id)
          : id === NONE
            ? undefined
            : labelIn(lists[field], id),
      leadership: (id) => extra.leadershipGroups.find((g) => g.id === id)?.name,
      serviceRecord: (id) => (records.data ?? []).find((r) => r.id === id)?.employeeId,
    },
    context: {
      teamHasSubTeams: draft.teamId > 0 && !org.isLoading ? subTeams.length > 0 : undefined,
      inactiveLeadership: new Map(
        extra.leadershipGroups.filter((g) => g.isActive === false).map((g) => [g.id, g.name] as const),
      ),
    },
    nameOfEmploymentType: (id) => extra.employmentTypes.find((t) => t.id === id)?.name,
    probationMonths: probationMonthsAt(draft.companyId, draft.workLocation),
    probationMonthsAt,
    priorEmployments,
    priorEmploymentsSettled,
    staleLink,
    priorEmploymentsFailed: Boolean(records.isError) && lookedUpThisEmail,
    retryPriorEmployments: () => void records.refetch(),
    priorEmploymentsChecking: Boolean(records.isFetching),
    serviceRecords: records.data ?? [],
  };
}
