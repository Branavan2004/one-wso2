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

// The People App's Career Functions rules: how the lists are ordered and
// filtered, what a name may be, when something can't be switched off, and
// what an edit sends. The backend and its unique indexes have the final say;
// these let the dialogs say so before a request is made.

export interface CareerFunction {
  id: number;
  careerFunction: string;
  isActive: boolean;
  activeEmployeeCount: number;
}

export interface Designation {
  id: number;
  designation: string;
  jobBand: number | null;
  /** Null for a designation from before every one had to belong to a career function. */
  careerFunctionId: number | null;
  isActive: boolean;
  activeEmployeeCount: number;
}

export type StatusFilter = "all" | "active" | "inactive";

export const NAME_MAX_LENGTH = 150;
/** The backend's "no job band" when changing one. */
export const JOB_BAND_CLEAR = -1;

const matchesStatus = (isActive: boolean, status: StatusFilter) =>
  status === "all" || (status === "active" ? isActive : !isActive);
const matchesText = (text: string, query: string) => {
  const q = query.trim().toLowerCase();
  return !q || text.toLowerCase().includes(q);
};

/** Active ones first, each group by name. "All" by default, so retired ones stay in sight. */
export function visibleCareerFunctions(
  careerFunctions: CareerFunction[],
  query: string,
  status: StatusFilter,
): CareerFunction[] {
  return careerFunctions
    .filter((cf) => matchesStatus(cf.isActive, status) && matchesText(cf.careerFunction, query))
    .sort((a, b) => (a.isActive !== b.isActive ? (a.isActive ? -1 : 1) : a.careerFunction.localeCompare(b.careerFunction)));
}

/**
 * Whether the "Unassigned" entry — designations belonging to no career
 * function — is listed. It has no status of its own, so only the search
 * hides it.
 */
export function showsUnassigned(designations: Designation[], query: string): boolean {
  return designations.some((d) => d.careerFunctionId === null) && matchesText("Unassigned", query);
}

/**
 * The active employees and new joiners across the unassigned designations, as
 * the backend counts a career function's.
 */
export const unassignedEmployeeCount = (designations: Designation[]) =>
  designations.filter((d) => d.careerFunctionId === null).reduce((sum, d) => sum + d.activeEmployeeCount, 0);

/**
 * What opens first: the first active career function, else the unassigned
 * designations, else any career function. Undefined while there's nothing.
 */
export function firstSelection(careerFunctions: CareerFunction[], designations: Designation[]): number | null | undefined {
  const byName = (a: CareerFunction, b: CareerFunction) => a.careerFunction.localeCompare(b.careerFunction);
  const active = careerFunctions.filter((cf) => cf.isActive).sort(byName);
  if (active.length > 0) return active[0].id;
  if (designations.some((d) => d.careerFunctionId === null)) return null;
  return [...careerFunctions].sort(byName)[0]?.id;
}

/**
 * Active first; within each, by job band so the ladder reads bottom-up, with
 * no band last (unset, not band zero), then by name.
 */
export function visibleDesignations(designations: Designation[], query: string, status: StatusFilter): Designation[] {
  return designations
    .filter((d) => matchesStatus(d.isActive, status) && matchesText(d.designation, query))
    .sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      if (a.jobBand !== b.jobBand) {
        if (a.jobBand === null) return 1;
        if (b.jobBand === null) return -1;
        return a.jobBand - b.jobBand;
      }
      return a.designation.localeCompare(b.designation);
    });
}

export type DesignationSortKey = "designation" | "jobBand" | "employees" | "status";
export type DesignationSort = { key: DesignationSortKey; direction: "asc" | "desc" } | null;

/**
 * Designations ordered by the column heading last clicked, or left in the
 * order visibleDesignations gives (`null`), as the People App's grid did.
 *
 * A designation with no job band sorts last whichever way the band runs, so
 * a descending list doesn't open on blanks. The sort is stable: rows that
 * tie keep the starting order (active first, then job band, then name).
 */
export function sortDesignations(rows: Designation[], sort: DesignationSort): Designation[] {
  if (!sort) return rows;
  const sign = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    switch (sort.key) {
      case "designation":
        return sign * a.designation.localeCompare(b.designation, undefined, { sensitivity: "base" });
      case "jobBand":
        if (a.jobBand === null || b.jobBand === null) return Number(a.jobBand === null) - Number(b.jobBand === null);
        return sign * (a.jobBand - b.jobBand);
      case "employees":
        return sign * (a.activeEmployeeCount - b.activeEmployeeCount);
      case "status":
        return sign * (Number(b.isActive) - Number(a.isActive));
    }
  });
}

