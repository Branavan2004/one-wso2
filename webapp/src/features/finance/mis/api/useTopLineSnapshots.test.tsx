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

import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HttpError } from "@api/http";

// The books every Top Line tab reads: one `POST /accounts` per day and cut,
// shared by whichever tabs ask for it. The body is pinned in
// `misTopLineSnapshotRequest.test.ts`; what is under test here is the sharing,
// the cache window, and that a failed day blanks only itself.

const signedInAs: { sub: string; failed: boolean } = { sub: "user-one", failed: false };
const retryIdentity = vi.fn();
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({
    state: signedInAs.failed
      ? { status: "error", message: "Could not read your session." }
      : { status: "ready", sub: signedInAs.sub },
    retry: retryIdentity,
  }),
}));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@config/apiConfig", () => ({
  isMisArrConfigured: () => true,
  misArrServiceUrls: { accounts: "https://mis.example/accounts" },
}));

const failing = new Set<string>();
const authedPost = vi.fn(async (_url: string, body: { endDate: string }) => {
  if (failing.has(body.endDate)) throw new HttpError("https://mis.example/accounts", 403, "refused");
  return [{ salesRegions: "EU", arrGrandTotal: Number(body.endDate.slice(0, 4)) }];
});
vi.mock("@api/http", async () => {
  const actual = await vi.importActual<typeof import("@api/http")>("@api/http");
  return {
    ...actual,
    authedPost: (url: string, _token: string, body: unknown) => authedPost(url, body as never),
  };
});

const { useTopLineSnapshots } = await import("./useTopLineSnapshots");

const Y2025 = { label: "2025 FY", asOf: { year: 2025, month: 12, day: 31 } };
const Y2024 = { label: "2024 FY", asOf: { year: 2024, month: 12, day: 31 } };

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
const wrapperFor = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };

beforeEach(() => {
  authedPost.mockClear();
  failing.clear();
  signedInAs.sub = "user-one";
  signedInAs.failed = false;
  retryIdentity.mockClear();
});

describe("a book of accounts", () => {
  it("arrives against the period that asked for it", async () => {
    const { result } = renderHook(() => useTopLineSnapshots([Y2025, Y2024]), {
      wrapper: wrapperFor(newClient()),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.snapshots.map((s) => [s.label, s.accounts?.[0]?.arrGrandTotal])).toEqual([
      ["2025 FY", 2025],
      ["2024 FY", 2024],
    ]);
  });

  it("is asked for once when two tabs want the same day and cut", async () => {
    const client = newClient();
    const wrapper = wrapperFor(client);
    const first = renderHook(() => useTopLineSnapshots([Y2025]), { wrapper });
    const second = renderHook(() => useTopLineSnapshots([Y2025]), { wrapper });
    await waitFor(() => expect(first.result.current.isLoading).toBe(false));
    await waitFor(() => expect(second.result.current.isLoading).toBe(false));
    expect(authedPost).toHaveBeenCalledTimes(1);
  });

  it("is not asked for again within the five minutes after it was read", async () => {
    const client = newClient();
    const wrapper = wrapperFor(client);
    const first = renderHook(() => useTopLineSnapshots([Y2025]), { wrapper });
    await waitFor(() => expect(first.result.current.isLoading).toBe(false));
    first.unmount();
    const again = renderHook(() => useTopLineSnapshots([Y2025]), { wrapper });
    expect(again.result.current.snapshots[0].accounts).toBeDefined();
    expect(authedPost).toHaveBeenCalledTimes(1);
  });

  it('treats "all", an empty cut and no cut as the same book', async () => {
    const client = newClient();
    const wrapper = wrapperFor(client);
    const none = renderHook(() => useTopLineSnapshots([Y2025]), { wrapper });
    await waitFor(() => expect(none.result.current.isLoading).toBe(false));
    const spelledAll = renderHook(
      () => useTopLineSnapshots([Y2025], { partnerType: "all", region: "All", subRegion: "" }),
      { wrapper },
    );
    expect(spelledAll.result.current.snapshots[0].accounts).toBeDefined();
    expect(authedPost).toHaveBeenCalledTimes(1);
  });

  it("is a different book for a different cut", async () => {
    const client = newClient();
    const wrapper = wrapperFor(client);
    const all = renderHook(() => useTopLineSnapshots([Y2025]), { wrapper });
    await waitFor(() => expect(all.result.current.isLoading).toBe(false));
    const channel = renderHook(() => useTopLineSnapshots([Y2025], { partnerType: "Channel" }), { wrapper });
    await waitFor(() => expect(channel.result.current.isLoading).toBe(false));
    expect(authedPost).toHaveBeenCalledTimes(2);
  });

  it("is never served to another signed-in user", async () => {
    const client = newClient();
    const wrapper = wrapperFor(client);
    const one = renderHook(() => useTopLineSnapshots([Y2025]), { wrapper });
    await waitFor(() => expect(one.result.current.isLoading).toBe(false));
    signedInAs.sub = "user-two";
    const two = renderHook(() => useTopLineSnapshots([Y2025]), { wrapper });
    await waitFor(() => expect(two.result.current.isLoading).toBe(false));
    expect(authedPost).toHaveBeenCalledTimes(2);
  });
});

describe("a failed day", () => {
  it("blanks only itself, and a retry asks for it again", async () => {
    failing.add("2024-12-31");
    const { result } = renderHook(() => useTopLineSnapshots([Y2025, Y2024]), {
      wrapper: wrapperFor(newClient()),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    const [ok, failed] = result.current.snapshots;
    expect(ok.accounts).toBeDefined();
    expect(ok.isError).toBe(false);
    expect(failed.accounts).toBeUndefined();
    expect(failed.isError).toBe(true);

    failing.clear();
    authedPost.mockClear();
    result.current.retry();
    await waitFor(() => expect(result.current.snapshots[1].accounts).toBeDefined());
    expect(authedPost).toHaveBeenCalledTimes(1);
  });

  it("carries no accounts when a refetch fails after an earlier success", async () => {
    const client = newClient();
    const { result } = renderHook(() => useTopLineSnapshots([Y2025]), { wrapper: wrapperFor(client) });
    await waitFor(() => expect(result.current.snapshots[0].accounts).toBeDefined());

    failing.add("2025-12-31");
    await client.refetchQueries();
    await waitFor(() => expect(result.current.snapshots[0].isError).toBe(true));
    expect(result.current.snapshots[0].accounts).toBeUndefined();

    failing.clear();
    result.current.retry();
    await waitFor(() => expect(result.current.snapshots[0].accounts).toBeDefined());
  });
});

describe("a user who could not be identified", () => {
  it("reports every period failed, with the reason and a retry, instead of empty books", () => {
    signedInAs.failed = true;
    const { result } = renderHook(() => useTopLineSnapshots([Y2025, Y2024]), {
      wrapper: wrapperFor(newClient()),
    });
    expect(result.current.isError).toBe(true);
    expect(result.current.errorMessage).toBe("Could not read your session.");
    expect(result.current.snapshots).toEqual([
      { label: "2025 FY", isError: true },
      { label: "2024 FY", isError: true },
    ]);
    result.current.retry();
    expect(retryIdentity).toHaveBeenCalledTimes(1);
    expect(authedPost).not.toHaveBeenCalled();
  });
});
