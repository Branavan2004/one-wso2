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
import { contactFieldProblems, contactListProblem, contactsProblem } from "@features/my/util/emergencyContacts";
import {
  EMPTY_JOB,
  EMPTY_PERSONAL,
  identityNotice,
  jobProblems,
  personalProblems,
  toCreatePayload,
  updatePersonal,
  type JobDraft,
  type PersonalDraft,
} from "./onboarding";

const types: Record<number, string> = { 1: "Permanent", 2: "Fixed Term Contract" };
const nameOf = (id: number) => types[id];

const person: PersonalDraft = {
  ...EMPTY_PERSONAL,
  title: "Ms",
  firstName: "Jane",
  lastName: "Perera",
  fullName: "Jane Perera",
  nicOrPassport: "199012345678",
  dob: "1990-01-01",
  gender: "Female",
  nationality: "Sri Lankan",
};

const job: JobDraft = {
  ...EMPTY_JOB,
  employmentTypeId: 1,
  startDate: "2026-12-01",
  companyId: 10,
  workLocation: "Sri Lanka",
  businessUnitId: 40,
  teamId: 50,
  careerFunctionId: 80,
  designationId: 90,
  managerEmail: "lead@example.com",
};

describe("personal details", () => {
  it("fills the full name from the names until it's changed by hand", () => {
    let d = updatePersonal(EMPTY_PERSONAL, { firstName: "Jane" });
    d = updatePersonal(d, { lastName: "Perera" });
    expect(d.fullName).toBe("Jane Perera");
    d = updatePersonal(d, { fullName: "Jane A. Perera" });
    d = updatePersonal(d, { firstName: "Janet" });
    expect(d.fullName).toBe("Jane A. Perera");
  });

  it("needs what the People App needs", () => {
    expect(personalProblems(EMPTY_PERSONAL)).toMatchObject({
      title: "Title is required",
      firstName: "First name is required",
      nicOrPassport: "NIC/Passport is required",
      dob: "Date of birth is required",
      gender: "Gender is required",
      nationality: "Nationality is required",
    });
    expect(personalProblems(person)).toEqual({});
  });

  it("holds the NIC/Passport, email and phone numbers to their formats", () => {
    const p = personalProblems({ ...person, nicOrPassport: "AB#1", personalEmail: "jane@", personalPhone: "call me" });
    expect(p.nicOrPassport).toMatch(/5-20 characters/);
    expect(p.personalEmail).toBe("Invalid email format");
    expect(p.personalPhone).toBe("Invalid personal phone number format");
  });
});

// The database's limits — a server error in the People App.
describe("emergency contacts", () => {
  const contact = { name: "Sam", relationship: "Brother", telephone: null, mobile: "0771234567" };

  it("can't share a mobile number", () => {
    expect(contactsProblem([contact, { ...contact, name: "Alex" }])).toBe(
      "Each emergency contact needs a different mobile number",
    );
  });

  it("keeps phone numbers to 20 characters", () => {
    expect(contactsProblem([{ ...contact, mobile: "0".repeat(21) }])).toBe("Mobile must be at most 20 characters");
  });

  // Said under each field, in the People App's words; together with the
  // list's own problem, exactly what stops a save.
  it("names each field's problem, a shared mobile on the later contact", () => {
    const rows = [
      { name: "", relationship: "r".repeat(101), telephone: "abc", mobile: "" },
      { ...contact },
      { ...contact, name: "Alex", telephone: "0".repeat(21) },
    ];
    expect(contactFieldProblems(rows)).toEqual([
      {
        name: "Name is required",
        relationship: "Relationship must be at most 100 characters",
        telephone: "Invalid telephone number format",
        mobile: "Mobile is required",
      },
      {},
      { telephone: "Telephone must be at most 20 characters", mobile: "Another contact already has this mobile number" },
    ]);
    expect(contactFieldProblems([{ ...contact, mobile: "07x" }])).toEqual([{ mobile: "Invalid mobile number format" }]);
    expect(contactListProblem([contact, contact, contact, contact])).toBeNull();
    expect(contactListProblem([contact, contact, contact, contact, contact])).toBe(
      "Remove contacts until there are 4 or fewer to save.",
    );
  });

  // The same as on the profile cards: the database's columns.
  it("keeps a name to 150 characters and a relationship to 100", () => {
    expect(contactsProblem([{ ...contact, name: "a".repeat(150), relationship: "r".repeat(100) }])).toBeNull();
    expect(contactsProblem([{ ...contact, name: "a".repeat(151) }])).toBe("Name must be at most 150 characters");
    expect(contactsProblem([{ ...contact, relationship: "r".repeat(101) }])).toBe(
      "Relationship must be at most 100 characters",
    );
  });
});

