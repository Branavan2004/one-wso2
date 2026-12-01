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

import { describe, expect, it, vi } from "vitest";
import type { Capability } from "@constants/appMenu";

// The Engagement App's rows exist only while its backend URL is set; set it before the app code loads, as config.js does.
vi.hoisted(() => {
  window.config = {
    ...(window.config ?? {}),
    ONE_WSO2_ENGAGEMENT_APP_BACKEND_URL: "https://engagement.example.test",
  } as Window["config"];
});

import { ENGAGEMENT_ITEM_IDS } from "@constants/engagementApps";
import { searchApps, type ScreenGate } from "./appSearch";

// Production people have no One WSO2 "admin" capability; the Engagement App's backend decides what they see.
const employee = new Set<Capability>(["employee"]);
const allowAll: ScreenGate = (id) => (ENGAGEMENT_ITEM_IDS.has(id) ? true : undefined);
const denyAll: ScreenGate = (id) => (ENGAGEMENT_ITEM_IDS.has(id) ? false : undefined);
const titles = (query: string, gate?: ScreenGate) => searchApps(query, employee, gate)?.screens.map((s) => s.title) ?? [];

describe("app search: the Engagement App", () => {
  it("finds it for someone its backend lets in, though they are not a One WSO2 admin", () => {
    expect(titles("engag", allowAll)).toContain("Engagement App");
  });

  it("keeps it out when its backend says no, and without an answer falls back to requires", () => {
    expect(titles("engag", denyAll)).not.toContain("Engagement App");
    expect(titles("engag")).not.toContain("Engagement App");
  });

  it("suggests it for allocation, travel and other words of its screens", () => {
    for (const q of ["allocation", "allocate", "trip", "per diem", "marketing event"]) {
      expect(titles(q, allowAll), q).toEqual(expect.arrayContaining([expect.stringMatching(/Engagement App|Allocations|Travels/)]));
    }
  });
});
