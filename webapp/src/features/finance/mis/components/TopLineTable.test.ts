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
import { stickyFirstColumnSx, tableMinWidth } from "./TopLineTable";

describe("stickyFirstColumnSx", () => {
  it("pins to the left edge on an opaque background, so scrolling columns do not show through", () => {
    expect(stickyFirstColumnSx.position).toBe("sticky");
    expect(stickyFirstColumnSx.left).toBe(0);
    expect(stickyFirstColumnSx.backgroundColor).toBe("background.default");
    expect(stickyFirstColumnSx.backgroundImage).toContain("--oxygen-palette-background-default");
  });
});

describe("tableMinWidth", () => {
  it("is the label column plus room for each data column", () => {
    expect(tableMinWidth(4)).toBe(240 + 4 * 116);
  });
});