/** The job bands a list spans — "5", "3–7", or "—" when none has one. */
export function jobBandRange(designations: Designation[]): string {
  const bands = designations.map((d) => d.jobBand).filter((b): b is number => b !== null);
  if (bands.length === 0) return "—";
  const min = Math.min(...bands);
  const max = Math.max(...bands);
  return min === max ? `${min}` : `${min}–${max}`;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A career function's name is unique across all of them, retired ones included. */
export function careerFunctionNameProblem(name: string, all: CareerFunction[], excludeId?: number): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return "Name is required";
  if (trimmed.length > NAME_MAX_LENGTH) return `Name must be at most ${NAME_MAX_LENGTH} characters`;
  if (all.some((cf) => cf.id !== excludeId && sameName(cf.careerFunction, trimmed))) {
    return "A career function with this name already exists.";
  }
  return undefined;
}

/**
 * A designation's name is unique among the active ones in its career
 * function. One being switched off can't clash — and that's how an existing
 * clash is put right.
 */
export function designationNameProblem(
  name: string,
  careerFunctionId: number | null,
  willBeActive: boolean,
  all: Designation[],
  excludeId?: number,
): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return "Name is required";
  if (trimmed.length > NAME_MAX_LENGTH) return `Name must be at most ${NAME_MAX_LENGTH} characters`;
  const clash =
    willBeActive &&
    all.some(
      (d) => d.isActive && d.id !== excludeId && d.careerFunctionId === careerFunctionId && sameName(d.designation, trimmed),
    );
  return clash ? "An active designation with this name already exists in this career function." : undefined;
}

/** Empty, or a whole number from 0 — -1 would mean "clear" to the backend. */
export function jobBandProblem(raw: string): string | undefined {
  const text = raw.trim();
  if (!text) return undefined;
  if (!/^-?\d+$/.test(text)) return "Job band must be a whole number";
  if (Number(text) < 0) return "Job band cannot be negative";
  return undefined;
}

const employees = (n: number) => `${n} active ${n === 1 ? "employee or new joiner" : "employees or new joiners"}`;

/**
 * Why it can't be switched off now, if it can't: it still has active employees
 * or new joiners. Switching on is always allowed.
 */
export function careerFunctionDeactivationBlocked(cf: CareerFunction | null | undefined, activeNow: boolean): string | null {
  return cf && activeNow && cf.activeEmployeeCount > 0
    ? `This career function has ${employees(cf.activeEmployeeCount)} and cannot be deactivated.`
    : null;
}

export function designationDeactivationBlocked(d: Designation | null | undefined, activeNow: boolean): string | null {
  return d && activeNow && d.activeEmployeeCount > 0
    ? `This designation has ${employees(d.activeEmployeeCount)} and cannot be deactivated.`
    : null;
}

/**
 * The career functions a designation can be put under: the active ones, and
 * its own even when that's been retired — so editing it doesn't silently move
 * it — but never into another retired one.
 */
export function selectableCareerFunctions(all: CareerFunction[], currentId: number | null | undefined): CareerFunction[] {
  return all
    .filter((cf) => cf.isActive || cf.id === currentId)
    .sort((a, b) => a.careerFunction.localeCompare(b.careerFunction));
}

export interface CareerFunctionPatch {
  careerFunction?: string;
  isActive?: boolean;
}

/** Only what changed, so a rename never carries a status the backend would check. */
export function careerFunctionPatch(cf: CareerFunction, name: string, isActive: boolean): CareerFunctionPatch {
  return {
    ...(name.trim() !== cf.careerFunction && { careerFunction: name.trim() }),
    ...(isActive !== cf.isActive && { isActive }),
  };
}

export interface DesignationDraft {
  designation: string;
  jobBand: string;
  careerFunctionId: number | null;
  isActive: boolean;
}

export interface DesignationPatch {
  designation?: string;
  jobBand?: number;
  careerFunctionId?: number;
  isActive?: boolean;
}

/** Only what changed; a removed job band is sent as the backend's clear. */
export function designationPatch(d: Designation, draft: DesignationDraft): DesignationPatch {
  const band = draft.jobBand.trim() === "" ? null : Number(draft.jobBand);
  return {
    ...(draft.designation.trim() !== d.designation && { designation: draft.designation.trim() }),
    ...(band !== d.jobBand && { jobBand: band ?? JOB_BAND_CLEAR }),
    ...(draft.careerFunctionId !== d.careerFunctionId && draft.careerFunctionId != null && {
      careerFunctionId: draft.careerFunctionId,
    }),
    ...(draft.isActive !== d.isActive && { isActive: draft.isActive }),
  };
}
