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

import { describe, expect, it } from "vitest";
import type { Employee } from "@features/my/api/types";
import type { ScheduledChange } from "../api/peopleOpsTypes";
import {
  NONE,
  addMonths,
  canSchedule,
  draftFromEmployee,
  fillProbation,
  generalChangeRows,
  generalChanges,
  generalProblems,
  keptDates,
  queuedChangeNote,
  scheduleConflicts,
  withClears,
  setBusinessUnit,
  setCompany,
  setEmploymentType,
  setStatus,
  setSubTeam,
  setTeam,
  type ChangeNames,
} from "./generalInfo";

const record = (overrides: Partial<Employee> = {}): Employee =>
  ({
    employeeId: "LK100003",
    workEmail: "jane@example.com",
    epf: "EPF-1",
    employmentTypeId: 1,
    employmentType: "Permanent",
    startDate: "2021-03-07",
    probationEndDate: "2021-09-07",
    agreementEndDate: null,
    continuousServiceRecord: null,
    companyId: 10,
    company: "WSO2 - Sri Lanka",
    officeId: 20,
    office: "Colombo",
    workLocation: "Sri Lanka",
    houseId: 30,
    house: "Phoenix",
    businessUnitId: 40,
    businessUnit: "Engineering",
    teamId: 50,
    team: "Platform",
    subTeamId: 60,
    subTeam: "Runtime",
    unitId: 70,
    unit: "Core",
    leadershipGroupIds: [1],
    leadershipGroups: "Leadership Group",
    careerFunctionId: 80,
    designationId: 90,
    designation: "Software Engineer",
    secondaryJobTitle: null,
    jobRole: "Backend",
    externalDesignation: null,
    managerEmail: "lead@example.com",
    additionalManagerEmails: "a@example.com, b@example.com",
    employeeStatus: "Active",
    finalDayInOffice: null,
    finalDayOfEmployment: null,
    resignationReason: null,
    ...overrides,
  }) as Employee;

const names: ChangeNames = {
  of: (field, id) => ({ teamId: { 51: "Identity" }, subTeamId: { 61: "IAM" } })[field as "teamId"]?.[id],
  leadership: (id) => ({ 1: "Leadership Group", 2: "Senior Leadership" })[id],
  serviceRecord: (id) => ({ 5: "LK000042" })[id],
};

describe("starting an edit", () => {
  it("reads the record, with no office or unit as None and the additional leads as a list", () => {
    const d = draftFromEmployee(record({ officeId: null, unitId: null }));
    expect(d.officeId).toBe(NONE);
    expect(d.unitId).toBe(NONE);
    expect(d.additionalManagerEmails).toEqual(["a@example.com", "b@example.com"]);
  });
});

describe("cascades", () => {
  const d = draftFromEmployee(record());

  it("clears the team, sub team and unit when the business unit changes", () => {
    expect(setBusinessUnit(d, 41)).toMatchObject({ businessUnitId: 41, teamId: 0, subTeamId: 0, unitId: NONE });
  });

  it("clears the sub team and unit when the team changes, and the unit when the sub team does", () => {
    expect(setTeam(d, 51)).toMatchObject({ teamId: 51, subTeamId: 0, unitId: NONE });
    expect(setSubTeam(d, 61)).toMatchObject({ subTeamId: 61, unitId: NONE });
  });

  it("leaves everything alone when the same one is chosen again", () => {
    expect(setTeam(d, 50)).toBe(d);
  });

  // A work location is one of the company's.
  it("clears the office and work location when the company changes", () => {
    expect(setCompany(d, 11)).toMatchObject({ companyId: 11, officeId: NONE, workLocation: "" });
  });
});

describe("status", () => {
  it("starts a departure afresh on Marked leaver, even from Left", () => {
    const left = draftFromEmployee(
      record({ employeeStatus: "Left", finalDayInOffice: "2025-01-01", finalDayOfEmployment: "2025-01-31", resignationReason: "Retirement" }),
    );
    expect(setStatus(left, "Marked leaver")).toMatchObject({ finalDayInOffice: "", resignationReason: "" });
  });

  it("keeps the departure from Marked leaver to Left", () => {
    const leaving = draftFromEmployee(record({ employeeStatus: "Marked leaver", resignationReason: "Retirement" }));
    expect(setStatus(leaving, "Left").resignationReason).toBe("Retirement");
  });
});

