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
  HANDOVER_NOTE_MAX,
  MAX_HANDOVERS,
  chosenHandoverEmails,
  emergencyContactProblem,
  handoverProblem,
  joinNames,
  toEmergencyContactPayload,
  toHandoverPayload,
} from "./handover";

const ME = "jane@wso2.com";

describe("handoverProblem", () => {
  it("requires at least one person", () => {
    expect(handoverProblem([], ME)).toBe("Add at least one person to take over your work.");
  });

  it("accepts rows with a person and a note", () => {
    expect(
      handoverProblem(
        [
          { email: "john@wso2.com", note: "Payroll approvals for December" },
          { email: "amy@wso2.com", note: "Vendor calls" },
        ],
        ME,
      ),
    ).toBe("");
  });

  it("needs a person and a note on every row", () => {
    expect(handoverProblem([{ email: null, note: "Payroll" }], ME)).not.toBe("");
    expect(handoverProblem([{ email: "john@wso2.com", note: "   " }], ME)).not.toBe("");
  });

  it("refuses the applicant, ignoring case and spaces", () => {
    expect(handoverProblem([{ email: " Jane@WSO2.com ", note: "Everything" }], ME)).toBe(
      "You can't hand over your work to yourself.",
    );
  });

  it("refuses the same person twice", () => {
    expect(
      handoverProblem(
        [
          { email: "john@wso2.com", note: "Payroll" },
          { email: "JOHN@wso2.com", note: "Vendor calls" },
        ],
        ME,
      ),
    ).toBe("Each person can be added only once.");
  });

  it("limits the note length and the number of people", () => {
    const longest = "a".repeat(HANDOVER_NOTE_MAX);
    expect(handoverProblem([{ email: "john@wso2.com", note: longest }], ME)).toBe("");
    expect(handoverProblem([{ email: "john@wso2.com", note: `${longest}a` }], ME)).not.toBe("");

    const rows = Array.from({ length: MAX_HANDOVERS + 1 }, (_, i) => ({
      email: `person${i}@wso2.com`,
      note: "Work",
    }));
    expect(handoverProblem(rows.slice(0, MAX_HANDOVERS), ME)).toBe("");
    expect(handoverProblem(rows, ME)).not.toBe("");
  });
});

describe("emergencyContactProblem", () => {
  it("is optional", () => {
    expect(emergencyContactProblem("")).toBe("");
    expect(emergencyContactProblem("   ")).toBe("");
  });

  it("accepts common phone formats", () => {
    expect(emergencyContactProblem("+94 77 123 4567")).toBe("");
    expect(emergencyContactProblem("(020) 7946-0958")).toBe("");
    expect(emergencyContactProblem("0771234567")).toBe("");
  });

  it("refuses text that is not a phone number", () => {
    expect(emergencyContactProblem("call my mum")).not.toBe("");
    expect(emergencyContactProblem("077 123 4567 ext 2")).not.toBe("");
    expect(emergencyContactProblem("94+771234567")).not.toBe("");
    expect(emergencyContactProblem("12345")).not.toBe("");
    expect(emergencyContactProblem("1234567890123456")).not.toBe("");
  });
});

describe("payload helpers", () => {
  it("trims the rows and the number", () => {
    expect(toHandoverPayload([{ email: " john@wso2.com ", note: " Payroll " }])).toEqual([
      { email: "john@wso2.com", note: "Payroll" },
    ]);
    expect(toEmergencyContactPayload("  +94 77 123 4567 ")).toBe("+94 77 123 4567");
    expect(toEmergencyContactPayload("  ")).toBeNull();
  });

  it("lists only the chosen people", () => {
    expect(chosenHandoverEmails([{ email: "john@wso2.com", note: "" }, { email: null, note: "x" }])).toEqual([
      "john@wso2.com",
    ]);
  });
});

describe("joinNames", () => {
  it("joins one, two and three names the way a sentence would", () => {
    expect(joinNames(["Amy"])).toBe("Amy");
    expect(joinNames(["Amy", "John"])).toBe("Amy and John");
    expect(joinNames(["Amy", "John", "Kim"])).toBe("Amy, John and Kim");
  });
});
