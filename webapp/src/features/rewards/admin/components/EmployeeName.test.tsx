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
import EmployeeName from "./EmployeeName";

describe("EmployeeName", () => {
  it("shows the name, and the email under it as text", () => {
    render(<EmployeeName employee={{ name: "Sam Shopper", email: "sam.shopper@example.com" }} />);
    expect(screen.getByText("Sam Shopper")).toBeInTheDocument();
    expect(screen.getByText("sam.shopper@example.com")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows the email once when the token gave no name", () => {
    render(<EmployeeName employee={{ name: null, email: "sam.shopper@example.com" }} />);
    expect(screen.getAllByText("sam.shopper@example.com")).toHaveLength(1);
  });

  it("shows the email once when the name is only blanks", () => {
    render(<EmployeeName employee={{ name: "   ", email: "sam.shopper@example.com" }} />);
    expect(screen.getAllByText("sam.shopper@example.com")).toHaveLength(1);
  });

  it("shows markup in a name as text", () => {
    render(<EmployeeName employee={{ name: "<b>Sam</b>", email: "sam.shopper@example.com" }} />);
    expect(screen.getByText("<b>Sam</b>")).toBeInTheDocument();
  });
});
