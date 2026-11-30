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

// The People App's onboarding wizard, as rules: the personal details, the job
// details (General information's rules, with a joiner's differences), who the
// NIC/Passport says this is, and the request that creates them.
//
// The backend derives the rest: the employee ID (unless it's a fixed-term
// contract), the house, and New joiner for a start date still to come.

import type { EmergencyContact } from "@features/my/api/types";
import { GENDER_OPTIONS } from "@features/my/api/orgTypes";
import { contactsProblem, toSavedContact } from "@features/my/util/emergencyContacts";
import { isEmailAddress } from "@features/my/util/emailAddress";
import { isPhoneNumber } from "@features/my/util/phoneNumber";
import type { ServiceRecord } from "../api/useEditorLists";
import { NONE, employmentKind, generalProblems, type GeneralDraft, type GeneralProblems, type ProblemContext } from "../employees/generalInfo";

// ---- Personal details ----------------------------------------------------

export interface PersonalDraft {
  title: string;
  firstName: string;
  lastName: string;
  /** "First Last" until someone changes it. */
  fullName: string;
  fullNameEdited: boolean;
  nicOrPassport: string;
  dob: string;
  gender: string;
  nationality: string;
  personalEmail: string;
  personalPhone: string;
  residentNumber: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  stateOrProvince: string;
  postalCode: string;
  country: string;
  emergencyContacts: EmergencyContact[];
}

export const EMPTY_PERSONAL: PersonalDraft = {
  title: "",
  firstName: "",
  lastName: "",
  fullName: "",
  fullNameEdited: false,
  nicOrPassport: "",
  dob: "",
  gender: "",
  nationality: "",
  personalEmail: "",
  personalPhone: "",
  residentNumber: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  stateOrProvince: "",
  postalCode: "",
  country: "",
  emergencyContacts: [],
};

/** A change to the personal details; the full name follows the names until it's edited. */
export function updatePersonal(d: PersonalDraft, patch: Partial<PersonalDraft>): PersonalDraft {
  const next = { ...d, ...patch };
  if ("fullName" in patch) return { ...next, fullNameEdited: true };
  if (!next.fullNameEdited && ("firstName" in patch || "lastName" in patch)) {
    next.fullName = `${next.firstName.trim()} ${next.lastName.trim()}`.trim();
  }
  return next;
}

export type PersonalProblems = Partial<Record<Exclude<keyof PersonalDraft, "fullNameEdited">, string>>;

const NIC_PATTERN = /^[A-Za-z0-9\- ]{5,20}$/;

// people-app's personalInfoValidationSchema, with the backend's lengths for
// the phone numbers, which the People App left unchecked.
export function personalProblems(d: PersonalDraft): PersonalProblems {
  const p: PersonalProblems = {};
  const required: [keyof PersonalProblems, string, number?][] = [
    ["title", "Title"],
    ["firstName", "First name", 100],
    ["lastName", "Last name", 100],
    ["nicOrPassport", "NIC/Passport"],
    ["fullName", "Full name", 255],
    ["dob", "Date of birth"],
    ["gender", "Gender"],
    ["nationality", "Nationality", 100],
  ];
  for (const [key, label, max] of required) {
    const value = String(d[key]).trim();
    if (!value) p[key] = `${label} is required`;
    else if (max && value.length > max) p[key] = `${label} must be at most ${max} characters`;
  }
  const nic = d.nicOrPassport.trim();
  if (nic && !NIC_PATTERN.test(nic)) {
    p.nicOrPassport = "NIC/Passport must contain only letters, numbers, hyphens, or spaces (5-20 characters)";
  }
  if (d.gender && !(GENDER_OPTIONS as readonly string[]).includes(d.gender)) p.gender = "Invalid gender selected";
  const email = d.personalEmail.trim();
  if (email && !isEmailAddress(email)) p.personalEmail = "Invalid email format";
  else if (email.length > 254) p.personalEmail = "Email must be at most 254 characters";
  const phone = (key: "personalPhone" | "residentNumber", label: string) => {
    const value = d[key].trim();
    if (value && !isPhoneNumber(value)) p[key] = `Invalid ${label} format`;
    else if (value.length > 100) p[key] = `${label[0].toUpperCase()}${label.slice(1)} must be at most 100 characters`;
  };
  phone("personalPhone", "personal phone number");
  phone("residentNumber", "resident number");
  const lengths: [keyof PersonalProblems, string, number][] = [
    ["addressLine1", "Address line 1", 255],
    ["addressLine2", "Address line 2", 255],
    ["city", "City", 100],
    ["stateOrProvince", "State/Province", 100],
    ["postalCode", "Postal code", 20],
    ["country", "Country", 100],
  ];
  for (const [key, label, max] of lengths) {
    if (String(d[key]).trim().length > max) p[key] = `${label} must be at most ${max} characters`;
  }
  const contacts = contactsProblem(d.emergencyContacts);
  if (contacts) p.emergencyContacts = contacts;
  return p;
}

