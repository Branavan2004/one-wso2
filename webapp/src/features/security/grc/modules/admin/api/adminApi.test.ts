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
import { auditorCandidates, type AdminUser } from "./adminApi";

const user = (id: number, over: Partial<AdminUser>, roles: string[]): AdminUser => ({
  id,
  uuid: `u${id}`,
  displayName: `User ${id}`,
  email: "",
  userType: "EXTERNAL",
  status: "ACTIVE",
  createdOn: "",
  grants: roles.map((roleName, i) => ({
    id: i,
    roleId: i,
    roleName,
    module: "AUDIT",
    scopeType: "GLOBAL",
    scopeId: 0,
  })),
  ...over,
});

describe("auditorCandidates", () => {
  it("keeps only active external auditors that are not admins or the excluded user", () => {
    const users = [
      user(1, {}, ["grc-platform-audit-external-auditor"]),
      user(2, { userType: "INTERNAL" }, ["grc-platform-audit-external-auditor"]),
      user(3, { status: "INACTIVE" }, ["grc-platform-audit-external-auditor"]),
      user(4, {}, ["grc-platform-audit-external-auditor", "grc-platform-audit-external-auditor-admin"]),
      user(5, {}, []),
      user(6, {}, ["grc-platform-audit-external-auditor"]),
    ];
    expect(auditorCandidates(users).map((u) => u.id)).toEqual([1, 6]);
    expect(auditorCandidates(users, 6).map((u) => u.id)).toEqual([1]);
  });
});