describe("job details", () => {
  it("lets the work email wait for the account, but not take the shared placeholder", () => {
    expect(jobProblems(job, { nameOfEmploymentType: nameOf })).toEqual({});
    expect(jobProblems({ ...job, workEmail: "future-joiner@wso2.com" }, { nameOfEmploymentType: nameOf }).workEmail).toBe(
      "Leave the work email empty when the account is not created yet",
    );
  });

  it("says so when the EPF is taken", () => {
    expect(jobProblems({ ...job, epf: "E1" }, { nameOfEmploymentType: nameOf, epfTaken: true }).epf).toBe("EPF already exists");
  });

  // The backend reads the house from the ID's number.
  it("needs a fixed-term contract's Employee ID, as a prefix and digits", () => {
    const fixed = { ...job, employmentTypeId: 2 };
    const problem = (employeeId: string) => jobProblems({ ...fixed, employeeId }, { nameOfEmploymentType: nameOf }).employeeId;
    expect(problem("")).toBe("Employee ID is required for fixed-term employment");
    expect(problem("FTC")).toBe("Use a prefix followed by digits, like FT1001");
    expect(problem("FT12AB")).toBe("Use a prefix followed by digits, like FT1001");
    expect(problem("FT1001")).toBeUndefined();
  });
});

describe("who this is", () => {
  const former = { employeeId: "LK100001", firstName: "Jane", lastName: "Perera", employeeStatus: "Left" };

  it("won't onboard someone employed now", () => {
    expect(
      identityNotice({ latestEmployment: { ...former, employeeStatus: "Active" }, isCurrentEmployee: true, formerWorkEmail: null }, "", null),
    ).toEqual({
      severity: "error",
      message: "This NIC/Passport belongs to Jane Perera (LK100001), who is Active. They can't be onboarded again.",
    });
  });

  it("names a returning employee's former work email", () => {
    const identity = { latestEmployment: former, isCurrentEmployee: false, formerWorkEmail: "jane@example.com" };
    expect(identityNotice(identity, "Jane@Example.com", null)).toEqual({
      severity: "info",
      message:
        "Returning employee: Jane Perera (LK100001). " +
        "To rehire them, use a work email they held before — jane@example.com.",
    });
  });

  // The backend refuses a rehire under an email they didn't hold, or none, at
  // Create; an earlier one they held is accepted, so it's a warning.
  it("warns when a returning employee's email isn't the one they held", () => {
    const identity = { latestEmployment: former, isCurrentEmployee: false, formerWorkEmail: "jane@example.com" };
    const warning = {
      severity: "warning",
      message:
        "Returning employee: Jane Perera (LK100001). Create will be refused unless they're rehired under a " +
        "work email they held before, such as jane@example.com.",
    };
    expect(identityNotice(identity, "jane.perera@example.com", null)).toEqual(warning);
    expect(identityNotice(identity, "", null)).toEqual(warning);
  });

  it("says when a new person's work email is taken", () => {
    const records = [{ id: 1, employeeId: "LK100009", startDate: "2020-01-01", employeeStatus: "Active", firstName: "Sam", lastName: "Silva" }];
    expect(identityNotice(null, "sam@example.com", records)).toEqual({
      severity: "warning",
      message: "sam@example.com is already in use by Sam Silva (LK100009).",
    });
  });

  it("says nothing for someone new", () => {
    expect(identityNotice({ latestEmployment: null, isCurrentEmployee: false, formerWorkEmail: null }, "", [])).toBeNull();
  });
});

describe("the request", () => {
  it("sends what was filled in, trimmed, and nothing for the rest", () => {
    const body = toCreatePayload(
      { ...person, personalEmail: " Jane@Mail.com " },
      { ...job, additionalManagerEmails: ["lead@example.com", "B@example.com", "b@example.com"], employeeId: "FT1" },
      nameOf,
    );
    expect(body).toMatchObject({
      workEmail: undefined,
      officeId: undefined,
      subTeamId: undefined,
      unitId: undefined,
      // Only a fixed-term contract's ID is typed in.
      employeeId: undefined,
      continuousServiceRecord: undefined,
      // The lead isn't their own additional lead, and nobody is listed twice.
      additionalManagerEmails: ["b@example.com"],
    });
    expect(body.personalInfo).toMatchObject({ personalEmail: "jane@mail.com", fullName: "Jane Perera", emergencyContacts: [] });
  });
});
