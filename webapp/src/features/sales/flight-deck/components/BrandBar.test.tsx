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
import { describe, expect, it } from "vitest";
import BrandBar from "./BrandBar";

describe("the Flight Deck brand bar", () => {
  it("shows the Flight Deck mark and name, with no 'by Choreo Labs' line under it", () => {
    render(<BrandBar />);
    const mark = screen.getByRole("img", { name: "Flight Deck mark" });
    expect(mark).toHaveAttribute("width", "36");
    expect(mark).toHaveAttribute("height", "31");
    expect(screen.getByText("Flight Deck")).toBeInTheDocument();
    expect(screen.queryByText(/by choreo labs/i)).not.toBeInTheDocument();
  });

  it("puts the Choreo Labs logo last, pushed to the right edge, with no divider before it", () => {
    const { container } = render(<BrandBar />);
    const header = container.querySelector("header") as HTMLElement;
    const logo = screen.getByRole("img", { name: "Choreo Labs" });
    expect(header.lastElementChild).toBe(logo);
    expect(logo).toHaveStyle({ marginLeft: "auto" });
    expect(header.querySelector('[aria-hidden="true"]')).toBeNull();
  });
});
