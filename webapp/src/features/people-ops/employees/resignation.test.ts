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
  RESIGNATION_REASONS,
  draftFromRecord,
  normalizeReason,
  resignationChangeRows,
  resignationChanges,
  resignationProblems,
} from "./resignation";

describe("resignation reasons", () => {
  it("offers the People App's fifteen", () => {
    expect(RESIGNATION_REASONS).toHaveLength(15);
    expect(RESIGNATION_REASONS).toContain("Higher Studies - Overseas");
  });

  // So "higher studies - overseas" and the listed reason count as one in reports.
  it("takes a typed reason as the listed one it matches, ignoring case and spaces", () => {
    expect(normalizeReason("  higher studies - overseas ")).toBe("Higher Studies - Overseas");
  });

  it("keeps a reason of someone's own, trimmed", () => {
    expect(normalizeReason("  Family move ")).toBe("Family move");
  });

  it("treats a blank reason as none", () => {
    expect(normalizeReason("   ")).toBeNull();
    expect(normalizeReason(null)).toBeNull();
  });
});

describe("resignationProblems", () => {
  const complete = { finalDayInOffice: "2026-12-01", finalDayOfEmployment: "2026-12-31", reason: "Retirement" };

  it("finds nothing wrong with a complete, ordered set", () => {
    expect(resignationProblems(complete)).toEqual({});
  });

  it("says each missing detail is required, as the People App does", () => {
    expect(resignationProblems({ finalDayInOffice: "", finalDayOfEmployment: "", reason: " " })).toEqual({
      finalDayInOffice: "Last day in office is required",
      finalDayOfEmployment: "Final day of employment is required",
      reason: "Resignation reason is required",
    });
  });

  it("refuses a final day before the last day in office", () => {
    expect(resignationProblems({ ...complete, finalDayOfEmployment: "2026-11-30" }).finalDayOfEmployment).toBe(
      "Final day of employment cannot be before the last day in office",
    );
  });

  // The backend's limit; past it the request is refused.
  it("refuses a reason over 300 characters", () => {
    expect(resignationProblems({ ...complete, reason: "a".repeat(301) }).reason).toBe(
      "Resignation reason must be at most 300 characters",
    );
  });
});

// Changing a recorded departure: the record as it stands is the starting
// point, and only what differs goes to the backend.
describe("editing a recorded resignation", () => {
  const stored = {
    finalDayInOffice: "2026-12-20",
    finalDayOfEmployment: "2026-12-31",
    resignationReason: "Higher Studies - Overseas",
  };

  it("starts from the record, reading dates as plain days", () => {
    expect(draftFromRecord({ ...stored, finalDayInOffice: "2026-12-20T00:00:00" })).toEqual({
      finalDayInOffice: "2026-12-20",
      finalDayOfEmployment: "2026-12-31",
      reason: "Higher Studies - Overseas",
    });
    expect(draftFromRecord({ finalDayInOffice: null, finalDayOfEmployment: null, resignationReason: null })).toEqual({
      finalDayInOffice: "",
      finalDayOfEmployment: "",
      reason: "",
    });
  });

  it("finds only what changed", () => {
    const before = draftFromRecord(stored);
    expect(resignationChanges(before, { ...before, finalDayOfEmployment: "2027-01-15" })).toEqual({
      finalDayOfEmployment: "2027-01-15",
    });
  });

  // A reason retyped in another case or with spaces is the same reason.
  it("does not count a reason that only differs in case or spacing", () => {
    const before = draftFromRecord(stored);
    expect(resignationChanges(before, { ...before, reason: " higher studies - overseas " })).toEqual({});
  });

  it("sends a custom reason trimmed", () => {
    const before = draftFromRecord(stored);
    expect(resignationChanges(before, { ...before, reason: "  Family move " })).toEqual({
      resignationReason: "Family move",
    });
  });

  it("describes each change as it reads on the record", () => {
    const before = draftFromRecord({ ...stored, resignationReason: null });
    const after = { ...before, finalDayInOffice: "2026-12-24", reason: "Retirement" };
    expect(resignationChangeRows(before, after)).toEqual([
      { label: "Last day in office", from: "20 Dec 2026", to: "24 Dec 2026" },
      { label: "Resignation reason", from: "—", to: "Retirement" },
    ]);
  });
});
