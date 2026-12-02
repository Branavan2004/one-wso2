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
  GENERAL_LEAVE_TYPES,
  defaultLeaveTypeForLocation,
  leaveTypesForLocation,
  quotaTrackedTypesForLocation,
} from "./leaveTypes";

describe("quotaTrackedTypesForLocation", () => {
  // Compassionate and Other Authorized are offered in France but have no
  // balance, so they must not become cards (or skeletons) in the balance panel.
  it("lists only the three balance-tracked types for France", () => {
    expect(quotaTrackedTypesForLocation("France")).toEqual(["conges_payes", "rtt", "sick"]);
  });

  it("leaves Spain unchanged", () => {
    expect(quotaTrackedTypesForLocation("Spain")).toEqual(["annual", "casual", "sick"]);
  });
});

const UK_ONLY = ["adoption", "shared_parental", "parental_bereavement"] as const;

describe("leaveTypesForLocation", () => {
  // Casual plus the three UK-only types, then the common Maternity/Paternity/Lieu.
  it("offers UK employees all seven of their types", () => {
    expect(leaveTypesForLocation("UK")).toEqual([
      "casual",
      "adoption",
      "shared_parental",
      "parental_bereavement",
      "maternity",
      "paternity",
      "lieu",
    ]);
  });

  it("treats UK sub-locations and padded values as the UK", () => {
    for (const location of ["UK - TL", " UK ", "UK "]) {
      expect(leaveTypesForLocation(location), location).toEqual(leaveTypesForLocation("UK"));
    }
    expect(leaveTypesForLocation("UKraine")).toEqual(leaveTypesForLocation("Sri Lanka"));
  });

  it("leaves Sri Lanka unchanged", () => {
    expect(leaveTypesForLocation("Sri Lanka")).toEqual(["casual", "maternity", "paternity", "lieu"]);
  });

  it("offers the UK-only types nowhere else", () => {
    for (const location of ["Sri Lanka", "India", "France", "Spain", "Atlantis", null, undefined]) {
      for (const type of UK_ONLY) {
        expect(leaveTypesForLocation(location), `${location}: ${type}`).not.toContain(type);
      }
    }
  });

  it("does not show a balance panel for the UK", () => {
    expect(quotaTrackedTypesForLocation("UK")).toEqual([]);
  });
});

describe("GENERAL_LEAVE_TYPES", () => {
  // Leave History only lists these, so a UK leave would vanish from it otherwise.
  it("includes the UK-only types", () => {
    for (const type of UK_ONLY) {
      expect(GENERAL_LEAVE_TYPES).toContain(type);
    }
  });
});

// The Apply form starts from the default type, so it must be one the location offers.
describe("padded location values", () => {
  it("gets the same default type as the clean value", () => {
    expect(defaultLeaveTypeForLocation(" France ")).toBe("conges_payes");
    expect(defaultLeaveTypeForLocation("Spain ")).toBe("annual");
    expect(leaveTypesForLocation(" France ")).toContain(defaultLeaveTypeForLocation(" France "));
  });

  it("gets the same balance panel as the clean value", () => {
    expect(quotaTrackedTypesForLocation(" France ")).toEqual(quotaTrackedTypesForLocation("France"));
  });
});
