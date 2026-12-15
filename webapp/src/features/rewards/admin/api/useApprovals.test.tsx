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
import { act, renderHook, waitFor } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { approvalClaim, approvalItem, approvalList } from "@features/rewards/testing/fixtures";
import type { RewardsApprovalItem, RewardsApprovalList } from "@features/rewards/api/rewardsTypes";
import type { ApprovalsTab } from "../rewardsAdminItems";

const authedGet = vi.fn();
const env = vi.hoisted(() => ({
  retryIdentity: vi.fn(),
  flag: true,
  sub: { status: "ready", sub: "user-1" } as
    { status: "loading" } | { status: "ready"; sub: string } | { status: "error"; message: string },
}));

vi.mock("@api/http", async () => {
  const actual = await vi.importActual<typeof import("@api/http")>("@api/http");
  return { ...actual, authedGet: (...args: unknown[]) => authedGet(...args) };
});
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "access-token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: env.sub, retry: env.retryIdentity }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => env.flag }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
  rewardsServiceUrls: {
    approvalsQueue: "https://rewards.example/v1/approvals/queue",
    approvalsWaiting: "https://rewards.example/v1/approvals/waiting",
    approvalsDecided: "https://rewards.example/v1/approvals/decided",
    approvalClaim: (claimNo: string) => `https://rewards.example/v1/approvals/claims/${encodeURIComponent(claimNo)}`,
  },
}));

const { HttpError } = await import("@api/http");
const { APPROVALS_PAGE_SIZE, approvalListKeys, useApprovalClaim, useApprovals } = await import("./useApprovals");

const BASE = "https://rewards.example/v1/approvals";
const FILTERS = { categoryId: "learning", activityId: "external-certification" };

/** A client with the app's own refetch defaults (AppWithConfig.tsx), and no retries of its own. */
function newClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        refetchOnMount: false,
        retry: false,
        retryDelay: 0,
        gcTime: Infinity,
      },
    },
  });
}