// ---- Job details ---------------------------------------------------------

export interface JobDraft extends GeneralDraft {
  /** Typed in only for a fixed-term contract; every other type's is generated. */
  employeeId: string;
}

export const EMPTY_JOB: JobDraft = {
  workEmail: "",
  epf: "",
  employmentTypeId: 0,
  startDate: "",
  probationEndDate: "",
  agreementEndDate: "",
  continuousServiceRecord: null,
  companyId: 0,
  officeId: NONE,
  workLocation: "",
  houseId: 0,
  businessUnitId: 0,
  teamId: 0,
  subTeamId: 0,
  unitId: NONE,
  leadershipGroupIds: [],
  careerFunctionId: 0,
  designationId: 0,
  secondaryJobTitle: "",
  jobRole: "",
  externalDesignation: "",
  managerEmail: "",
  additionalManagerEmails: [],
  employeeStatus: "Active",
  finalDayInOffice: "",
  finalDayOfEmployment: "",
  resignationReason: "",
  employeeId: "",
};

export interface JobContext extends ProblemContext {
  nameOfEmploymentType: (id: number) => string | undefined;
  /** The EPF check's answer for the EPF as typed; undefined until it's been asked. */
  epfTaken?: boolean;
}

/**
 * General information's rules, as a joiner has them: the work email may wait
 * for the account, the house is the backend's to assign, and a fixed-term
 * contract needs its Employee ID typed in.
 */
export function jobProblems(job: JobDraft, ctx: JobContext): GeneralProblems & { employeeId?: string } {
  const p: GeneralProblems & { employeeId?: string } = generalProblems(EMPTY_JOB, job, {
    ...ctx,
    workEmailOptional: true,
    houseAssigned: true,
  });
  if (!p.epf && ctx.epfTaken) p.epf = "EPF already exists";
  if (employmentKind(ctx.nameOfEmploymentType(job.employmentTypeId)).isFixedTerm) {
    const id = job.employeeId.trim();
    if (!id) p.employeeId = "Employee ID is required for fixed-term employment";
    else if (id.length > 50) p.employeeId = "Employee ID must be at most 50 characters";
    // The backend takes the house from the ID's number; one with no number,
    // or letters after it, fails there.
    else if (!/^[^\d\s]*\d+$/.test(id)) p.employeeId = "Use a prefix followed by digits, like FT1001";
  }
  return p;
}

// ---- Who this is ---------------------------------------------------------

export interface EmploymentMatch {
  employeeId: string;
  firstName: string | null;
  lastName: string | null;
  employeeStatus: string;
}

/** What the backend knows of the person behind a NIC/Passport. */
export interface ReturningEmployee {
  /** Their latest employment; null for someone new. */
  latestEmployment: EmploymentMatch | null;
  /** Employed now or already onboarded (Active or New joiner). */
  isCurrentEmployee: boolean;
  /** Their latest real work email; null when their records hold only placeholders. */
  formerWorkEmail: string | null;
}

export interface IdentityNotice {
  severity: "error" | "warning" | "info";
  message: string;
}

const nameAndId = (m: { firstName: string | null; lastName: string | null; employeeId: string }) =>
  `${`${m.firstName ?? ""} ${m.lastName ?? ""}`.trim() || "N/A"} (${m.employeeId})`;

/**
 * The People App's notices: someone who can't be onboarded again, a returning
 * employee and the work email to rehire them under, or a work email that's
 * taken or belonged to someone before.
 */
