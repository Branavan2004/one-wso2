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

import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import type { AppMatch, AppResult } from "@components/ask-novera/appSearch";

// An app whose feature lives outside One WSO2 (an other-app link, set per
// environment in config.js); the ranking is stubbed so the test doesn't
// depend on which other-app URLs are configured.
const icon = () => null;
const tool = { id: "tool", title: "Tool", href: "https://tool.example/", isExternal: true, icon } as unknown as AppResult;
const app = { id: "ops", title: "Ops", href: "/ops", isExternal: false, icon } as unknown as AppResult;
// The Engagement App's access is asked of its backend; these tests do not need it.
vi.mock("@components/ask-novera/useSearchScreenGate", () => ({ useSearchScreenGate: () => () => undefined }));
vi.mock("@components/ask-novera/appSearch", () => ({
  rankApps: () => ({ apps: [{ app, screens: [tool], matched: [tool], scores: new Map([["tool", 80]]), score: 80 } satisfies AppMatch], others: [] }),
}));
vi.mock("@api/useUserInfo", () => ({ useUserInfo: () => ({ data: { privileges: [] } }) }));

import SearchResultsPage from "./SearchResultsPage";

describe("SearchResultsPage: features outside One WSO2", () => {
  afterEach(() => vi.restoreAllMocks());

  it("opens them in a new tab, without the opener", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(
      <MemoryRouter initialEntries={["/search?q=tool"]}>
        <Routes>
          <Route path="/search" element={<SearchResultsPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.setup().click(within(screen.getByRole("list", { name: "Features" })).getByText("Tool"));
    expect(open).toHaveBeenCalledWith("https://tool.example/", "_blank", "noopener,noreferrer");
  });
});