describe("employment types", () => {
  const types: Record<number, string> = { 1: "Permanent", 2: "Probation", 3: "Internship", 4: "Consultancy", 5: "Part Time" };
  const nameOf = (id: number) => types[id];
  const d = draftFromEmployee(record({ agreementEndDate: "2027-01-01" }));

  it("keeps the probation end date between Permanent and Probation", () => {
    expect(setEmploymentType(d, 2, nameOf).draft.probationEndDate).toBe("2021-09-07");
  });

  it("drops the probation end date for a type that doesn't carry one by type", () => {
    expect(setEmploymentType(d, 4, nameOf).draft.probationEndDate).toBe("");
  });

  it("drops an agreement end date the new type doesn't have", () => {
    expect(setEmploymentType(d, 2, nameOf).draft.agreementEndDate).toBe("");
    expect(setEmploymentType(d, 4, nameOf).draft.agreementEndDate).toBe("2027-01-01");
  });

  it("gives an internship six months from the start date", () => {
    const { draft, internshipMonths } = setEmploymentType(d, 3, nameOf);
    expect(internshipMonths).toBe(6);
    expect(draft.agreementEndDate).toBe("2021-09-07");
  });

  // On a saved record the dates stay; the confirmation offers to clear them.
  it("keeps both dates on a saved record, and lists them as kept", () => {
    const { draft } = setEmploymentType(d, 5, nameOf, { saved: d });
    expect(draft).toMatchObject({ probationEndDate: "2021-09-07", agreementEndDate: "2027-01-01" });
    expect(keptDates(d, draft, nameOf)).toEqual([
      { field: "probationEndDate", label: "probation end date", date: "2021-09-07", clearable: true },
      // Needs People App backend 1.4.3.
      { field: "agreementEndDate", label: "agreement end date", date: "2027-01-01", clearable: true },
    ]);
    expect(withClears({ employmentTypeId: 5 }, ["probationEndDate"])).toEqual({ employmentTypeId: 5, probationEndDate: "" });
  });

  it("lists nothing as kept when the type didn't change, or the new type uses the date", () => {
    expect(keptDates(d, d, nameOf)).toEqual([]);
    const { draft } = setEmploymentType(d, 2, nameOf, { saved: d });
    expect(keptDates(d, draft, nameOf).map((k) => k.field)).toEqual(["agreementEndDate"]);
  });

  // Decided 2026-11-27: onboarding clears it, as the People App did; an edited
  // record keeps every date, its own and this edit's alike.
  describe("from Internship to Fixed term", () => {
    const withFixedTerm = (id: number) => (id === 6 ? "Fixed Term Contract" : types[id]);
    const permanent = draftFromEmployee(record());

    it("clears a joiner's worked-out end date, so the contract's own is typed", () => {
      const intern = setEmploymentType(permanent, 3, withFixedTerm).draft;
      expect(intern.agreementEndDate).toBe("2021-09-07");
      expect(setEmploymentType(intern, 6, withFixedTerm).draft.agreementEndDate).toBe("");
    });

    it("keeps it on an edited record, whether this edit worked it out or it was saved", () => {
      const intern = setEmploymentType(permanent, 3, withFixedTerm, { saved: permanent }).draft;
      expect(setEmploymentType(intern, 6, withFixedTerm, { saved: permanent }).draft.agreementEndDate).toBe(
        "2021-09-07",
      );
      const savedIntern = draftFromEmployee(record({ employmentTypeId: 3, agreementEndDate: "2026-06-30" }));
      expect(setEmploymentType(savedIntern, 6, withFixedTerm, { saved: savedIntern }).draft.agreementEndDate).toBe(
        "2026-06-30",
      );
    });
  });

  // An internship's date is this edit's, not the record's: back to Permanent drops it.
  it("keeps only the record's own dates, not one this edit made", () => {
    const permanent = draftFromEmployee(record());
    const intern = setEmploymentType(permanent, 3, nameOf, { saved: permanent }).draft;
    expect(intern.agreementEndDate).toBe("2021-09-07");
    const back = setEmploymentType(intern, 1, nameOf, { saved: permanent }).draft;
    expect(back.agreementEndDate).toBe("");
    expect(generalChanges(permanent, back)).toEqual({});
  });

  // People App backend 1.4.3 clears one on "".
  it("lets an agreement end date be emptied, which clears it", () => {
    expect(generalProblems(d, { ...d, agreementEndDate: "" }).agreementEndDate).toBeUndefined();
    expect(generalChanges(d, { ...d, agreementEndDate: "" })).toEqual({ agreementEndDate: "" });
  });

  it("adds months to a date, held to the end of a shorter month", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-11-15", 3)).toBe("2027-02-15");
  });

  // A date already there may have been set by hand.
  it("fills the probation end date from the work location only when there's none", () => {
    expect(fillProbation({ ...d, probationEndDate: "" }, 6).probationEndDate).toBe("2021-09-07");
    expect(fillProbation({ ...d, probationEndDate: "2021-12-01" }, 6).probationEndDate).toBe("2021-12-01");
    expect(fillProbation({ ...d, probationEndDate: "" }, null).probationEndDate).toBe("");
  });
});

