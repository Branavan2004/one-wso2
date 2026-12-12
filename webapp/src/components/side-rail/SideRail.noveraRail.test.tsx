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

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// The real registry, perspective lookup and rail hook.
vi.mock("@hooks/useAsgardeoSub", () => ({ useAsgardeoSub: () => ({ state: { status: "ready", sub: "acc" }, retry: () => {} }) }));
vi.mock("@features/security/grc/shim/useAuthApiClient", () => ({
  useAuthApiClient: () => vi.fn(),
}));
vi.mock("./usePerspectiveVisibility", () => ({
  usePerspectiveVisibility: () => ({ resolveVisible: () => true }),
}));

import { PerspectiveProvider } from "@context/perspective/PerspectiveContext";
import { NoveraHistoryProvider } from "@features/novera/NoveraHistoryProvider";
import SideRail from "./SideRail";

const now = new Date().toISOString();
const saved = (id: string, title: string) => ({
  id,
  title,
  messages: [{ id: `${id}-1`, role: "user", text: title, at: now }],
  updatedAt: now,
});

describe("SideRail on /novera, end to end", () => {
  it("resolves to Novera's rail, lists the saved chats and selects the open one", () => {
    localStorage.setItem("one.novera.chats.v1.acc", JSON.stringify([saved("c1", "What is GDPR?"), saved("c2", "What is DORA?")]));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={["/novera?chat=c2"]}>
          <PerspectiveProvider>
            <NoveraHistoryProvider>
              <SideRail collapsed={false} />
            </NoveraHistoryProvider>
          </PerspectiveProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText("Novera")).toBeInTheDocument();
    expect(screen.getByText("New chat")).toBeInTheDocument();
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.getByText("What is DORA?").closest(".MuiListItemButton-root")).toHaveClass("Mui-selected");
    expect(screen.getByText("What is GDPR?").closest(".MuiListItemButton-root")).not.toHaveClass("Mui-selected");
  });
});
