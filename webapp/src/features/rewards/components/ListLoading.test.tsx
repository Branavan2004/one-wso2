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
import ListLoading from "./ListLoading";

const placeholders = (): number => document.querySelectorAll(".MuiSkeleton-root").length;

describe("ListLoading", () => {
  it("is a busy status named for what loads", () => {
    render(<ListLoading label="Loading the claims" />);
    expect(screen.getByRole("status", { name: "Loading the claims" })).toHaveAttribute("aria-busy", "true");
  });

  it("shows three row placeholders and no chips by default", () => {
    render(<ListLoading label="Loading the claims" />);
    expect(placeholders()).toBe(3);
  });

  it("shows the chips and rows it is asked for", () => {
    render(<ListLoading label="Loading the claims" chips={5} rows={2} />);
    expect(placeholders()).toBe(7);
  });

  it("sizes the rows as asked", () => {
    render(<ListLoading label="Loading the catalog" rowHeight={96} rows={1} />);
    expect(document.querySelector(".MuiSkeleton-root")).toHaveStyle({ height: "96px" });
  });
});
