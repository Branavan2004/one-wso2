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
import { exportMessage } from "./exportMessage";

describe("exportMessage", () => {
  it("says how many leads matched when the export was cut short", () => {
    expect(exportMessage({ total: 72000, truncated: true })).toBe(
      `Downloaded the first 50,000 of ${(72000).toLocaleString()} leads. Narrow the filters for the rest.`,
    );
  });

  it("leaves the number out, never printing undefined, when ISAC doesn't send it", () => {
    expect(exportMessage({ total: null, truncated: true })).toBe(
      "Downloaded the first 50,000 leads. Narrow the filters for the rest.",
    );
    expect(exportMessage({ total: null, truncated: false })).toBe("Downloaded the leads as CSV.");
  });

  it("says how many were downloaded for a full export", () => {
    expect(exportMessage({ total: 120, truncated: false })).toBe("Downloaded 120 leads as CSV.");
  });
});