function providerFor(client: QueryClient) {
  return function Provider({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

/** `count` waiting claims, numbered from `first`. */
function items(count: number, first = 1): RewardsApprovalItem[] {
  return Array.from({ length: count }, (_, i) => approvalItem({ claimNo: `RW-${String(first + i).padStart(4, "0")}` }));
}

/** What the backend answers for `offset` of `all` claims, a page at a time. */
function pageOf(all: readonly RewardsApprovalItem[], offset: number, limit: number): RewardsApprovalList {
  return approvalList(all.slice(offset, offset + limit), { total: all.length });
}

/** Answers every request from what `server.all` holds at that moment, as the backend pages it. */
function serveFrom(server: { all: readonly RewardsApprovalItem[] }) {
  authedGet.mockImplementation(async (url: string) => {
    const params = new URLSearchParams(url.split("?")[1]);
    return pageOf(server.all, Number(params.get("offset")), Number(params.get("limit")));
  });
}

/** Answers every request from `all`, as the backend pages it. */
const serve = (all: readonly RewardsApprovalItem[]) => serveFrom({ all });

/** Answers the next request with `answer` only once the returned function is called. */
function hold(answer: RewardsApprovalList): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  authedGet.mockImplementationOnce(async () => {
    await gate;
    return answer;
  });
  return release;
}

beforeEach(() => {
  authedGet.mockReset().mockResolvedValue(approvalList(items(2)));
  env.retryIdentity.mockReset();
  env.flag = true;
  env.sub = { status: "ready", sub: "user-1" };
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useApprovals", () => {
  it("asks GET /approvals/queue for the first fifty on My Approvals, with the access token", async () => {
    const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(APPROVALS_PAGE_SIZE).toBe(50);
    expect(authedGet).toHaveBeenCalledTimes(1);
    expect(authedGet).toHaveBeenCalledWith(`${BASE}/queue?limit=50&offset=0`, "access-token");
  });

  it("sends the filters, category first", async () => {
    const { result } = renderHook(() => useApprovals("mine", FILTERS), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(
      `${BASE}/queue?categoryId=learning&activityId=external-certification&limit=50&offset=0`,
      "access-token",
    );
  });

  it("sends one filter without the other", async () => {
    const { result } = renderHook(() => useApprovals("mine", { activityId: "external-certification" }), {
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(
      `${BASE}/queue?activityId=external-certification&limit=50&offset=0`,
      "access-token",
    );
  });

  it("asks GET /approvals/waiting on All Waiting, with the filters", async () => {
    const { result } = renderHook(() => useApprovals("waiting", FILTERS), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(
      `${BASE}/waiting?categoryId=learning&activityId=external-certification&limit=50&offset=0`,
      "access-token",
    );
  });

  it("asks GET /approvals/decided on Decided by Me, and sends neither filter", async () => {
    const { result } = renderHook(() => useApprovals("decided", FILTERS), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(`${BASE}/decided?limit=50&offset=0`, "access-token");
  });

  it("gives the claims and the total", async () => {
    const list = approvalList(items(2), { total: 7 });
    authedGet.mockResolvedValue(list);
    const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ items: list.items, total: 7, skewed: false, pages: 1 });
  });

  it("asks for the next page one claim early, so the page can show it starts where the last one ended", async () => {
    serve(items(120));
    const { result } = renderHook(() => useApprovals("mine", FILTERS), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.items).toHaveLength(50);
    expect(result.current.hasNextPage).toBe(true);

    await act(async () => {
      await result.current.fetchNextPage();
    });
    expect(authedGet).toHaveBeenLastCalledWith(
      `${BASE}/queue?categoryId=learning&activityId=external-certification&limit=50&offset=49`,
      "access-token",
    );
    // RW-0050 comes again, and is shown once.
    await waitFor(() => expect(result.current.data?.items).toHaveLength(99));
    expect(result.current.data?.items[49].claimNo).toBe("RW-0050");
    expect(result.current.data?.items[50].claimNo).toBe("RW-0051");

    await act(async () => {
      await result.current.fetchNextPage();
    });
    expect(authedGet.mock.lastCall?.[0]).toMatch(/offset=98$/);
    await waitFor(() => expect(result.current.data?.items).toHaveLength(120));
    expect(result.current.hasNextPage).toBe(false);
    expect(authedGet).toHaveBeenCalledTimes(3);
  });

  it("has no next page when every claim is already here", async () => {
    serve(items(50));
    const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(false);
  });

  it("stops at an empty page, however large the total says it is", async () => {
    authedGet.mockResolvedValue(approvalList([], { total: 90 }));
    const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(false);
  });

  it("shows a claim once when it comes again on the next page", async () => {
    const first = items(50);
    authedGet
      .mockResolvedValueOnce(approvalList(first, { total: 59 }))
      .mockResolvedValueOnce(approvalList([first[49], ...items(9, 51)], { total: 59 }));
    const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(59));
    const numbers = result.current.data?.items.map((c) => c.claimNo) ?? [];
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  describe("when the list changes between two pages", () => {
    const numbersOf = (view: { items: readonly RewardsApprovalItem[] } | undefined) =>
      view?.items.map((c) => c.claimNo) ?? [];

    it("reads the pages again from the start, so a claim on the page boundary is not skipped", async () => {
      const server = { all: items(51) };
      serveFrom(server);
      const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
      expect(result.current.hasNextPage).toBe(true);

      // RW-0005 is decided and leaves the queue: every claim after it moves up one place, RW-0051 onto the first page.
      server.all = server.all.filter((c) => c.claimNo !== "RW-0005");
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(numbersOf(result.current.data)).toContain("RW-0051"));
      expect(numbersOf(result.current.data)).not.toContain("RW-0005");
      expect(result.current.data?.items).toHaveLength(50);
      expect(result.current.data?.total).toBe(50);
      expect(result.current.hasNextPage).toBe(false);
    });

    it("reads the pages again when one claim left and another arrived, though the total did not change", async () => {
      // All Waiting holds sixty claims, oldest first, and the first fifty are shown.
      const server = { all: items(60) };
      serveFrom(server);
      const { result } = renderHook(() => useApprovals("waiting"), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));

      // RW-0010 is decided and RW-0061 is sent: sixty claims still, but RW-0051 moved onto the first page.
      server.all = [...server.all.filter((c) => c.claimNo !== "RW-0010"), ...items(1, 61)];
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(numbersOf(result.current.data)).not.toContain("RW-0010"));
      expect(numbersOf(result.current.data)).toEqual(server.all.map((c) => c.claimNo));
      expect(result.current.data?.total).toBe(60);
      expect(result.current.hasNextPage).toBe(false);
    });

    it("reads them again at most once for each Load more, however busy the list is", async () => {
      // Every read finds the list one claim shorter at its start, so every read is skewed again. The answers take a
      // moment, as a network's do, so the page draws a read in flight before it ends.
      const server = { all: items(300) };
      authedGet.mockImplementation(async (url: string) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        server.all = server.all.slice(1);
        const params = new URLSearchParams(url.split("?")[1]);
        return pageOf(server.all, Number(params.get("offset")), Number(params.get("limit")));
      });
      const quiet = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 150)));
      const { result } = renderHook(() => useApprovals("waiting"), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));

      // Load more: the second page, then one read of both pages from the start, which is skewed again and is left.
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await quiet();
      expect(authedGet).toHaveBeenCalledTimes(4);
      expect(result.current.data?.skewed).toBe(true);

      // The next Load more is a new user action: the third page, then one read of all three pages.
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await quiet();
      expect(authedGet).toHaveBeenCalledTimes(8);
    });

    it("reads them again for a later skew, once a read has come out clean", async () => {
      const server = { all: items(60) };
      serveFrom(server);
      const { result } = renderHook(() => useApprovals("waiting"), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));

      // The first skew is read again, and that read is clean.
      server.all = server.all.filter((c) => c.claimNo !== "RW-0005");
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => {
        expect(result.current.data?.skewed).toBe(false);
        expect(result.current.isFetching).toBe(false);
      });
      const asked = authedGet.mock.calls.length;

      // A refresh of the two pages meets a decision between them, so it is skewed too: it is read again once more.
      authedGet.mockImplementationOnce(async () => {
        const answer = pageOf(server.all, 0, 50);
        server.all = server.all.filter((c) => c.claimNo !== "RW-0006");
        return answer;
      });
      await act(async () => {
        await result.current.refetch();
      });
      await waitFor(() => expect(numbersOf(result.current.data)).not.toContain("RW-0006"));
      expect(numbersOf(result.current.data)).toEqual(server.all.map((c) => c.claimNo));
      expect(authedGet.mock.calls.length - asked).toBe(4);
    });

    it("reads nothing again when the pages agree", async () => {
      serve(items(60));
      const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(60));
      await settle();
      expect(authedGet).toHaveBeenCalledTimes(2);
    });

    it("reads them again once only: a refused read is left to Retry, not asked again by itself", async () => {
      const server = { all: items(51) };
      serveFrom(server);
      const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));

      // The second page answers, and shows the list changed; the read from the start that follows is refused.
      server.all = server.all.filter((c) => c.claimNo !== "RW-0005");
      authedGet.mockImplementationOnce(async () => pageOf(server.all, 49, 50));
      authedGet.mockRejectedValueOnce(new HttpError(`${BASE}/queue`, 403, "{}"));
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(result.current.isError).toBe(true));
      await settle();
      expect(authedGet).toHaveBeenCalledTimes(3);
    });
  });

  it("shows the total of the newest read", async () => {
    const server = { all: items(60) };
    serveFrom(server);
    const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.data?.total).toBe(60));
    server.all = server.all.slice(0, 59);
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.total).toBe(59));
  });

  it("is cached per subject, tab and filter", async () => {
    const client = newClient();
    const tabs: ApprovalsTab[] = ["mine", "waiting", "decided"];
    const hooks = [
      ...tabs.map((tab) => renderHook(() => useApprovals(tab), { wrapper: providerFor(client) })),
      renderHook(() => useApprovals("mine", { categoryId: "learning" }), { wrapper: providerFor(client) }),
      renderHook(() => useApprovals("mine", FILTERS), { wrapper: providerFor(client) }),
    ];
    for (const hook of hooks) await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
    const cache = client.getQueryCache();
    expect(cache.find({ queryKey: ["rewards", "user-1", "approvals", "mine", "", ""], exact: true })).toBeDefined();
    expect(cache.find({ queryKey: ["rewards", "user-1", "approvals", "waiting", "", ""], exact: true })).toBeDefined();
    expect(cache.find({ queryKey: ["rewards", "user-1", "approvals", "decided", "", ""], exact: true })).toBeDefined();
    expect(
      cache.find({ queryKey: ["rewards", "user-1", "approvals", "mine", "learning", ""], exact: true }),
    ).toBeDefined();
    expect(
      cache.find({
        queryKey: ["rewards", "user-1", "approvals", "mine", "learning", "external-certification"],
        exact: true,
      }),
    ).toBeDefined();
    expect(authedGet).toHaveBeenCalledTimes(5);
  });

  it("starts another filter at offset 0, not on from where the first one had got to", async () => {
    serve(items(120));
    const { result, rerender } = renderHook(({ filters }) => useApprovals("mine", filters), {
      initialProps: { filters: {} as { categoryId?: string } },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(99));

    rerender({ filters: { categoryId: "learning" } });
    await waitFor(() =>
      expect(authedGet).toHaveBeenLastCalledWith(`${BASE}/queue?categoryId=learning&limit=50&offset=0`, "access-token"),
    );
  });

  it("keeps the previous filter's claims, marked as a placeholder, while another filter loads", async () => {
    authedGet.mockResolvedValueOnce(approvalList(items(2)));
    const { result, rerender } = renderHook(({ filters }) => useApprovals("mine", filters), {
      initialProps: { filters: {} as { categoryId?: string } },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(2));
    const release = hold(approvalList([approvalItem({ claimNo: "RW-0500" })]));

    rerender({ filters: { categoryId: "learning" } });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data?.items.map((c) => c.claimNo)).toEqual(["RW-0001", "RW-0002"]);

    release();
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
    expect(result.current.data?.items.map((c) => c.claimNo)).toEqual(["RW-0500"]);
  });

  it("shows no other tab's claims while a tab loads, as it would for another filter", async () => {
    authedGet.mockResolvedValueOnce(approvalList(items(2)));
    const { result, rerender } = renderHook(({ tab }) => useApprovals(tab), {
      initialProps: { tab: "mine" as ApprovalsTab },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(2));
    const release = hold(approvalList([approvalItem({ claimNo: "RW-0500" })]));

    rerender({ tab: "waiting" });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPlaceholderData).toBe(false);
    expect(result.current.isPending).toBe(true);

    release();
    await waitFor(() => expect(result.current.data?.items.map((c) => c.claimNo)).toEqual(["RW-0500"]));
  });

  it("treats Decided by Me as one list whatever filters it is given", async () => {
    const client = newClient();
    const bare = renderHook(() => useApprovals("decided"), { wrapper: providerFor(client) });
    const filtered = renderHook(() => useApprovals("decided", FILTERS), { wrapper: providerFor(client) });
    await waitFor(() => expect(bare.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(filtered.result.current.isSuccess).toBe(true));
    const decided = client.getQueryCache().findAll({ queryKey: ["rewards", "user-1", "approvals", "decided"] });
    expect(decided.map((q) => q.queryKey)).toEqual([["rewards", "user-1", "approvals", "decided", "", ""]]);
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("never shows one account's claims as the placeholder while another account's load", async () => {
    authedGet.mockResolvedValueOnce(approvalList(items(2)));
    const { result, rerender } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(2));
    const release = hold(approvalList([approvalItem({ claimNo: "RW-0500" })]));

    env.sub = { status: "ready", sub: "user-2" };
    rerender();
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPlaceholderData).toBe(false);
    expect(result.current.isPending).toBe(true);

    release();
    await waitFor(() => expect(result.current.data?.items.map((c) => c.claimNo)).toEqual(["RW-0500"]));
  });

  it("keeps an answer for 30 seconds, then asks again on the next mount", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const client = newClient();
    const first = renderHook(() => useApprovals("mine"), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();
    expect(authedGet).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 29_000);
    const second = renderHook(() => useApprovals("mine"), { wrapper: providerFor(client) });
    await settle();
    expect(authedGet).toHaveBeenCalledTimes(1);
    second.unmount();

    vi.setSystemTime(Date.now() + 2_000);
    const third = renderHook(() => useApprovals("mine"), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    third.unmount();
  });

  it("asks again on mount for lists a decision invalidated while no page showed them", async () => {
    const client = newClient();
    const first = renderHook(() => useApprovals("mine"), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    authedGet.mockResolvedValue(approvalList(items(1), { total: 1 }));
    await act(async () => {
      await Promise.all(
        approvalListKeys((...parts) => ["rewards", "user-1", ...parts]).map((queryKey) =>
          client.invalidateQueries({ queryKey }),
        ),
      );
    });
    expect(authedGet).toHaveBeenCalledTimes(1);

    const second = renderHook(() => useApprovals("mine"), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(second.result.current.data?.items).toHaveLength(1));
    second.unmount();
  });

  it("does not retry a refusal", async () => {
    authedGet.mockRejectedValue(new HttpError(`${BASE}/waiting`, 403, "{}"));
    const { result } = renderHook(() => useApprovals("waiting"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("asks nothing before the identity is known, and shows loading meanwhile", async () => {
    env.sub = { status: "loading" };
    const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);
  });

  it("shows a failed identity as its error, and refetch retries the identity", async () => {
    env.sub = { status: "error", message: "Signed in, but the identity token has no `sub` claim." };
    const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isError).toBe(true);
    await act(async () => {
      await result.current.refetch();
    });
    expect(env.retryIdentity).toHaveBeenCalledTimes(1);
  });

  it("asks nothing while the preview flag is off", async () => {
    env.flag = false;
    const { result } = renderHook(() => useApprovals("mine"), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });
});

describe("approvalListKeys", () => {
  it("names the three lists, under the key it is given", () => {
    const key = (...parts: readonly unknown[]) => ["rewards", "user-1", ...parts];
    expect(approvalListKeys(key)).toEqual([
      ["rewards", "user-1", "approvals", "mine"],
      ["rewards", "user-1", "approvals", "waiting"],
      ["rewards", "user-1", "approvals", "decided"],
    ]);
  });

  it("reaches every list of a tab, whatever its filters", async () => {
    const client = newClient();
    const hook = renderHook(() => useApprovals("mine", FILTERS), { wrapper: providerFor(client) });
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
    const [mine] = approvalListKeys((...parts) => ["rewards", "user-1", ...parts]);
    await act(() => client.invalidateQueries({ queryKey: mine }));
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
  });
});

describe("useApprovalClaim", () => {
  const whole = approvalClaim({ claimNo: "RW-0012" });

  beforeEach(() => {
    authedGet.mockReset().mockResolvedValue(whole);
  });

  it("asks GET /approvals/claims/{claimNo} with the access token", async () => {
    const { result } = renderHook(() => useApprovalClaim("RW-0012"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(`${BASE}/claims/RW-0012`, "access-token");
    expect(result.current.data).toEqual(whole);
  });

  it("is cached per subject and claim number", async () => {
    const client = newClient();
    const { result } = renderHook(() => useApprovalClaim("RW-0012"), { wrapper: providerFor(client) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(
      client.getQueryCache().find({ queryKey: ["rewards", "user-1", "approvals", "claim", "RW-0012"], exact: true }),
    ).toBeDefined();
  });

  it.each([undefined, "", "RW-12x", "RW-12", "rw-0012", "RW-0012/rejection", "../users/me", "RW-0012 "])(
    "asks nothing for %j, which is not a claim number",
    async (claimNo) => {
      const { result } = renderHook(() => useApprovalClaim(claimNo), { wrapper: providerFor(newClient()) });
      await settle();
      expect(authedGet).not.toHaveBeenCalled();
      expect(result.current.fetchStatus).toBe("idle");
    },
  );

  it("asks for the new claim when the number changes", async () => {
    const { result, rerender } = renderHook(({ no }) => useApprovalClaim(no), {
      initialProps: { no: "RW-0012" },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    rerender({ no: "RW-0013" });
    await waitFor(() => expect(authedGet).toHaveBeenLastCalledWith(`${BASE}/claims/RW-0013`, "access-token"));
  });

  it("keeps an answer for 30 seconds, then asks again on the next mount", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const client = newClient();
    const first = renderHook(() => useApprovalClaim("RW-0012"), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    vi.setSystemTime(Date.now() + 29_000);
    const second = renderHook(() => useApprovalClaim("RW-0012"), { wrapper: providerFor(client) });
    await settle();
    expect(authedGet).toHaveBeenCalledTimes(1);
    second.unmount();

    vi.setSystemTime(Date.now() + 2_000);
    const third = renderHook(() => useApprovalClaim("RW-0012"), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    third.unmount();
  });

  it("asks again on mount for a claim a decision marked stale, whatever the app's defaults", async () => {
    const client = newClient();
    const first = renderHook(() => useApprovalClaim("RW-0012"), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    await act(() => client.invalidateQueries({ queryKey: ["rewards", "user-1", "approvals", "claim", "RW-0012"] }));
    expect(authedGet).toHaveBeenCalledTimes(1);

    const second = renderHook(() => useApprovalClaim("RW-0012"), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    second.unmount();
  });

  it("asks again every ten minutes while it is shown, as the signed file links it carries last fifteen", async () => {
    vi.useFakeTimers();
    const { unmount } = renderHook(() => useApprovalClaim("RW-0012"), { wrapper: providerFor(newClient()) });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(authedGet).toHaveBeenCalledTimes(1);

    await act(() => vi.advanceTimersByTimeAsync(9 * 60_000));
    expect(authedGet).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(authedGet).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
    expect(authedGet).toHaveBeenCalledTimes(3);

    unmount();
    await act(() => vi.advanceTimersByTimeAsync(20 * 60_000));
    expect(authedGet).toHaveBeenCalledTimes(3);
  });

  it("asks again when the window gets focus back after the answer has gone stale, whatever the app's defaults", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { result } = renderHook(() => useApprovalClaim("RW-0012"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);

    act(() => focusManager.setFocused(false));
    vi.setSystemTime(Date.now() + 29_000);
    act(() => focusManager.setFocused(true));
    await settle();
    expect(authedGet).toHaveBeenCalledTimes(1);

    act(() => focusManager.setFocused(false));
    vi.setSystemTime(Date.now() + 2_000);
    act(() => focusManager.setFocused(true));
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    act(() => focusManager.setFocused(undefined));
  });

  it("does not retry a refusal", async () => {
    authedGet.mockRejectedValue(new HttpError(`${BASE}/claims/RW-0012`, 404, "{}"));
    const { result } = renderHook(() => useApprovalClaim("RW-0012"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("asks nothing while the preview flag is off", async () => {
    env.flag = false;
    const { result } = renderHook(() => useApprovalClaim("RW-0012"), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });
});
