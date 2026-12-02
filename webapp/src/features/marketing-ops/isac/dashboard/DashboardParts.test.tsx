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
import { Bar } from "./DashboardParts";

function fillWidth(label: string): string {
  const track = screen.getByText(label).parentElement!.nextElementSibling!;
  return getComputedStyle(track.firstElementChild!).width;
}

describe("Bar", () => {
  it("draws no fill for zero and a full one for 100%", () => {
    render(
      <>
        <Bar label="Hot" value={0} pct={0} color="error.main" />
        <Bar label="Cold" value={4} pct={100} color="text.secondary" />
      </>,
    );
    expect(fillWidth("Hot")).toBe("0%");
    expect(fillWidth("Cold")).toBe("100%");
  });
});
