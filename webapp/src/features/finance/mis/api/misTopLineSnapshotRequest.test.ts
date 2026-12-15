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
import { topLineSnapshotRequest } from "./misTopLineSnapshotRequest";

// One book of accounts as at one day. The body is the query key, so two tabs
// asking for the same book share one request — which only holds if "no filter"
// is written one way however it was spelled.

const DAY = { year: 2025, month: 12, day: 31 };

describe("topLineSnapshotRequest", () => {
  it("asks for the whole book on one day, with nothing else", () => {
    expect(topLineSnapshotRequest(DAY)).toEqual({ arrType: "Total ARR", endDate: "2025-12-31" });
  });

  it.each([undefined, "", "all", "All", "ALL", "Global", "global"])("leaves out a cut written as %j", (none) => {
    expect(topLineSnapshotRequest(DAY, { partnerType: none, region: none, subRegion: none })).toEqual({
      arrType: "Total ARR",
      endDate: "2025-12-31",
    });
  });

  it("names the partner type, region and sub-region it is cut by", () => {
    expect(
      topLineSnapshotRequest(DAY, { partnerType: "Channel", region: "EU", subRegion: "UK" }),
    ).toEqual({
      arrType: "Total ARR",
      endDate: "2025-12-31",
      partnerType: "Channel",
      salesRegions: ["EU"],
      subRegions: ["UK"],
    });
  });

  it("writes a single digit month and day with its zero", () => {
    expect(topLineSnapshotRequest({ year: 2026, month: 3, day: 1 }).endDate).toBe("2026-03-01");
  });
});
