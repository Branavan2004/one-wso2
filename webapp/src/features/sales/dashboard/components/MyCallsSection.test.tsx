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
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@api/http";

const state = vi.hoisted(() => ({
  configured: true,
  ready: true,
  email: "sam@example.com" as string | undefined,
  query: { data: undefined, error: null, isLoading: false } as {
    data: { count: number; calls: unknown[] } | undefined;
    error: unknown;
    isLoading: boolean;
  },
  seen: [] as { query: Record<string, unknown>; enabled: boolean }[],
}));

vi.mock("@config/apiConfig", () => ({ isEchoBackendConfigured: () => state.configured }));
vi.mock("@hooks/useAsgardeoUser", () => ({ useAsgardeoUser: () => ({ ready: state.ready, email: state.email, initials: "S" }) }));
vi.mock("../../echoCalls/api/useEchoCalls", () => ({
  useEchoCalls: (query: Record<string, unknown>, enabled: boolean) => {
    state.seen.push({ query, enabled });
    return state.query;
  },
}));

import MyCallsSection from "./MyCallsSection";

const NOW = new Date(2026, 11, 7, 10, 0);
const call = (id: number, title: string, account: string | null) => ({
  meeting: { meetingId: id, title, startTime: "2026-12-05 09:00:00" },
  context: { account: account ? { name: account } : null },
});

const renderSection = () =>
  render(
    <MemoryRouter>
      <MyCallsSection now={NOW} />
    </MemoryRouter>,
  );

beforeEach(() => {
  state.configured = true;
  state.ready = true;
  state.email = "sam@example.com";
  state.query = { data: undefined, error: null, isLoading: false };
  state.seen = [];
});

describe("MyCallsSection", () => {
  it("asks for the caller's own calls from the last seven days, in a page of the 10 the backend allows at least", () => {
    state.query = { data: { count: 0, calls: [] }, error: null, isLoading: false };
    renderSection();
    expect(state.seen[0]).toEqual({
      enabled: true,
      query: expect.objectContaining({
        owners: ["sam@example.com"],
        from: "2026-12-01",
        to: "2026-12-07",
        page: 0,
        pageSize: 10,
      }),
    });
  });

  it("says the calls are not available when the profile is ready but has no email, and never asks", () => {
    state.email = undefined;
    renderSection();
    expect(state.seen[0].enabled).toBe(false);
    expect(state.seen[0].query.owners).toEqual([]);
    expect(screen.getByText("Your calls are not available: your profile has no email address.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Loading your calls")).not.toBeInTheDocument();
  });

  it("does not ask until the caller's email is known", () => {
    state.ready = false;
    state.email = undefined;
    renderSection();
    expect(state.seen[0].enabled).toBe(false);
    expect(state.seen[0].query.owners).toEqual([]);
    expect(screen.getByLabelText("Loading your calls")).toBeInTheDocument();
  });

  it("lists the latest calls with the total, each opening the call", () => {
    state.query = {
      data: { count: 8, calls: [call(12, "Discovery with Acme", "Acme Ltd"), call(11, "Internal sync", null)] },
      error: null,
      isLoading: false,
    };
    renderSection();
    expect(screen.getByText("8 calls, latest first.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Discovery with Acme" })).toHaveAttribute("href", "/sales/meetings/12");
    expect(screen.getByText(/Acme Ltd/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All calls" })).toHaveAttribute("href", "/sales/meetings");
  });

  it("says so when there are none", () => {
    state.query = { data: { count: 0, calls: [] }, error: null, isLoading: false };
    renderSection();
    expect(screen.getByText("No Echo calls of yours in the last 7 days.")).toBeInTheDocument();
  });

  it("shows nothing when not configured or refused, and a failure in words", () => {
    state.configured = false;
    expect(renderSection().container).toBeEmptyDOMElement();
    state.configured = true;
    state.query = { data: undefined, error: new HttpError("https://x/calls", 403, ""), isLoading: false };
    expect(renderSection().container).toBeEmptyDOMElement();
    state.query = { data: undefined, error: new HttpError("https://x/calls", 500, ""), isLoading: false };
    renderSection();
    expect(screen.getByRole("alert")).toHaveTextContent("Your calls did not load.");
  });

  it("lists only the latest five of the ten it fetched", () => {
    const calls = Array.from({ length: 10 }, (_, n) => call(100 - n, `Call ${n + 1}`, null));
    state.query = { data: { count: 10, calls }, error: null, isLoading: false };
    renderSection();
    expect(screen.getByRole("link", { name: "Call 5" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Call 6" })).not.toBeInTheDocument();
    expect(screen.getByText("10 calls, latest first.")).toBeInTheDocument();
  });
});
