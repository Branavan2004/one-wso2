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
import {
  JOB_BAND_CLEAR,
  careerFunctionDeactivationBlocked,
  careerFunctionNameProblem,
  careerFunctionPatch,
  designationNameProblem,
  designationPatch,
  firstSelection,
  jobBandProblem,
  jobBandRange,
  selectableCareerFunctions,
  showsUnassigned,
  sortDesignations,
  unassignedEmployeeCount,
  visibleCareerFunctions,
  visibleDesignations,
  type CareerFunction,
  type Designation,
} from "./careerFunctions";
import { attributeNameProblem, attributePatch, retireBlocked, visibleAttributes } from "./leadershipAttributes";

const cf = (id: number, name: string, isActive = true, activeEmployeeCount = 0): CareerFunction => ({
  id,
  careerFunction: name,
  isActive,
  activeEmployeeCount,
});
const des = (id: number, name: string, over: Partial<Designation> = {}): Designation => ({
  id,
  designation: name,
  jobBand: null,
  careerFunctionId: 1,
  isActive: true,
  activeEmployeeCount: 0,
  ...over,
});

describe("career functions", () => {
  const all = [cf(1, "Engineering"), cf(2, "Archived", false), cf(3, "Design")];

  it("lists active ones first, each by name, and filters by status and name", () => {
    expect(visibleCareerFunctions(all, "", "all").map((c) => c.careerFunction)).toEqual(["Design", "Engineering", "Archived"]);
    expect(visibleCareerFunctions(all, "", "inactive").map((c) => c.id)).toEqual([2]);
    expect(visibleCareerFunctions(all, "eng", "all").map((c) => c.id)).toEqual([1]);
  });

  it("opens the first active one, else the unassigned designations, else any", () => {
    expect(firstSelection(all, [])).toBe(3);
    expect(firstSelection([cf(2, "Archived", false)], [des(9, "Old", { careerFunctionId: null })])).toBeNull();
    expect(firstSelection([cf(2, "Archived", false)], [])).toBe(2);
    expect(firstSelection([], [])).toBeUndefined();
  });

  it("lists unassigned designations only when there are some, and the search allows", () => {
    const orphans = [des(9, "Old", { careerFunctionId: null, activeEmployeeCount: 3 }), des(8, "Older", { careerFunctionId: null, activeEmployeeCount: 2 })];
    expect(showsUnassigned(orphans, "")).toBe(true);
    expect(showsUnassigned(orphans, "eng")).toBe(false);
    expect(showsUnassigned([des(1, "x")], "")).toBe(false);
    expect(unassignedEmployeeCount(orphans)).toBe(5);
  });

  // Retired ones hold their names too: a retired one is brought back, not made again.
  it("won't reuse a name, retired ones included", () => {
    expect(careerFunctionNameProblem(" archived ", all)).toBe("A career function with this name already exists.");
    expect(careerFunctionNameProblem("Archived", all, 2)).toBeUndefined();
    expect(careerFunctionNameProblem("  ", all)).toBe("Name is required");
    expect(careerFunctionNameProblem("x".repeat(151), all)).toBe("Name must be at most 150 characters");
  });

  it("can't be switched off while it has active employees, but can always be switched on", () => {
    expect(careerFunctionDeactivationBlocked(cf(1, "E", true, 2), true)).toBe(
      "This career function has 2 active employees or new joiners and cannot be deactivated.",
    );
    expect(careerFunctionDeactivationBlocked(cf(1, "E", false, 2), false)).toBeNull();
  });

  it("sends only what changed", () => {
    expect(careerFunctionPatch(cf(1, "Engineering"), " Engineering ", true)).toEqual({});
    expect(careerFunctionPatch(cf(1, "Engineering"), "Eng", false)).toEqual({ careerFunction: "Eng", isActive: false });
  });
});

