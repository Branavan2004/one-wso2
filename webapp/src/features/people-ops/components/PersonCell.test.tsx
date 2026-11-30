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

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../api/useOrgChartEntities", () => ({
  useEmployeesBasicInfo: () => ({
    data: [
      {
        workEmail: "ada@example.com",
        firstName: "Ada",
        lastName: "Lovelace",
        employeeThumbnail: "https://photos.example/ada.jpg",
      },
    ],
    isPending: false,
    isLoading: false,
    isError: false,
  }),
}));

const { default: PersonCell } = await import("./PersonCell");

describe("PersonCell", () => {
  it("names the person behind an email", () => {
    render(<PersonCell email="ada@example.com" />);
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
  });

  // The photo host refuses a request that carries a Referer, and the avatar
  // then quietly falls back to initials.
  it("asks for the photo without a referrer, which the photo host requires", () => {
    const { container } = render(<PersonCell email="ada@example.com" />);
    expect(container.querySelector("img")).toHaveAttribute("referrerpolicy", "no-referrer");
  });
});
