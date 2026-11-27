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
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router";
import { describe, expect, it } from "vitest";
import GroupRedirect from "./GroupRedirect";

function Where() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <p>{`at ${pathname}${search}`}</p>
      <button onClick={() => navigate(-1)}>Back</button>
    </>
  );
}

// As App.tsx routes them: each group's own address opens its first page.
const show = (...entries: string[]) =>
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Routes>
        <Route path="/people-ops/reports" element={<GroupRedirect to="/people-ops/reports/active-employees" />} />
        <Route path="/people-ops/master-data" element={<GroupRedirect to="/people-ops/master-data/org-structure" />} />
        <Route path="/people-ops/onboarding" element={<GroupRedirect to="/people-ops/onboarding/single" />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

describe("a People Ops group's own address", () => {
  it("opens the group's first page", () => {
    show("/people-ops/reports");
    expect(screen.getByText("at /people-ops/reports/active-employees")).toBeInTheDocument();
  });

  it("opens single onboarding for onboarding", () => {
    show("/people-ops/onboarding");
    expect(screen.getByText("at /people-ops/onboarding/single")).toBeInTheDocument();
  });

  // As the People App forwarded it: an old link to a tab keeps the tab.
  it("keeps the query, so a Master Data link opens its tab", () => {
    show("/people-ops/master-data?tab=teams");
    expect(screen.getByText("at /people-ops/master-data/org-structure?tab=teams")).toBeInTheDocument();
  });

  it("isn't a step of its own: Back goes to where the reader came from", async () => {
    show("/me", "/people-ops/reports");
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("at /me")).toBeInTheDocument();
  });
});
