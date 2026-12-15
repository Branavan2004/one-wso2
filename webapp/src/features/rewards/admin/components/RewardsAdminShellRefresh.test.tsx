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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { me } from "@features/rewards/testing/fixtures";

// The shell with the real access hook, so what is asked of Rewards' /users/me, and when, is what the person sees.
const authedGet = vi.fn();

vi.mock("@api/http", async () => {
  const actual = await vi.importActual<typeof import("@api/http")>("@api/http");
  return { ...actual, authedGet: (...args: unknown[]) => authedGet(...args) };
});
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "access-token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-1" }, retry: vi.fn() }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
  rewardsServiceUrls: { me: "https://rewards.example/v1/users/me" },
}));

import RewardsAdminShell from "./RewardsAdminShell";

const NOTICE = /They open once a claim names you as its approver/;

/** A client with the app's own refetch defaults (AppWithConfig.tsx): nothing is asked again unless a hook says so. */
function appClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { refetchOnWindowFocus: false, refetchOnReconnect: false, refetchOnMount: false, retry: false },
    },
  });
}

function open(client: QueryClient) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/people-ops/rewards/approvals"]}>
        <Routes>
          <Route path="people-ops/rewards" element={<RewardsAdminShell />}>
            <Route path="approvals" element={<h1>Approvals page</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Someone Rewards now names as an approver: the next answer of /users/me. */
const becomeApprover = () => authedGet.mockResolvedValue(me({ namedApprover: true }));

beforeEach(() => {
  authedGet.mockReset().mockResolvedValue(me({ namedApprover: false }));
});

afterEach(() => {
  cleanup();
  act(() => focusManager.setFocused(undefined));
});

describe("the Rewards admin shell, while access can change in a session", () => {
  it("opens the page for someone who became a named approver when the window regains focus", async () => {
    open(appClient());
    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    expect(authedGet).toHaveBeenCalledTimes(1);

    becomeApprover();
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));

    expect(await screen.findByRole("heading", { name: "Approvals page" })).toBeInTheDocument();
    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(authedGet).toHaveBeenCalledTimes(2);
  });

  it("asks again when the section is opened again, so the notice does not outlast the access it describes", async () => {
    const client = appClient();
    const first = open(client);
    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    first.unmount();

    becomeApprover();
    open(client);
    expect(await screen.findByRole("heading", { name: "Approvals page" })).toBeInTheDocument();
    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(authedGet).toHaveBeenCalledTimes(2);
  });

  it("asks nothing when the window regains focus while the section is not shown", async () => {
    const client = appClient();
    const view = open(client);
    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    view.unmount();

    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });
});