describe("what gets sent", () => {
  const before = draftFromEmployee(record());

  it("sends only what changed, text trimmed and the work email lower-cased", () => {
    expect(generalChanges(before, { ...before, jobRole: " Frontend ", workEmail: "Jane@Example.com" })).toEqual({
      jobRole: "Frontend",
    });
  });

  // The People App sent null, which the backend skips: "updated", unchanged.
  it("clears EPF and the agreement end date with an empty value", () => {
    const withEnd = draftFromEmployee(record({ agreementEndDate: "2027-01-01" }));
    expect(generalChanges(withEnd, { ...withEnd, epf: "", agreementEndDate: "" })).toEqual({
      epf: "",
      agreementEndDate: "",
    });
  });

  it("clears the office and unit with None", () => {
    expect(generalChanges(before, { ...before, officeId: NONE, unitId: NONE })).toEqual({ officeId: NONE, unitId: NONE });
  });

  it("doesn't count leads or attributes put in another order", () => {
    const leads = ["B@example.com", "a@example.com"];
    const reordered = { ...before, additionalManagerEmails: leads, leadershipGroupIds: [1] };
    expect(generalChanges(before, reordered)).toEqual({});
  });

  it("removes a relocation link with the clear value", () => {
    const linked = draftFromEmployee(record({ continuousServiceRecord: 5 }));
    expect(generalChanges(linked, { ...linked, continuousServiceRecord: null })).toEqual({ continuousServiceRecord: NONE });
  });

  it("sends the departure with a move to Marked leaver", () => {
    const after = {
      ...setStatus(before, "Marked leaver"),
      finalDayInOffice: "2026-12-20",
      finalDayOfEmployment: "2026-12-31",
      resignationReason: "retirement",
    };
    expect(generalChanges(before, after)).toEqual({
      employeeStatus: "Marked leaver",
      finalDayInOffice: "2026-12-20",
      finalDayOfEmployment: "2026-12-31",
      resignationReason: "Retirement",
    });
  });
});

describe("what's wrong", () => {
  const before = draftFromEmployee(record());

  it("needs what the People App needs", () => {
    const p = generalProblems(before, { ...before, managerEmail: "", houseId: 0, workLocation: "" });
    expect(p).toEqual({
      managerEmail: "Lead email is required",
      houseId: "House is required",
      workLocation: "Work location is required",
    });
  });

  // The column and the backend take 100; a cap of 20 left records with a
  // longer title unable to save any edit.
  it("takes a secondary job title up to the backend's 100 characters", () => {
    const longTitle = { ...before, secondaryJobTitle: "a".repeat(100) };
    expect(generalProblems(longTitle, { ...longTitle, jobRole: "QA" }).secondaryJobTitle).toBeUndefined();
    expect(generalProblems(before, { ...before, secondaryJobTitle: "a".repeat(101) }).secondaryJobTitle).toBe(
      "Secondary job title must be at most 100 characters",
    );
  });

  // The backend can't clear a sub team; the People App left the old one in place.
  it("won't let a sub team be removed", () => {
    const moved = setTeam(before, 51);
    expect(generalProblems(before, moved, { teamHasSubTeams: true }).subTeamId).toBe(
      "Choose a sub team — a sub team can't be removed once set",
    );
    expect(generalProblems(before, moved, { teamHasSubTeams: false }).subTeamId).toMatch(/has no sub teams/);
    expect(generalProblems(before, setSubTeam(moved, 61)).subTeamId).toBeUndefined();
  });

  it("lets someone without a sub team move to a team without them", () => {
    const none = draftFromEmployee(record({ subTeamId: null }));
    expect(generalProblems(none, setTeam(none, 51), { teamHasSubTeams: false }).subTeamId).toBeUndefined();
  });

  it("names a retired leadership attribute only once the attributes are changed", () => {
    const inactiveLeadership = new Map([[1, "Leadership Group"]]);
    expect(generalProblems(before, before, { inactiveLeadership }).leadershipGroupIds).toBeUndefined();
    expect(
      generalProblems(before, { ...before, leadershipGroupIds: [1, 2] }, { inactiveLeadership }).leadershipGroupIds,
    ).toBe("Leadership Group can no longer be given — remove it to save");
  });

  it("asks for the departure when the status moves to a leaver", () => {
    const p = generalProblems(before, setStatus(before, "Marked leaver"));
    expect(p.finalDayInOffice).toBe("Last day in office is required");
    expect(p.resignationReason).toBe("Resignation reason is required");
  });
});

