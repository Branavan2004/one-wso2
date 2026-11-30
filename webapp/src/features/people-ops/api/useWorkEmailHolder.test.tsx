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

import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.hoisted(() => ({ authedPost: vi.fn() }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedPost: http.authedPost,
}));

const { useWorkEmailHolder } = await import("./useEditorLists");

const row = (employeeId: string, workEmail: string) => ({ employeeId, firstName: "Sam", lastName: "Silva", workEmail });
const found = (...employees: ReturnType<typeof row>[]) =>
  http.authedPost.mockResolvedValue({ employees, totalCount: employees.length });
const ask = (email: string, employeeId = "LK100003") =>
  renderHook(() => useWorkEmailHolder()).result.current(email, employeeId);

beforeEach(() => http.authedPost.mockReset());

describe("who already has a work email", () => {
  // The backend's own rule: current employees only, joiners not yet started included.
  it("asks the employee search about current employees, joiners included", async () => {
    found();
    await ask(" Sam@Example.com ");
    expect(http.authedPost).toHaveBeenCalledWith(
      expect.stringContaining("/employees/search"),
      "token",
      expect.objectContaining({
        searchString: "sam@example.com",
        filters: { employeeStatuses: ["Active", "New joiner"], excludeFutureStartDate: false },
        leadOnly: false,
      }),
    );
  });

  // The search matches part of an address, in any of several fields.
  it("counts only the same address, in any case", async () => {
    found(row("LK100008", "ssam@example.com"), row("LK100009", "Sam@Example.com"));
    expect(await ask("sam@example.com")).toEqual(row("LK100009", "Sam@Example.com"));
  });

  it("finds no one when only a longer address matches", async () => {
    found(row("LK100008", "ssam@example.com"));
    expect(await ask("sam@example.com")).toBeNull();
  });

  // Their own address isn't someone else's.
  it("leaves out the employee being edited", async () => {
    found(row("LK100003", "sam@example.com"));
    expect(await ask("sam@example.com")).toBeNull();
  });
});
