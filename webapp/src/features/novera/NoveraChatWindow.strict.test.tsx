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
import { StrictMode } from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import NoveraChatWindow from "./NoveraChatWindow";
import { NoveraHistoryProvider } from "./NoveraHistoryProvider";

// The real useNoveraChat (TanStack mutation), with only the network faked: the
// bug lived in how the mutation reported back, so the hook must not be mocked.
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedPost: vi.fn(async () => ({ response: "Bribery is never allowed.", session_id: "s1" })),
}));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
// Signed in: the history is read from and saved to storage, as in the app.
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-under-test" }, retry: () => {} }),
}));
vi.mock("./api/useNovera", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/useNovera")>()),
  isNoveraAvailable: () => true,
}));

describe("NoveraChatWindow in StrictMode (as the app runs in development)", () => {
  it("answers a question handed in from the search instead of thinking forever", async () => {
    localStorage.clear();
    render(
      <StrictMode>
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter>
            <NoveraHistoryProvider>
              <NoveraChatWindow initial={{ question: "Can I bribe the government", nonce: 1 }} />
            </NoveraHistoryProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </StrictMode>,
    );
    expect(await screen.findByText("Bribery is never allowed.")).toBeInTheDocument();
    expect(screen.queryByText("Thinking…")).not.toBeInTheDocument();
  });

  it("keeps the chat the search's question started, on screen and in storage", async () => {
    // The question is sent in the window's first effects (there is no check to
    // wait for). StrictMode then runs every effect again, and the history's
    // save-when-the-account-is-known effect must not save its empty list over it.
    localStorage.clear();
    render(
      <StrictMode>
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter>
            <NoveraHistoryProvider>
              <NoveraChatWindow initial={{ question: "Can I bribe the government", nonce: 1 }} />
            </NoveraHistoryProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </StrictMode>,
    );
    expect(await screen.findByText("Bribery is never allowed.")).toBeInTheDocument();
    expect(screen.getAllByText("Can I bribe the government").length).toBeGreaterThan(0);
    expect(localStorage.getItem("one.novera.chats.v1.user-under-test")).toContain("Bribery is never allowed.");
  });
});
