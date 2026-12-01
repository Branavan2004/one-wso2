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
import { render, screen } from "@testing-library/react";
import AppChip from "./AppChip";

describe("AppChip", () => {
  it("reads App, and is smaller when dense", () => {
    render(
      <>
        <AppChip />
        <AppChip dense />
      </>,
    );
    const [regular, dense] = screen.getAllByText("App").map((label) => label.closest(".MuiChip-root") as HTMLElement);
    expect(getComputedStyle(regular).height).toBe("20px");
    expect(getComputedStyle(dense).height).toBe("18px");
  });
});
