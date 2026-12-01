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
import { OxygenUIThemeProvider } from "@wso2/oxygen-ui";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveTheme } from "@config/themeConfig";
import type { AsgardeoGroups } from "@hooks/useAsgardeoGroups";
import GroupMemberships from "./GroupMemberships";

const useAsgardeoGroups = vi.fn<() => AsgardeoGroups>();
vi.mock("@hooks/useAsgardeoGroups", () => ({ useAsgardeoGroups: () => useAsgardeoGroups() }));

function renderCard() {
  return render(
    <OxygenUIThemeProvider theme={resolveTheme("wso2")}>
      <GroupMemberships />
    </OxygenUIThemeProvider>,
  );
}

describe("GroupMemberships", () => {
  beforeEach(() => useAsgardeoGroups.mockReset());

  it("shows a placeholder while the token is still being decoded", () => {
    useAsgardeoGroups.mockReturnValue({ ready: false, groups: [], retry: vi.fn() });
    renderCard();
    expect(screen.getByRole("progressbar", { name: "Loading your groups" })).toBeInTheDocument();
    expect(screen.queryByText(/not in any groups/i)).not.toBeInTheDocument();
  });

  it("lists every group once, sorted alphabetically", () => {
    useAsgardeoGroups.mockReturnValue({
      ready: true,
      groups: ["Finance", "Admin", "Employee", "Finance"],
      retry: vi.fn(),
    });
    renderCard();
    const names = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(names).toEqual(["Admin", "Employee", "Finance"]);
  });

  it("renders a group name as text, never as markup", () => {
    useAsgardeoGroups.mockReturnValue({
      ready: true,
      groups: ["<img src=x onerror=alert(1)>"],
      retry: vi.fn(),
    });
    const { container } = renderCard();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
  });

  it("says plainly when the user is in no groups", () => {
    useAsgardeoGroups.mockReturnValue({ ready: true, groups: [], retry: vi.fn() });
    renderCard();
    expect(screen.getByText(/not in any groups/i)).toBeInTheDocument();
  });

  it("offers Retry, rather than an empty list, when the groups could not be read", () => {
    const retry = vi.fn();
    useAsgardeoGroups.mockReturnValue({
      ready: true,
      groups: [],
      error: "Couldn't read your group memberships from your session.",
      retry,
    });
    renderCard();
    expect(screen.queryByText(/not in any groups/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
