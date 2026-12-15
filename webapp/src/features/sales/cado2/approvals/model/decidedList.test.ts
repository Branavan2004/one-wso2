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
import { decidedQuery, decidedSince } from "./decidedList";

const today = new Date(2026, 11, 8);

describe("Decided by you: periods and the API query", () => {
  it("turns a period into its first day", () => {
    expect(decidedSince("30", today)).toBe("2026-11-08");
    expect(decidedSince("90", today)).toBe("2026-09-09");
    expect(decidedSince("year", today)).toBe("2026-01-01");
    expect(decidedSince("", today)).toBe("");
  });

  it("asks for one page", () => {
    expect(
      decidedQuery({ period: "90", decision: "APPROVED", region: "EU", search: " acme ", sort: "quote", order: "asc", page: 2 }, today),
    ).toEqual({ decision: "APPROVED", region: "EU", since: "2026-09-09", q: "acme", sort: "quote", order: "asc", limit: "50", offset: "100" });
  });
});
