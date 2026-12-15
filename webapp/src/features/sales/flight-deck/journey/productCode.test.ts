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


import { describe, expect, it } from "vitest";
import { productCodeFrom } from "./productCode";

describe("productCodeFrom", () => {
  it("makes a short address from a name", () => {
    expect(productCodeFrom("Atlas Platform")).toBe("atlas-platform");
    expect(productCodeFrom("Data & AI")).toBe("data-and-ai");
  });
  it("gives no code, rather than an invented one, when the name cannot make a valid code", () => {
    expect(productCodeFrom("365 Suite")).toBe("");
    expect(productCodeFrom("日本")).toBe("");
    expect(productCodeFrom("A")).toBe("");
    expect(productCodeFrom("  ")).toBe("");
  });
  it("never ends in a dash after being cut to 40 characters", () => {
    const code = productCodeFrom(`${"a".repeat(39)} b`);
    expect(code).toBe("a".repeat(39));
  });
});
