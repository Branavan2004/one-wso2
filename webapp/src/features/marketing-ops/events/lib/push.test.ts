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
import { pushSteps, pushSummary } from "./push";

describe("pushSummary", () => {
  it("says what was created, found, added and updated", () => {
    expect(
      pushSummary({ leads_created: 1, leads_found: 30, members_added: 29, members_updated: 2 }),
    ).toBe("1 new lead, 30 already in Salesforce. 29 added to the campaign, 2 already there updated.");
  });

  it("counts contacts as already in Salesforce, and says when a higher status was kept", () => {
    expect(
      pushSummary({ leads_created: 2, leads_found: 3, contacts_found: 1, members_added: 5, members_updated: 1, status_kept: 1 }),
    ).toBe(
      "2 new leads, 4 already in Salesforce (1 as a contact). 5 added to the campaign, 1 already there " +
        "updated. 1 person kept a higher status they already had in the campaign.",
    );
  });

  it("says how many existing leads got this list as their last touch", () => {
    expect(pushSummary({ leads_created: 1, leads_found: 2, members_added: 3, last_touch_updated: 2 })).toBe(
      "1 new lead, 2 already in Salesforce. 3 added to the campaign. 2 existing leads got this list " +
        "as their Most Recent Lead Source.",
    );
    expect(pushSummary({ leads_found: 1, members_updated: 1, last_touch_updated: 1 })).toContain(
      "1 existing lead got this list as its Most Recent Lead Source.",
    );
  });

  it("says when rows were merged as the same person", () => {
    expect(pushSummary({ leads_created: 2, merged: 1, members_added: 2 })).toBe(
      "2 new leads, 0 already in Salesforce. 2 added to the campaign. 1 row for someone listed " +
        "under two lead types went in as the one higher in the lead-type order, with every list's " +
        "notes and hot-lead flag.",
    );
  });
});

describe("pushSteps", () => {
  it("has every step still to come before the push reports", () => {
    const { steps, percent } = pushSteps(undefined);
    expect(steps.map((s) => s.state)).toEqual(["todo", "todo", "todo", "todo"]);
    expect(percent).toBeNull();
  });

  it("marks the steps done and counts the batch under way", () => {
    const { steps, percent } = pushSteps({ stage: "creating", done: 25, total: 50, leads: 80 });
    expect(steps.map((s) => s.state)).toEqual(["done", "done", "current", "todo"]);
    expect(steps[2].detail).toBe("25 of 50");
    expect(percent).toBe(35);
  });

  it("reaches 100 when the last membership is written", () => {
    const { steps, percent } = pushSteps({ stage: "adding", done: 80, total: 80, leads: 80 });
    expect(steps[3]).toEqual({ label: "Adding them to the campaign", state: "current", detail: "80 of 80" });
    expect(percent).toBe(100);
  });

  it("gives no count for a step that isn't batched, or has nothing to do", () => {
    expect(pushSteps({ stage: "finding", done: 0, total: 80, leads: 80 }).steps[1].detail).toBeUndefined();
    expect(pushSteps({ stage: "creating", done: 0, total: 0, leads: 80 }).steps[2].detail).toBeUndefined();
  });
});
