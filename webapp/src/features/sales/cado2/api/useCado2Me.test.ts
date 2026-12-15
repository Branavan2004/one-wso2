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
import { cado2Access, type Cado2Me } from "./useCado2Me";

const me = (
  roles: Cado2Me["roles"],
  approverRoles: string[] = [],
): Cado2Me => ({
  sub: "u1",
  email: "u1@example.com",
  roles,
  approverRoles,
});

describe("cado2Access().canOpenQuotes (D199)", () => {
  it.each([
    ["SALES", me(["SALES"]), true],
    ["Deal Desk", me([], ["DEAL_DESK"]), true],
    [
      "a senior approver (Regional Director)",
      me([], ["REGIONAL_DIRECTOR"]),
      true,
    ],
    ["Legal with INSIGHTS", me(["INSIGHTS"], ["LEGAL"]), false],
    ["ADMIN with INSIGHTS", me(["ADMIN", "INSIGHTS"]), false],
    ["INSIGHTS alone", me(["INSIGHTS"]), false],
    ["nobody (no /me yet)", undefined, false],
  ])("%s -> %s", (_label, who, expected) => {
    expect(cado2Access(who).canOpenQuotes).toBe(expected);
  });
});
