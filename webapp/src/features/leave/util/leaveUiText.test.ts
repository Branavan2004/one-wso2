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
  DAY_PORTION_LABEL,
  GENERIC_LABEL,
  LEAVE_TOOLTIP,
  SUBMIT_CONFIRMATION,
  SnackMessage,
  leaveTypeLabel,
} from "./leaveUiText";

// Each location names some leave types its own way, so one name for all would be wrong for most locations.
describe("leaveTypeLabel", () => {
  it("names casual leave the way each location names it", () => {
    expect(leaveTypeLabel("Sri Lanka", "casual")).toBe("Casual/Annual");
    expect(leaveTypeLabel("India", "casual")).toBe("Casual");
    expect(leaveTypeLabel("Spain", "casual")).toBe("Casual Leave");
  });

  it("names annual leave the way each location names it", () => {
    expect(leaveTypeLabel("India", "annual")).toBe("Annual / Earned");
    expect(leaveTypeLabel("Spain", "annual")).toBe("Annual Leave");
  });

  it("gives France its own two types", () => {
    expect(leaveTypeLabel("France", "conges_payes")).toBe("Congés Payés");
    expect(leaveTypeLabel("France", "rtt")).toBe("RTT");
  });

  it("calls sick leave 'Sick Leave', not 'Sick'", () => {
    for (const location of ["India", "France", "Spain"]) {
      expect(leaveTypeLabel(location, "sick")).toBe("Sick Leave");
    }
  });

  it("names the location-independent types the same everywhere", () => {
    for (const location of ["Sri Lanka", "India", "France", "Spain"]) {
      expect(leaveTypeLabel(location, "maternity")).toBe("Maternity");
      expect(leaveTypeLabel(location, "paternity")).toBe("Paternity");
      expect(leaveTypeLabel(location, "lieu")).toBe("Lieu");
      expect(leaveTypeLabel(location, "sabbatical")).toBe("Sabbatical");
    }
  });

  it("names the UK types, keeping casual as Casual/Annual", () => {
    expect(leaveTypeLabel("UK", "casual")).toBe("Casual/Annual");
    expect(leaveTypeLabel("UK", "adoption")).toBe("Adoption");
    expect(leaveTypeLabel("UK", "shared_parental")).toBe("Shared Parental");
    expect(leaveTypeLabel("UK", "parental_bereavement")).toBe("Parental Bereavement");
    expect(leaveTypeLabel("UK", "maternity")).toBe("Maternity");
    expect(leaveTypeLabel("UK", "paternity")).toBe("Paternity");
    expect(leaveTypeLabel("UK", "lieu")).toBe("Lieu");
  });

  it("labels the UK types for a UK sub-location too", () => {
    expect(leaveTypeLabel("UK - TL", "adoption")).toBe("Adoption");
  });

  it("falls back to Sri Lanka for an unknown or missing location", () => {
    expect(leaveTypeLabel("Atlantis", "casual")).toBe("Casual/Annual");
    expect(leaveTypeLabel(null, "casual")).toBe("Casual/Annual");
    expect(leaveTypeLabel(undefined, "casual")).toBe("Casual/Annual");
  });

  it("still names a type offered outside its own location", () => {
    // Sri Lanka's map has no `rtt`, but a row can still carry one.
    expect(leaveTypeLabel("Sri Lanka", "rtt")).toBe("RTT");
    expect(leaveTypeLabel("Sri Lanka", "sick")).toBe("Sick Leave");
  });
});

describe("GENERIC_LABEL", () => {
  it("covers every leave type", () => {
    for (const [type, label] of Object.entries(GENERIC_LABEL)) {
      expect(label, type).toBeTruthy();
    }
  });

  it("labels the UK-only types for report rows and history cards", () => {
    expect(GENERIC_LABEL.adoption).toBe("Adoption");
    expect(GENERIC_LABEL.shared_parental).toBe("Shared Parental");
    expect(GENERIC_LABEL.parental_bereavement).toBe("Parental Bereavement");
  });

  it("labels annual leave Casual/Annual, the same as casual leave", () => {
    // The entitlement warning is built from this label.
    expect(GENERIC_LABEL.annual).toBe("Casual/Annual");
    expect(GENERIC_LABEL.casual).toBe("Casual/Annual");
  });
});

describe("the rest of the leave text", () => {
  it("names the day portions", () => {
    expect(DAY_PORTION_LABEL.full).toBe("Full Day");
    expect(DAY_PORTION_LABEL.first).toBe("First Half");
    expect(DAY_PORTION_LABEL.second).toBe("Second Half");
  });

  it("carries a tooltip for exactly the three types that have one", () => {
    expect(Object.keys(LEAVE_TOOLTIP).sort()).toEqual(["conges_payes", "rtt", "sick"]);
    expect(LEAVE_TOOLTIP.rtt).toBe("Réduction du Temps de Travail");
  });

  it("keeps the result messages word for word", () => {
    expect(SnackMessage.success.submitLeaveMessage).toBe("Leave request submitted successfully");
    expect(SnackMessage.success.cancelLeaveMessage).toBe("Leave cancelled successfully");
    expect(SnackMessage.error.submitLeaveMessage).toBe("Failed to submit leave request");
    // Unlike the Apply form's own SUBMIT_SUCCESS, the shared message has no exclamation mark.
    expect(SnackMessage.success.submitLeaveMessage).not.toMatch(/!$/);
  });
});

describe("SUBMIT_CONFIRMATION.body", () => {
  const body = (leaveLabel: string) =>
    SUBMIT_CONFIRMATION.body({ leaveLabel, workingDays: 2, dateRange: "1 Dec - 2 Dec", portionLabel: "Full day" });

  it("uses an before a label that starts with a vowel", () => {
    expect(body("Adoption")).toBe("This will submit an Adoption request for 2 working days (1 Dec - 2 Dec, Full day).");
    expect(body("Annual Leave")).toMatch(/^This will submit an Annual Leave request/);
  });

  it("goes by the sound of an abbreviation's first letter", () => {
    expect(body("RTT")).toMatch(/^This will submit an RTT request/);
    expect(body("Congés Payés")).toMatch(/^This will submit a Congés Payés request/);
  });

  it("uses a before any other label", () => {
    expect(body("Casual/Annual")).toMatch(/^This will submit a Casual\/Annual request/);
    expect(body("Parental Bereavement")).toMatch(/^This will submit a Parental Bereavement request/);
  });
});
