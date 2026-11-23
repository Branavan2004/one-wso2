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

import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";

const ADMIN = 999;
vi.mock("@api/useUserInfo", () => ({
  useUserInfo: () => ({ data: { privileges: [987, ADMIN] }, isPending: false, isError: false, refetch: () => {} }),
}));
vi.mock("../api/useEmployeeReport", () => ({ isPeopleBackendConfigured: () => true }));
vi.mock("../masterdata/HierarchyTab", () => ({ default: () => <p>hierarchy tab</p> }));
vi.mock("../masterdata/OrgEntityTab", () => ({
  default: ({ kind }: { kind: string }) => <p>{kind} tab</p>,
}));

const { default: OrgStructurePage } = await import("./OrgStructurePage");

function Where() {
  const { search } = useLocation();
  return <output aria-label="where">{search}</output>;
}

const show = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/people-ops/master-data/org-structure"
          element={
            <>
              <OrgStructurePage />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

// The People App keeps the tab in `?tab=`, so a link can land on one — and a
// redirected People App link should land on the same tab here.
describe("Org Structure tabs", () => {
  it("opens on the hierarchy", () => {
    show("/people-ops/master-data/org-structure");
    expect(screen.getByText("hierarchy tab")).toBeInTheDocument();
  });

  it.each([
    ["business-units", "businessUnit tab"],
    ["teams", "team tab"],
    ["sub-teams", "subTeam tab"],
    ["units", "unit tab"],
    ["org-structure", "hierarchy tab"],
  ])("opens ?tab=%s on its tab, as the People App's links do", (tab, shown) => {
    show(`/people-ops/master-data/org-structure?tab=${tab}`);
    expect(screen.getByText(shown)).toBeInTheDocument();
  });

  it("falls back to the hierarchy for a tab it doesn't know", () => {
    show("/people-ops/master-data/org-structure?tab=nonsense");
    expect(screen.getByText("hierarchy tab")).toBeInTheDocument();
  });

  it("puts the chosen tab in the address, so it can be linked to", () => {
    show("/people-ops/master-data/org-structure");
    fireEvent.click(screen.getByRole("tab", { name: "Teams" }));
    expect(screen.getByText("team tab")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "where" })).toHaveTextContent("?tab=teams");
  });
});
