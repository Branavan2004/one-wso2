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
import type { QuarterlyReviewQuarter, QuarterlyReviewRegister } from "../../api/riskApi";
import { reviewButtonLabel, reviewDisabledReason, reviewTargets } from "./reviewCompletion";

const q = (over: Partial<QuarterlyReviewQuarter>): QuarterlyReviewQuarter => ({
  year: 2026,
  quarter: "Q4",
  state: "AVAILABLE",
  reassessed_count: 3,
  complete_by: "2027-01-14",
  ...over,
});

const register = (...quarters: QuarterlyReviewQuarter[]): QuarterlyReviewRegister => ({
  register_id: 3,
  register_name: "Asgardeo",
  quarters,
});

describe("reviewTargets", () => {
  it("draws nothing when the caller assigns no register", () => {
    expect(reviewTargets([])).toEqual([]);
  });

  it("always offers the current quarter, whatever its state", () => {
    for (const state of ["AVAILABLE", "BLOCKED", "COMPLETED"] as const) {
      const got = reviewTargets([register(q({ quarter: "Q3", state: "MISSED" }), q({ state }))]);
      expect(got.map((t) => t.quarter.quarter)).toEqual(["Q4"]);
    }
  });

  it("offers the previous quarter only while it is still actionable", () => {
    const current = q({ year: 2027, quarter: "Q1", state: "BLOCKED", reassessed_count: 0 });
    const prev = (state: QuarterlyReviewQuarter["state"]) => register(q({ state }), current);

    expect(reviewTargets([prev("AVAILABLE")]).map((t) => t.quarter.quarter)).toEqual(["Q4", "Q1"]);
    expect(reviewTargets([prev("BLOCKED")]).map((t) => t.quarter.quarter)).toEqual(["Q4", "Q1"]);
    // Completed or missed: history, not something to act on.
    expect(reviewTargets([prev("COMPLETED")]).map((t) => t.quarter.quarter)).toEqual(["Q1"]);
    expect(reviewTargets([prev("MISSED")]).map((t) => t.quarter.quarter)).toEqual(["Q1"]);
  });

  it("makes one set of buttons per register", () => {
    const a = register(q({ quarter: "Q3", state: "MISSED" }), q({}));
    const b = { ...register(q({ quarter: "Q3", state: "MISSED" }), q({})), register_id: 5, register_name: "Choreo" };
    expect(reviewTargets([a, b]).map((t) => t.registerName)).toEqual(["Asgardeo", "Choreo"]);
  });
});

describe("labels", () => {
  it("names the quarter and the register", () => {
    const [t] = reviewTargets([register(q({}))]);
    expect(reviewButtonLabel(t)).toBe("Completed the Risk Review for Q4 (Asgardeo)");
  });

  it("explains each disabled state, and is empty for a live button", () => {
    const reason = (over: Partial<QuarterlyReviewQuarter>) => reviewDisabledReason(reviewTargets([register(q(over))])[0]);
    expect(reason({ state: "AVAILABLE" })).toBe("");
    expect(reason({ state: "BLOCKED" })).toContain("No risks were reassessed in Q4 2026");
    expect(reason({ state: "MISSED" })).toContain("Q4 2026 review window has closed");
    expect(reason({ state: "COMPLETED", completed_by: "Dilini", completed_at: "2027-01-05T09:15:00Z" })).toBe(
      "Completed by Dilini on 5 Jan 2027",
    );
    expect(reason({ state: "COMPLETED" })).toBe("Completed");
  });
});