describe("designations", () => {
  it("lists active first, then by job band with none last, then by name", () => {
    const list = [des(1, "B", { jobBand: 5 }), des(2, "A", { jobBand: null }), des(3, "C", { jobBand: 2 }), des(4, "D", { isActive: false, jobBand: 1 })];
    expect(visibleDesignations(list, "", "all").map((d) => d.id)).toEqual([3, 1, 2, 4]);
  });

  it("sorts by a column either way, with no job band last both ways and ties in the starting order", () => {
    const start = visibleDesignations(
      [
        des(1, "beta", { jobBand: 5, activeEmployeeCount: 3 }),
        des(2, "Alpha", { jobBand: null, activeEmployeeCount: 9 }),
        des(3, "gamma", { jobBand: 2, activeEmployeeCount: 3 }),
        des(4, "Delta", { isActive: false, jobBand: 1, activeEmployeeCount: 0 }),
      ],
      "",
      "all",
    );
    const ids = (sort: Parameters<typeof sortDesignations>[1]) => sortDesignations(start, sort).map((d) => d.id);

    expect(ids(null)).toEqual([3, 1, 2, 4]);
    expect(ids({ key: "designation", direction: "asc" })).toEqual([2, 1, 4, 3]);
    expect(ids({ key: "designation", direction: "desc" })).toEqual([3, 4, 1, 2]);
    expect(ids({ key: "jobBand", direction: "asc" })).toEqual([4, 3, 1, 2]);
    expect(ids({ key: "jobBand", direction: "desc" })).toEqual([1, 3, 4, 2]);
    // 3 and 1 tie on employees, so they keep the starting order both ways.
    expect(ids({ key: "employees", direction: "asc" })).toEqual([4, 3, 1, 2]);
    expect(ids({ key: "employees", direction: "desc" })).toEqual([2, 3, 1, 4]);
    expect(ids({ key: "status", direction: "asc" })).toEqual([3, 1, 2, 4]);
    expect(ids({ key: "status", direction: "desc" })).toEqual([4, 3, 1, 2]);
  });

  it("sums up the job bands a list spans", () => {
    expect(jobBandRange([des(1, "a", { jobBand: 3 }), des(2, "b", { jobBand: 7 })])).toBe("3–7");
    expect(jobBandRange([des(1, "a", { jobBand: 3 })])).toBe("3");
    expect(jobBandRange([des(1, "a")])).toBe("—");
  });

  it("won't repeat an active name in the same career function", () => {
    const all = [des(1, "Engineer"), des(2, "Retired one", { isActive: false })];
    expect(designationNameProblem("engineer", 1, true, all)).toBe(
      "An active designation with this name already exists in this career function.",
    );
    expect(designationNameProblem("Engineer", 2, true, all)).toBeUndefined();
    expect(designationNameProblem("Retired one", 1, true, all)).toBeUndefined();
    // Switching one off is how a clash is put right.
    expect(designationNameProblem("Engineer", 1, false, all, 5)).toBeUndefined();
  });

  it("takes a job band of a whole number from 0, or none", () => {
    expect(jobBandProblem("")).toBeUndefined();
    expect(jobBandProblem("0")).toBeUndefined();
    expect(jobBandProblem("2.5")).toBe("Job band must be a whole number");
    expect(jobBandProblem("-1")).toBe("Job band cannot be negative");
  });

  it("can be put under an active career function, or kept under its own retired one", () => {
    const cfs = [cf(1, "Eng"), cf(2, "Old", false), cf(3, "Older", false)];
    expect(selectableCareerFunctions(cfs, 2).map((c) => c.id)).toEqual([1, 2]);
    expect(selectableCareerFunctions(cfs, undefined).map((c) => c.id)).toEqual([1]);
  });

  it("sends only what changed, a removed job band as the clear", () => {
    const d = des(1, "Engineer", { jobBand: 4 });
    expect(designationPatch(d, { designation: "Engineer", jobBand: "4", careerFunctionId: 1, isActive: true })).toEqual({});
    expect(designationPatch(d, { designation: "Engineer", jobBand: "", careerFunctionId: 2, isActive: true })).toEqual({
      jobBand: JOB_BAND_CLEAR,
      careerFunctionId: 2,
    });
  });
});

describe("leadership attributes", () => {
  const all = [
    { id: 1, name: "Leadership Group", isActive: true, holderCount: 4 },
    { id: 2, name: "Alumni", isActive: false, holderCount: 0 },
  ];

  it("lists active ones first and filters by status", () => {
    expect(visibleAttributes(all, "", "all").map((a) => a.id)).toEqual([1, 2]);
    expect(visibleAttributes(all, "", "retired").map((a) => a.id)).toEqual([2]);
  });

  it("holds a name to the backend's rule, and to being unique with retired ones", () => {
    expect(attributeNameProblem("=SUM(A1)", all)).toBe("Must start with a letter and use only letters, numbers, spaces, &, -, ' and .");
    expect(attributeNameProblem("Sales, EMEA", all)).toMatch(/Must start with a letter/);
    expect(attributeNameProblem("alumni", all)).toBe("A leadership attribute with this name already exists.");
    expect(attributeNameProblem("R&D Lead", all)).toBeUndefined();
  });

  it("can't be retired while someone holds it", () => {
    expect(retireBlocked(all[0], true)).toBe("Held by 4 current employees. Remove it from them before retiring it.");
    expect(retireBlocked(all[1], false)).toBeNull();
  });

  it("sends only what changed", () => {
    expect(attributePatch(all[0], "Leadership Group ", true)).toEqual({});
    expect(attributePatch(all[1], "Alumni", true)).toEqual({ isActive: true });
  });
});
