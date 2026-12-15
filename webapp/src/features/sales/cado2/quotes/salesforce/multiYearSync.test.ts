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
import { multiYearSyncHeld } from "./multiYearSync";

const held = { multiYearSyncOff: true, multiYearSyncFrom: "2027-01-01" };

describe("multiYearSyncHeld", () => {
  it("holds a multi-year deal that starts before the cutoff", () => {
    expect(multiYearSyncHeld(held, 3, "2026-12-31")).toBe(true);
  });
  it("syncs one that starts on or after the cutoff (D198)", () => {
    expect(multiYearSyncHeld(held, 3, "2027-01-01")).toBe(false);
    expect(multiYearSyncHeld(held, 2, "2027-06-15")).toBe(false);
  });
  it("holds every multi-year deal without a cutoff or a start date", () => {
    expect(multiYearSyncHeld({ multiYearSyncOff: true }, 3, "2028-01-01")).toBe(true);
    expect(multiYearSyncHeld(held, 3, "")).toBe(true);
    expect(multiYearSyncHeld(held, 3, null)).toBe(true);
  });
  it("never holds one year, or while multi-year sync is on", () => {
    expect(multiYearSyncHeld(held, 1, "2026-01-01")).toBe(false);
    expect(multiYearSyncHeld(held, null, "2026-01-01")).toBe(false);
    expect(multiYearSyncHeld({ multiYearSyncOff: false }, 3, "2026-01-01")).toBe(false);
    expect(multiYearSyncHeld(undefined, 3, "2026-01-01")).toBe(false);
  });
});