export function identityNotice(
  returning: ReturningEmployee | null | undefined,
  workEmail: string,
  /** The employments under the work email, once they're known for it. */
  recordsForEmail: (ServiceRecord & { firstName?: string | null; lastName?: string | null })[] | null,
): IdentityNotice | null {
  const former = returning?.latestEmployment ?? null;
  if (former && returning?.isCurrentEmployee) {
    return {
      severity: "error",
      message: `This NIC/Passport belongs to ${nameAndId(former)}, who is ${former.employeeStatus}. They can't be onboarded again.`,
    };
  }
  if (former && returning?.formerWorkEmail) {
    // The backend refuses a rehire under any other email, or none — at Create.
    // Only their latest is known here, and an earlier one they held is
    // accepted too, so another is warned about rather than blocked.
    if (workEmail.toLowerCase() !== returning.formerWorkEmail.trim().toLowerCase()) {
      return {
        severity: "warning",
        message:
          `Returning employee: ${nameAndId(former)}. Create will be refused unless they're rehired under a ` +
          `work email they held before, such as ${returning.formerWorkEmail}.`,
      };
    }
    return {
      severity: "info",
      message: `Returning employee: ${nameAndId(former)}. To rehire them, use a work email they held before — ${returning.formerWorkEmail}.`,
    };
  }
  if (former) {
    return {
      severity: "info",
      message: `Returning employee: ${nameAndId(former)}. Their previous work email isn't on record — enter their work email, or leave it empty if the account isn't created yet.`,
    };
  }
  if (!recordsForEmail || recordsForEmail.length === 0) return null;
  // Only an Active or New joiner employee holds on to their email; a Marked
  // leaver's is free, so someone relocating can keep it.
  const holder = recordsForEmail.find((r) => r.employeeStatus === "Active" || r.employeeStatus === "New joiner");
  const named = (r: (typeof recordsForEmail)[number]) =>
    nameAndId({ firstName: r.firstName ?? null, lastName: r.lastName ?? null, employeeId: r.employeeId });
  if (holder) return { severity: "warning", message: `${workEmail} is already in use by ${named(holder)}.` };
  return {
    severity: "info",
    message: `This work email belonged to ${named(recordsForEmail[0])}. If this is the same person, link their earlier employment with the Relocation option.`,
  };
}

// ---- The request ---------------------------------------------------------

const text = (value: string) => value.trim() || undefined;

/** POST /employees: what was filled in, trimmed; nothing for what was left empty. */
export function toCreatePayload(personal: PersonalDraft, job: JobDraft, nameOfEmploymentType: (id: number) => string | undefined) {
  const manager = job.managerEmail.trim().toLowerCase();
  const additional = [...new Set(job.additionalManagerEmails.map((e) => e.trim().toLowerCase()))].filter(
    (e) => e && e !== manager,
  );
  const fixedTerm = employmentKind(nameOfEmploymentType(job.employmentTypeId)).isFixedTerm;
  return {
    firstName: personal.firstName.trim(),
    lastName: personal.lastName.trim(),
    epf: text(job.epf),
    workEmail: text(job.workEmail.toLowerCase()),
    workLocation: job.workLocation.trim(),
    startDate: job.startDate,
    secondaryJobTitle: text(job.secondaryJobTitle),
    jobRole: text(job.jobRole),
    externalDesignation: text(job.externalDesignation),
    managerEmail: manager,
    additionalManagerEmails: additional,
    probationEndDate: text(job.probationEndDate),
    agreementEndDate: text(job.agreementEndDate),
    employmentTypeId: job.employmentTypeId,
    designationId: job.designationId,
    companyId: job.companyId,
    officeId: job.officeId > 0 ? job.officeId : undefined,
    businessUnitId: job.businessUnitId,
    teamId: job.teamId,
    subTeamId: job.subTeamId > 0 ? job.subTeamId : undefined,
    unitId: job.unitId > 0 ? job.unitId : undefined,
    employeeId: fixedTerm ? text(job.employeeId) : undefined,
    continuousServiceRecord: job.continuousServiceRecord ?? undefined,
    personalInfo: {
      nicOrPassport: personal.nicOrPassport.trim(),
      title: personal.title,
      firstName: personal.firstName.trim(),
      lastName: personal.lastName.trim(),
      fullName: personal.fullName.trim() || `${personal.firstName.trim()} ${personal.lastName.trim()}`,
      dob: personal.dob,
      gender: personal.gender,
      nationality: personal.nationality.trim(),
      personalEmail: text(personal.personalEmail.toLowerCase()),
      personalPhone: text(personal.personalPhone),
      residentNumber: text(personal.residentNumber),
      addressLine1: text(personal.addressLine1),
      addressLine2: text(personal.addressLine2),
      city: text(personal.city),
      stateOrProvince: text(personal.stateOrProvince),
      postalCode: text(personal.postalCode),
      country: text(personal.country),
      emergencyContacts: personal.emergencyContacts.map(toSavedContact),
    },
  };
}

export type CreateEmployeePayload = ReturnType<typeof toCreatePayload>;
