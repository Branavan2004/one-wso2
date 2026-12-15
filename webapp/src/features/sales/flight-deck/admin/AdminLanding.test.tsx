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
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import AdminLanding from "./AdminLanding";
import { SALES_ADMIN_EDITOR_PATH, SALES_ADMIN_PATH } from "./adminPaths";

describe("AdminLanding", () => {
  it("sends the Admin row's address to the editor", () => {
    render(
      <MemoryRouter initialEntries={[SALES_ADMIN_PATH]}>
        <Routes>
          <Route path={SALES_ADMIN_PATH} element={<AdminLanding />} />
          <Route path={SALES_ADMIN_EDITOR_PATH} element={<div>editor</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("editor")).toBeInTheDocument();
  });
});
