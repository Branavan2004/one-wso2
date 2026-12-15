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
import type { RewardsClaimApprover } from "@features/rewards/api/rewardsTypes";
import { catalog } from "@features/rewards/testing/fixtures";
import {
  approvalFiltersCodec,
  employeeLabel,
  resolveApprovalFilters,
  routedToLabel,
  waitingLabel,
} from "./approvalsView";

describe("approvalFiltersCodec", () => {
  it("reads the category and activity slugs", () => {
    expect(approvalFiltersCodec.parse("category=learning&activity=external-certification")).toEqual({
      categoryId: "learning",
      activityId: "external-certification",
    });
  });

  it("reads one filter without the other", () => {
    expect(approvalFiltersCodec.parse("category=learning")).toEqual({ categoryId: "learning" });
    expect(approvalFiltersCodec.parse("activity=external-certification")).toEqual({
      activityId: "external-certification",
    });
  });

  it("reads an empty address as no filter", () => {
    expect(approvalFiltersCodec.parse("")).toEqual({});
  });

  it("drops anything that is not a slug", () => {
    expect(approvalFiltersCodec.parse("category=Bad_Slug&activity=x_y")).toEqual({});
    expect(approvalFiltersCodec.parse(`category=${"a".repeat(65)}&activity=%3Cb%3E`)).toEqual({});
    expect(approvalFiltersCodec.parse("category=&activity=")).toEqual({});
  });

  it("keeps the good slug when the other is bad", () => {
    expect(approvalFiltersCodec.parse("category=Bad_Slug&activity=external-certification")).toEqual({
      activityId: "external-certification",
    });
  });

  it("writes only what is chosen, so the default view is a bare address", () => {
    expect(approvalFiltersCodec.serialize({})).toBe("");
    expect(approvalFiltersCodec.serialize({ categoryId: "learning" })).toBe("category=learning");
    expect(approvalFiltersCodec.serialize({ activityId: "external-certification" })).toBe(
      "activity=external-certification",
    );
    expect(approvalFiltersCodec.serialize({ categoryId: "learning", activityId: "external-certification" })).toBe(
      "category=learning&activity=external-certification",
    );
  });

  it("round-trips a view", () => {
    const view = { categoryId: "learning", activityId: "external-certification" };
    expect(approvalFiltersCodec.parse(approvalFiltersCodec.serialize(view))).toEqual(view);
    expect(approvalFiltersCodec.parse(approvalFiltersCodec.serialize({}))).toEqual({});
  });
});

describe("resolveApprovalFilters", () => {
  const shelf = catalog();

  it("keeps a category and an activity the catalog offers", () => {
    expect(resolveApprovalFilters(shelf, { categoryId: "learning", activityId: "external-certification" })).toEqual({
      categoryId: "learning",
      activityId: "external-certification",
    });
  });

  it("keeps an activity that sits in any sub-category of the category", () => {
    expect(resolveApprovalFilters(shelf, { categoryId: "learning", activityId: "hackathon-win" })).toEqual({
      categoryId: "learning",
      activityId: "hackathon-win",
    });
  });

  it("keeps a category alone, and an activity alone", () => {
    expect(resolveApprovalFilters(shelf, { categoryId: "learning" })).toEqual({ categoryId: "learning" });
    expect(resolveApprovalFilters(shelf, { activityId: "external-certification" })).toEqual({
      activityId: "external-certification",
    });
  });

  it("reads an activity no claimable category holds as All", () => {
    expect(resolveApprovalFilters(shelf, { activityId: "retired-thing" })).toEqual({});
  });

  it("drops an activity that is not in the chosen category, and keeps the category", () => {
    expect(resolveApprovalFilters(shelf, { categoryId: "learning", activityId: "work-anniversary" })).toEqual({
      categoryId: "learning",
    });
  });

  it("reads a category the catalog lacks as All, and its activity with it", () => {
    expect(resolveApprovalFilters(shelf, { categoryId: "retired-category" })).toEqual({});
    expect(
      resolveApprovalFilters(shelf, { categoryId: "retired-category", activityId: "external-certification" }),
    ).toEqual({});
  });

  it("reads a category with only automatic activities as All", () => {
    expect(resolveApprovalFilters(shelf, { categoryId: "tenure" })).toEqual({});
  });

  it("filters by nothing without a catalog", () => {
    expect(resolveApprovalFilters(undefined, { categoryId: "learning", activityId: "external-certification" })).toEqual(
      {},
    );
  });

  it("leaves no filter as none", () => {
    expect(resolveApprovalFilters(shelf, {})).toEqual({});
  });
});

