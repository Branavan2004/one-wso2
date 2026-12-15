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
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import AdminScreensNav from "./AdminScreensNav";

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AdminScreensNav />
    </MemoryRouter>,
  );

describe("AdminScreensNav", () => {
  it("links the two admin screens and marks the one the person is on", () => {
    at("/sales/admin-panel/smart-search-index");
    expect(screen.getByRole("link", { name: "Flight Deck Editor" })).toHaveAttribute("href", "/sales/admin-panel/flight-deck-editor");
    expect(screen.getByRole("link", { name: "Smart Search Index" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Flight Deck Editor" })).not.toHaveAttribute("aria-current");
  });

  it("moves to the other screen when its link is chosen", async () => {
    render(
      <MemoryRouter initialEntries={["/sales/admin-panel/flight-deck-editor"]}>
        <AdminScreensNav />
        <Routes>
          <Route path="/sales/admin-panel/smart-search-index" element={<div>index screen</div>} />
          <Route path="*" element={<div>other</div>} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole("link", { name: "Smart Search Index" }));
    expect(screen.getByText("index screen")).toBeInTheDocument();
  });
});