describe("how the changes read", () => {
  it("names the old value from the record and the new one from the list", () => {
    const e = record();
    const before = draftFromEmployee(e);
    const after = setSubTeam(setTeam(before, 51), 61);
    expect(generalChangeRows(e, before, generalChanges(before, after), names)).toEqual([
      { label: "Team", from: "Platform", to: "Identity" },
      { label: "Sub team", from: "Runtime", to: "IAM" },
      { label: "Unit", from: "Core", to: "—" },
    ]);
  });

  it("writes dates as the record does and leadership attributes by name", () => {
    const e = record();
    const before = draftFromEmployee(e);
    const rows = generalChangeRows(
      e,
      before,
      generalChanges(before, { ...before, startDate: "2021-04-01", leadershipGroupIds: [1, 2] }),
      names,
    );
    expect(rows).toEqual([
      { label: "Start date", from: "7 Mar 2021", to: "1 Apr 2021" },
      { label: "Leadership attributes", from: "Leadership Group", to: "Leadership Group, Senior Leadership" },
    ]);
  });
});

describe("scheduling", () => {
  it("is offered when the backend can hold every change", () => {
    expect(canSchedule({ teamId: 51, subTeamId: 61, unitId: NONE })).toBe(true);
    expect(canSchedule({ probationEndDate: "" })).toBe(true);
  });

  it("isn't offered for what the backend can't schedule", () => {
    expect(canSchedule({ teamId: 51, leadershipGroupIds: [2] })).toBe(false);
    expect(canSchedule({ employeeStatus: "Left" })).toBe(false);
    expect(canSchedule({ continuousServiceRecord: 5 })).toBe(false);
  });

  // A scheduled "" would be stored as "", not cleared.
  it("isn't offered for a clear the backend can't schedule", () => {
    expect(canSchedule({ epf: "" })).toBe(false);
  });

  // The backend turns these into NULL (agreement end date: People App backend 1.4.3).
  it("is offered for a cleared probation or agreement end date", () => {
    expect(canSchedule({ probationEndDate: "" })).toBe(true);
    expect(canSchedule({ agreementEndDate: "" })).toBe(true);
  });

  // A team move for next month clears the unit; backend 1.4.3 stores the
  // scheduled "None" as NULL instead of writing -1 on the day.
  it("is offered for a move that clears the office or unit", () => {
    expect(canSchedule({ teamId: 51, subTeamId: 61, unitId: NONE })).toBe(true);
    expect(canSchedule({ companyId: 11, officeId: NONE, workLocation: "UAE" })).toBe(true);
  });

  it("names the fields that already have a change queued", () => {
    const pending = [{ changes: { team_id: 12, unit_id: null } }] as unknown as ScheduledChange[];
    expect(scheduleConflicts({ teamId: 51, jobRole: "x" }, pending)).toEqual(["Team"]);
  });

  // The scheduler applies a queued change only while its fields hold what
  // they held when it was scheduled, so only one of the two ever lands.
  it("says which change a queued one loses to", () => {
    expect(queuedChangeNote([], "now")).toBeNull();
    expect(queuedChangeNote(["Team", "Job role"], "now")).toBe(
      "Team, Job role already have changes scheduled. Changing them now means those changes will be skipped " +
        "on their dates.",
    );
    expect(queuedChangeNote(["Team", "Job role"], "later")).toBe(
      "Team, Job role already have changes scheduled. Only the earlier change will apply; " +
        "the later one will be skipped.",
    );
  });
});