describe("waitingLabel", () => {
  const sent = "2026-12-03T09:30:00Z";
  const at = (ms: number) => new Date(Date.parse(sent) + ms);
  const HOUR = 3_600_000;
  const DAY = 24 * HOUR;

  it("says under a day for less than a whole 24-hour period", () => {
    expect(waitingLabel(sent, at(0))).toBe("Under a day");
    expect(waitingLabel(sent, at(2 * HOUR))).toBe("Under a day");
    expect(waitingLabel(sent, at(DAY - 1))).toBe("Under a day");
  });

  it("says 1 day from the first whole period, until the second", () => {
    expect(waitingLabel(sent, at(DAY))).toBe("1 day");
    expect(waitingLabel(sent, at(DAY + 2 * HOUR))).toBe("1 day");
    expect(waitingLabel(sent, at(2 * DAY - 1))).toBe("1 day");
  });

  it("counts whole days, never rounding up", () => {
    expect(waitingLabel(sent, at(5 * DAY + 3 * HOUR))).toBe("5 days");
    expect(waitingLabel(sent, at(2 * DAY))).toBe("2 days");
  });

  it("does not run backwards when the clock is behind the server", () => {
    expect(waitingLabel(sent, at(-3 * HOUR))).toBe("Under a day");
  });
});

describe("routedToLabel", () => {
  const approver = (overrides: Partial<RewardsClaimApprover>): RewardsClaimApprover => ({
    kind: "LEAD",
    name: null,
    house: null,
    ...overrides,
  });

  it("names the lead", () => {
    expect(routedToLabel(approver({ kind: "LEAD", name: "Nimal Perera" }))).toBe("Nimal Perera (lead)");
    expect(routedToLabel(approver({ kind: "LEAD" }))).toBe("The employee's lead");
  });

  it("names the organizer", () => {
    expect(routedToLabel(approver({ kind: "ORGANIZER", name: "Amaya Silva" }))).toBe("Amaya Silva (organizer)");
    expect(routedToLabel(approver({ kind: "ORGANIZER" }))).toBe("The organizer");
  });

  it("names the House organizers, or says House when HR gave no name", () => {
    expect(routedToLabel(approver({ kind: "HOUSE_OR_PEOPLE_OPS", house: "Phoenix" }))).toBe(
      "Phoenix organizers or People Operations",
    );
    expect(routedToLabel(approver({ kind: "HOUSE_OR_PEOPLE_OPS" }))).toBe("House organizers or People Operations");
  });

  it("names People Operations", () => {
    expect(routedToLabel(approver({ kind: "PEOPLE_OPS" }))).toBe("People Operations");
  });
});

describe("employeeLabel", () => {
  it("is the name", () => {
    expect(employeeLabel({ name: "Sam Shopper", email: "sam.shopper@example.com" })).toBe("Sam Shopper");
  });

  it("is the email when the token gave no name", () => {
    expect(employeeLabel({ name: null, email: "sam.shopper@example.com" })).toBe("sam.shopper@example.com");
    expect(employeeLabel({ name: "  ", email: "sam.shopper@example.com" })).toBe("sam.shopper@example.com");
  });
});
