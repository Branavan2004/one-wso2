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
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adminPayment, paymentList, treasury } from "@features/rewards/testing/fixtures";
import type { RewardsAdminPayment, RewardsPaymentList, RewardsPaymentStatus } from "@features/rewards/api/rewardsTypes";

const authedGet = vi.fn();
const authedPost = vi.fn();
const token = vi.hoisted(() => ({ get: vi.fn<() => Promise<string>>() }));
const env = vi.hoisted(() => ({
  retryIdentity: vi.fn(),
  flag: true,
  sub: { status: "ready", sub: "user-1" } as
    { status: "loading" } | { status: "ready"; sub: string } | { status: "error"; message: string },
}));

vi.mock("@api/http", async () => {
  const actual = await vi.importActual<typeof import("@api/http")>("@api/http");
  return {
    ...actual,
    authedGet: (...args: unknown[]) => authedGet(...args),
    authedPost: (...args: unknown[]) => authedPost(...args),
  };
});
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => token.get }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: env.sub, retry: env.retryIdentity }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => env.flag }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
  rewardsServiceUrls: {
    adminPayments: "https://rewards.example/v1/admin/payments",
    adminPaymentRetry: (claimNo: string) =>
      `https://rewards.example/v1/admin/payments/${encodeURIComponent(claimNo)}/retry`,
    adminTreasury: "https://rewards.example/v1/admin/treasury",
  },
}));

const { HttpError } = await import("@api/http");
const { RequestNotSentError, isLostAnswer } = await import("../util/decisionRules");
const { PAYMENTS_PAGE_SIZE, usePayments, useRetryPayment, useTreasury } = await import("./usePayments");

const PAYMENTS = "https://rewards.example/v1/admin/payments";
const TREASURY = "https://rewards.example/v1/admin/treasury";
const RETRY = `${PAYMENTS}/RW-0012/retry`;

/**
 * A client with the app's own refetch defaults (AppWithConfig.tsx): nothing is asked again on mount, on focus or on
 * reconnect unless a hook says so. It never retries by itself, so only the hook's own settings count.
 */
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

/** `count` failed payments, numbered from `first`. */
function payments(count: number, first = 1): RewardsAdminPayment[] {
  return Array.from({ length: count }, (_, i) => adminPayment({ claimNo: `RW-${String(first + i).padStart(4, "0")}` }));
}

/** What the backend answers for `offset` of `all` payments, all failed, a page at a time. */
function pageOf(all: readonly RewardsAdminPayment[], offset: number, limit: number): RewardsPaymentList {
  return paymentList(all.slice(offset, offset + limit), {
    total: all.length,
    counts: { PENDING: 0, FAILED: all.length, PAID: 0 },
  });
}

/** Answers the next request with `answer` only once the returned function is called. */
function hold(answer: RewardsPaymentList): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  authedGet.mockImplementationOnce(async () => {
    await gate;
    return answer;
  });
  return release;
}

beforeEach(() => {
  token.get.mockReset().mockResolvedValue("access-token");
  authedGet.mockReset().mockResolvedValue(paymentList(payments(2)));
  authedPost.mockReset();
  env.retryIdentity.mockReset();
  env.flag = true;
  env.sub = { status: "ready", sub: "user-1" };
});

afterEach(() => {
  vi.useRealTimers();
  focusManager.setFocused(undefined);
});

/** Lets the clock run for `ms`, then lets what the timers set off settle: the answers, and what shows them. */
const elapse = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    await vi.advanceTimersByTimeAsync(10);
  });

describe("usePayments", () => {
  it("asks GET /admin/payments for the first fifty open payments, with the access token", async () => {
    const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(PAYMENTS_PAGE_SIZE).toBe(50);
    expect(authedGet).toHaveBeenCalledTimes(1);
    expect(authedGet).toHaveBeenCalledWith(`${PAYMENTS}?limit=50&offset=0`, "access-token");
  });

  it.each<RewardsPaymentStatus>(["FAILED", "PENDING", "PAID"])(
    "asks for %s alone, in the backend's upper case",
    async (status) => {
      const { result } = renderHook(() => usePayments(status), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(authedGet).toHaveBeenCalledWith(`${PAYMENTS}?status=${status}&limit=50&offset=0`, "access-token");
    },
  );

  it("gives the payments, the total, the counts of every status and whether the pages agree", async () => {
    const list = paymentList(payments(2), { total: 2, counts: { PENDING: 1, FAILED: 2, PAID: 7 } });
    authedGet.mockResolvedValue(list);
    const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({
      items: list.items,
      total: 2,
      counts: { PENDING: 1, FAILED: 2, PAID: 7 },
      skewed: false,
    });
  });

  it("is cached under the admin payments prefix, per subject and list, the open list being `open`", async () => {
    const client = newClient();
    const open = renderHook(() => usePayments(), { wrapper: providerFor(client) });
    const failed = renderHook(() => usePayments("FAILED"), { wrapper: providerFor(client) });
    await waitFor(() => expect(open.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(failed.result.current.isSuccess).toBe(true));
    expect(client.getQueryCache().find({ queryKey: ["rewards", "user-1", "admin", "payments", "open"] })).toBeDefined();
    expect(
      client.getQueryCache().find({ queryKey: ["rewards", "user-1", "admin", "payments", "FAILED"] }),
    ).toBeDefined();
    expect(authedGet).toHaveBeenCalledTimes(2);
  });

  it("asks for the next page at the offset of the payments it already has, keeping the status", async () => {
    const all = payments(120);
    authedGet.mockImplementation(async (url: string) => {
      const params = new URLSearchParams(url.split("?")[1]);
      return pageOf(all, Number(params.get("offset")), Number(params.get("limit")));
    });
    const { result } = renderHook(() => usePayments("FAILED"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.items).toHaveLength(50);
    expect(result.current.hasNextPage).toBe(true);

    await act(async () => {
      await result.current.fetchNextPage();
    });
    expect(authedGet).toHaveBeenLastCalledWith(`${PAYMENTS}?status=FAILED&limit=50&offset=50`, "access-token");
    await waitFor(() => expect(result.current.data?.items).toHaveLength(100));
    expect(result.current.data?.items[50].claimNo).toBe("RW-0051");

    await act(async () => {
      await result.current.fetchNextPage();
    });
    expect(authedGet).toHaveBeenLastCalledWith(`${PAYMENTS}?status=FAILED&limit=50&offset=100`, "access-token");
    await waitFor(() => expect(result.current.data?.items).toHaveLength(120));
    expect(result.current.hasNextPage).toBe(false);
  });

  it("stops at an empty page, however large the total says it is", async () => {
    authedGet.mockResolvedValue(paymentList([], { total: 90 }));
    const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(false);
  });

  it("shows a payment once when two pages hold it", async () => {
    const first = payments(50);
    const counts = { PENDING: 0, FAILED: 59, PAID: 0 };
    authedGet
      .mockResolvedValueOnce(paymentList(first, { total: 59, counts }))
      .mockResolvedValueOnce(paymentList([first[49], ...payments(9, 51)], { total: 59, counts }));
    const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(59));
    const numbers = result.current.data?.items.map((p) => p.claimNo) ?? [];
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it("keeps the previous list's payments, marked as a placeholder, while another list loads", async () => {
    authedGet.mockResolvedValueOnce(paymentList(payments(2)));
    const { result, rerender } = renderHook(({ status }) => usePayments(status), {
      initialProps: { status: undefined as RewardsPaymentStatus | undefined },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(2));
    const release = hold(paymentList([adminPayment({ claimNo: "RW-0500", status: "PAID" })]));

    rerender({ status: "PAID" });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data?.items.map((p) => p.claimNo)).toEqual(["RW-0001", "RW-0002"]);

    release();
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
    expect(result.current.data?.items.map((p) => p.claimNo)).toEqual(["RW-0500"]);
  });

  it("never shows one account's payments as the placeholder while another account's load", async () => {
    authedGet.mockResolvedValueOnce(paymentList(payments(2)));
    const { result, rerender } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(2));
    const release = hold(paymentList([adminPayment({ claimNo: "RW-0500" })]));

    env.sub = { status: "ready", sub: "user-2" };
    rerender();
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPlaceholderData).toBe(false);

    release();
    await waitFor(() => expect(result.current.data?.items.map((p) => p.claimNo)).toEqual(["RW-0500"]));
  });

  describe("when the list changes between two pages", () => {
    it("reads the pages again from the start, so a payment on the page boundary is not skipped", async () => {
      const server = { all: payments(51) };
      authedGet.mockImplementation(async (url: string) => {
        const params = new URLSearchParams(url.split("?")[1]);
        const page = pageOf(server.all, Number(params.get("offset")), Number(params.get("limit")));
        return { ...page, counts: { PENDING: 0, FAILED: server.all.length, PAID: 0 } };
      });
      const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));

      // RW-0005 is paid and leaves the open list: every payment after it moves up one place.
      server.all = server.all.filter((p) => p.claimNo !== "RW-0005");
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(result.current.data?.items.map((p) => p.claimNo)).toContain("RW-0051"));
      expect(result.current.data?.items.map((p) => p.claimNo)).not.toContain("RW-0005");
      expect(result.current.data?.skewed).toBe(false);
    });

    it("reads the pages again when only the counts moved, the total being the same", async () => {
      // A payment went PENDING to FAILED: the open list is as long as before, but its counts are not.
      const all = payments(60);
      let counts = { PENDING: 60, FAILED: 0, PAID: 0 };
      authedGet.mockImplementation(async (url: string) => {
        const params = new URLSearchParams(url.split("?")[1]);
        return { ...pageOf(all, Number(params.get("offset")), Number(params.get("limit"))), counts };
      });
      const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
      counts = { PENDING: 59, FAILED: 1, PAID: 0 };
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(4));
      await waitFor(() => expect(result.current.data?.counts).toEqual({ PENDING: 59, FAILED: 1, PAID: 0 }));
      await waitFor(() => expect(result.current.data?.skewed).toBe(false));
    });

    it("reads nothing again when the pages agree", async () => {
      const all = payments(60);
      authedGet.mockImplementation(async (url: string) => {
        const params = new URLSearchParams(url.split("?")[1]);
        return pageOf(all, Number(params.get("offset")), Number(params.get("limit")));
      });
      const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(60));
      await settle();
      expect(authedGet).toHaveBeenCalledTimes(2);
    });
  });

  it("keeps an answer for 30 seconds, then asks again on the next mount", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const client = newClient();
    const first = renderHook(() => usePayments(), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();
    expect(authedGet).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 29_000);
    const second = renderHook(() => usePayments(), { wrapper: providerFor(client) });
    await settle();
    expect(authedGet).toHaveBeenCalledTimes(1);
    second.unmount();

    vi.setSystemTime(Date.now() + 2_000);
    const third = renderHook(() => usePayments(), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    third.unmount();
  });

  describe("while it is shown", () => {
    it("asks again every 30 seconds, so a queued or just-approved payment turns paid or failed on screen", async () => {
      vi.useFakeTimers();
      const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
      await elapse(0);
      expect(result.current.isSuccess).toBe(true);
      expect(authedGet).toHaveBeenCalledTimes(1);

      await elapse(29_000);
      expect(authedGet).toHaveBeenCalledTimes(1);
      authedGet.mockResolvedValue(paymentList(payments(3), { total: 3 }));
      await elapse(1_000);
      expect(authedGet).toHaveBeenCalledTimes(2);
      expect(result.current.data?.items).toHaveLength(3);

      await elapse(30_000);
      expect(authedGet).toHaveBeenCalledTimes(3);
    });

    describe("with more than one page loaded", () => {
      /** Serves `all` a page at a time, as the backend does, and loads `pages` pages of it. */
      async function loaded(all: () => readonly RewardsAdminPayment[], pages: number, status?: RewardsPaymentStatus) {
        authedGet.mockImplementation(async (url: string) => {
          const params = new URLSearchParams(url.split("?")[1]);
          return pageOf(all(), Number(params.get("offset")), Number(params.get("limit")));
        });
        const hook = renderHook(() => usePayments(status), { wrapper: providerFor(newClient()) });
        await elapse(0);
        for (let loadedPages = 1; loadedPages < pages; loadedPages++) {
          await act(async () => {
            await hook.result.current.fetchNextPage();
          });
          await elapse(0);
        }
        expect(hook.result.current.data?.items).toHaveLength(pages * PAYMENTS_PAGE_SIZE);
        expect(authedGet).toHaveBeenCalledTimes(pages);
        authedGet.mockClear();
        return hook;
      }

      it("asks for the first page only on a beat: four pages loaded make one request, not four", async () => {
        vi.useFakeTimers();
        const all = payments(200);
        const { result } = await loaded(() => all, 4);

        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(1);
        expect(authedGet).toHaveBeenCalledWith(`${PAYMENTS}?limit=50&offset=0`, "access-token");
        // Every page loaded stays on screen, and Load more still goes on from where the list ends.
        expect(result.current.data?.items).toHaveLength(200);
        expect(result.current.hasNextPage).toBe(false);

        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(2);
        expect(authedGet).toHaveBeenLastCalledWith(`${PAYMENTS}?limit=50&offset=0`, "access-token");
      });

      it("keeps the status of the list it polls, and shows the first page's news at once", async () => {
        vi.useFakeTimers();
        const all = payments(120);
        const { result } = await loaded(() => all, 2, "FAILED");

        // The first payment's attempt count moved, and nothing else did.
        all[0] = adminPayment({ claimNo: "RW-0001", attempts: 7 });
        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(1);
        expect(authedGet).toHaveBeenCalledWith(`${PAYMENTS}?status=FAILED&limit=50&offset=0`, "access-token");
        expect(result.current.data?.items[0].attempts).toBe(7);
        expect(result.current.data?.items).toHaveLength(100);
      });

      it("reads every page again from the start, once, when the beat finds the list has changed", async () => {
        vi.useFakeTimers();
        let all = payments(200);
        const { result } = await loaded(() => all, 4);

        // RW-0005 was paid and left the list: every payment after it has moved up a place.
        all = all.filter((p) => p.claimNo !== "RW-0005");
        await elapse(30_000);
        // The beat, then the four pages that it showed were read either side of a change.
        expect(authedGet).toHaveBeenCalledTimes(5);
        expect(result.current.data?.items.map((p) => p.claimNo)).not.toContain("RW-0005");
        expect(result.current.data?.items).toHaveLength(199);
        expect(result.current.data?.skewed).toBe(false);

        authedGet.mockClear();
        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(1);
      });

      it("does not ask while the tab is in the background", async () => {
        vi.useFakeTimers();
        await loaded(() => payments(100), 2);
        focusManager.setFocused(false);
        await elapse(2 * 60_000);
        expect(authedGet).not.toHaveBeenCalled();
      });

      it("leaves a read the person started alone: no beat is asked while one is on its way", async () => {
        vi.useFakeTimers();
        const { result } = await loaded(() => payments(120), 2);
        let release: () => void = () => {};
        const gate = new Promise<void>((resolve) => (release = resolve));
        authedGet.mockImplementationOnce(async () => {
          await gate;
          return pageOf(payments(120), 100, 50);
        });
        act(() => {
          void result.current.fetchNextPage();
        });
        await elapse(0);
        expect(authedGet).toHaveBeenCalledTimes(1);

        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(1);
        await act(async () => release());
        await elapse(0);
        expect(result.current.data?.items).toHaveLength(120);
      });

      it("stops once it is no longer shown", async () => {
        vi.useFakeTimers();
        const { unmount } = await loaded(() => payments(100), 2);
        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(1);
        unmount();
        await elapse(5 * 60_000);
        expect(authedGet).toHaveBeenCalledTimes(1);
      });

      it("says nothing of a beat that failed, and asks again on the next", async () => {
        vi.useFakeTimers();
        const { result } = await loaded(() => payments(100), 2);
        authedGet.mockRejectedValueOnce(new HttpError(PAYMENTS, 503, "{}"));
        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(1);
        expect(result.current.data?.items).toHaveLength(100);
        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(2);
      });
    });

    describe("when the beats fail", () => {
      const down = () => new HttpError(PAYMENTS, 503, "{}");

      /** Shown, loaded and quiet: two payments on screen, no beat asked for yet. */
      async function shown() {
        vi.useFakeTimers();
        const hook = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
        await elapse(0);
        expect(hook.result.current.isSuccess).toBe(true);
        expect(hook.result.current.pollError).toBeNull();
        authedGet.mockClear();
        return hook;
      }

      it("says nothing of one failed beat, and gives the failure once two in a row have failed", async () => {
        const { result } = await shown();
        const failure = down();
        authedGet.mockRejectedValue(failure);

        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(1);
        expect(result.current.pollError).toBeNull();

        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(2);
        expect(result.current.pollError).toBe(failure);
        // What is on screen stays, and the list itself has not failed: the beats say so, not the list.
        expect(result.current.isError).toBe(false);
        expect(result.current.data?.items).toHaveLength(2);
      });

      it("clears it on the next beat that succeeds", async () => {
        const { result } = await shown();
        authedGet.mockRejectedValue(down());
        await elapse(60_000);
        expect(result.current.pollError).not.toBeNull();

        authedGet.mockReset().mockResolvedValue(paymentList(payments(3), { total: 3 }));
        await elapse(30_000);
        expect(result.current.pollError).toBeNull();
        expect(result.current.data?.items).toHaveLength(3);
      });

      it("counts beats in a row: one that succeeds between two failures starts the count again", async () => {
        const { result } = await shown();
        authedGet
          .mockRejectedValueOnce(down())
          .mockResolvedValueOnce(paymentList(payments(2)))
          .mockRejectedValue(down());
        await elapse(90_000);
        expect(authedGet).toHaveBeenCalledTimes(3);
        expect(result.current.pollError).toBeNull();

        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(4);
        expect(result.current.pollError).not.toBeNull();
      });

      it("clears it when a read the person asked for succeeds, without waiting for the next beat", async () => {
        const { result } = await shown();
        authedGet.mockRejectedValue(down());
        await elapse(60_000);
        expect(result.current.pollError).not.toBeNull();

        authedGet.mockReset().mockResolvedValue(paymentList(payments(2)));
        await act(async () => {
          await result.current.refetch();
        });
        await elapse(0);
        expect(result.current.pollError).toBeNull();
      });

      it("does not count a beat that was not asked because a read was on its way", async () => {
        const { result } = await shown();
        authedGet.mockRejectedValue(down());
        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(1);

        // A read of the person's own is slow, and ends in a refusal (which is not read again): it clears nothing,
        // and the beat that comes while it is on its way asks nothing, so it counts as neither a failure nor a
        // success.
        let release: () => void = () => {};
        const gate = new Promise<void>((resolve) => (release = resolve));
        authedGet.mockReset().mockImplementationOnce(async () => {
          await gate;
          throw new HttpError(PAYMENTS, 403, "{}");
        });
        act(() => {
          void result.current.refetch();
        });
        await elapse(0);
        await elapse(30_000);
        expect(authedGet).toHaveBeenCalledTimes(1);
        await act(async () => release());
        await elapse(0);

        authedGet.mockRejectedValue(down());
        await elapse(30_000);
        expect(result.current.pollError).not.toBeNull();
      });

      it("starts the count again for another list", async () => {
        vi.useFakeTimers();
        const { result, rerender } = renderHook(({ status }) => usePayments(status), {
          initialProps: { status: undefined as RewardsPaymentStatus | undefined },
          wrapper: providerFor(newClient()),
        });
        await elapse(0);
        authedGet.mockRejectedValue(down());
        await elapse(60_000);
        expect(result.current.pollError).not.toBeNull();

        authedGet.mockReset().mockResolvedValue(paymentList(payments(1)));
        rerender({ status: "FAILED" });
        await elapse(0);
        expect(result.current.isSuccess).toBe(true);
        expect(result.current.pollError).toBeNull();
      });
    });

    it("stops asking once it is no longer shown", async () => {
      vi.useFakeTimers();
      const { unmount } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
      await elapse(30_000);
      expect(authedGet).toHaveBeenCalledTimes(2);

      unmount();
      await elapse(5 * 60_000);
      expect(authedGet).toHaveBeenCalledTimes(2);
    });

    it("does not ask while the tab is in the background, and asks on the next beat after it is back", async () => {
      vi.useFakeTimers();
      renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
      await elapse(0);
      expect(authedGet).toHaveBeenCalledTimes(1);

      focusManager.setFocused(false);
      await elapse(2 * 60_000);
      expect(authedGet).toHaveBeenCalledTimes(1);

      focusManager.setFocused(true);
      await elapse(30_000);
      expect(authedGet).toHaveBeenCalledTimes(2);
    });
  });

  it("asks again on mount for payments an approval marked stale while no page showed them", async () => {
    const client = newClient();
    const first = renderHook(() => usePayments(), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    // An approval on another page invalidates the prefix; nothing watches the list, so it is only marked stale.
    authedGet.mockResolvedValue(paymentList(payments(3), { total: 3 }));
    await act(() => client.invalidateQueries({ queryKey: ["rewards", "user-1", "admin", "payments"] }));
    expect(authedGet).toHaveBeenCalledTimes(1);

    const second = renderHook(() => usePayments(), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(second.result.current.data?.items).toHaveLength(3));
    second.unmount();
  });

  it("does not retry a refusal", async () => {
    authedGet.mockRejectedValue(new HttpError(PAYMENTS, 403, "{}"));
    const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("asks nothing before the identity is known, and shows loading meanwhile", async () => {
    env.sub = { status: "loading" };
    const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);
  });

  it("shows a failed identity as its error, and refetch retries the identity", async () => {
    env.sub = { status: "error", message: "Signed in, but the identity token has no `sub` claim." };
    const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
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
    const { result } = renderHook(() => usePayments(), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });
});

describe("useTreasury", () => {
  beforeEach(() => {
    authedGet.mockReset().mockResolvedValue(treasury());
  });

  it("asks GET /admin/treasury with the access token", async () => {
    const { result } = renderHook(() => useTreasury(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
    expect(authedGet).toHaveBeenCalledWith(TREASURY, "access-token");
    expect(result.current.data).toEqual(treasury());
  });

  it("is cached under the admin treasury key, per subject", async () => {
    const client = newClient();
    const { result } = renderHook(() => useTreasury(), { wrapper: providerFor(client) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryCache().find({ queryKey: ["rewards", "user-1", "admin", "treasury"] })).toBeDefined();
  });

  it("asks nothing while it is switched off", async () => {
    const { result } = renderHook(() => useTreasury(false), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });

  it("keeps an answer for a minute, then asks again on the next mount", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const client = newClient();
    const first = renderHook(() => useTreasury(), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    vi.setSystemTime(Date.now() + 59_000);
    const second = renderHook(() => useTreasury(), { wrapper: providerFor(client) });
    await settle();
    expect(authedGet).toHaveBeenCalledTimes(1);
    second.unmount();

    vi.setSystemTime(Date.now() + 2_000);
    const third = renderHook(() => useTreasury(), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    third.unmount();
  });

  describe("when it is given a beat", () => {
    it("asks again on every beat while it is shown, and stops once it is not", async () => {
      vi.useFakeTimers();
      const { unmount } = renderHook(() => useTreasury(true, 30_000), { wrapper: providerFor(newClient()) });
      await elapse(0);
      expect(authedGet).toHaveBeenCalledTimes(1);

      await elapse(30_000);
      expect(authedGet).toHaveBeenCalledTimes(2);
      await elapse(30_000);
      expect(authedGet).toHaveBeenCalledTimes(3);

      unmount();
      await elapse(5 * 60_000);
      expect(authedGet).toHaveBeenCalledTimes(3);
    });

    it("does not ask while the tab is in the background", async () => {
      vi.useFakeTimers();
      renderHook(() => useTreasury(true, 30_000), { wrapper: providerFor(newClient()) });
      await elapse(0);
      focusManager.setFocused(false);
      await elapse(2 * 60_000);
      expect(authedGet).toHaveBeenCalledTimes(1);
    });

    it("asks nothing on a beat while it is switched off", async () => {
      vi.useFakeTimers();
      renderHook(() => useTreasury(false, 30_000), { wrapper: providerFor(newClient()) });
      await elapse(2 * 60_000);
      expect(authedGet).not.toHaveBeenCalled();
    });
  });

  it("asks only when it is mounted, never on a beat, unless it is given one (the banner on Approvals)", async () => {
    vi.useFakeTimers();
    renderHook(() => useTreasury(), { wrapper: providerFor(newClient()) });
    await elapse(0);
    expect(authedGet).toHaveBeenCalledTimes(1);
    await elapse(5 * 60_000);
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("does not retry a refusal, and shows it as the query's error", async () => {
    authedGet.mockReset().mockRejectedValue(new HttpError(TREASURY, 403, "{}"));
    const { result } = renderHook(() => useTreasury(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("asks nothing before the identity is known", async () => {
    env.sub = { status: "loading" };
    const { result } = renderHook(() => useTreasury(), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);
  });
});

describe("useRetryPayment", () => {
  const PAYMENTS_KEY = ["rewards", "user-1", "admin", "payments", "open"];
  const FAILED_KEY = ["rewards", "user-1", "admin", "payments", "FAILED"];
  const TREASURY_KEY = ["rewards", "user-1", "admin", "treasury"];
  const CLAIM_KEY = ["rewards", "user-1", "approvals", "claim", "RW-0012"];
  const OTHER_CLAIM_KEY = ["rewards", "user-1", "approvals", "claim", "RW-0099"];
  const MINE_KEY = ["rewards", "user-1", "approvals", "mine", "", ""];
  const WAITING_KEY = ["rewards", "user-1", "approvals", "waiting", "", ""];
  const DECIDED_KEY = ["rewards", "user-1", "approvals", "decided", "", ""];
  const WALLETS_KEY = ["rewards", "user-1", "wallets"];

  const paid = adminPayment({ status: "PAID", failureCode: null, paidAt: "2026-12-04T11:00:00Z", failedSince: null });

  /** A client with everything cached and fresh for a minute, so only an invalidation can make a key stale. */
  function seededClient(): QueryClient {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
    for (const key of [
      PAYMENTS_KEY,
      FAILED_KEY,
      TREASURY_KEY,
      CLAIM_KEY,
      OTHER_CLAIM_KEY,
      MINE_KEY,
      WAITING_KEY,
      DECIDED_KEY,
      WALLETS_KEY,
    ]) {
      client.setQueryData(key, {});
    }
    return client;
  }

  const isStale = (client: QueryClient, key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated === true;

  /** What a Retry marks stale: the payments, the treasury, the claim's detail and Decided by Me's payment lines. */
  const MARKED = [PAYMENTS_KEY, FAILED_KEY, TREASURY_KEY, CLAIM_KEY, DECIDED_KEY];

  const refusal = (status: number, errorCode?: string, message = "words the server chose") =>
    new HttpError(RETRY, status, JSON.stringify({ message, errorCode }));

  const retry = async (client: QueryClient) => {
    const { result } = renderHook(() => useRetryPayment(), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync("RW-0012").catch(() => undefined);
    });
    // The hook's own state is told a moment after the promise settles.
    await waitFor(() => expect(result.current.isSuccess || result.current.isError).toBe(true));
    return result;
  };

  beforeEach(() => {
    authedPost.mockReset().mockResolvedValue(paid);
  });

  it("POSTs an empty body to the claim's retry, with the access token, and gives the payment back", async () => {
    const { result } = renderHook(() => useRetryPayment(), { wrapper: providerFor(seededClient()) });
    let answer: unknown;
    await act(async () => {
      answer = await result.current.mutateAsync("RW-0012");
    });
    expect(authedPost).toHaveBeenCalledTimes(1);
    expect(authedPost).toHaveBeenCalledWith(RETRY, "access-token", {});
    expect(answer).toBe(paid);
  });

  it("encodes the claim number in the address", async () => {
    const { result } = renderHook(() => useRetryPayment(), { wrapper: providerFor(seededClient()) });
    await act(async () => {
      await result.current.mutateAsync("RW 0012/x");
    });
    expect(authedPost.mock.calls[0][0]).toBe(`${PAYMENTS}/RW%200012%2Fx/retry`);
  });

  it("marks the payments, the treasury, the claim and Decided by Me stale when the payment was paid", async () => {
    const client = seededClient();
    await retry(client);
    for (const key of MARKED) expect(isStale(client, key)).toBe(true);
  });

  it("marks the same keys stale when the payment failed again, which is an answer, not a refusal", async () => {
    authedPost.mockResolvedValue(adminPayment({ attempts: 3 }));
    const client = seededClient();
    await retry(client);
    for (const key of MARKED) expect(isStale(client, key)).toBe(true);
  });

  it.each([
    ["payment_in_progress", "This payment is being sent. Try again in a minute."],
    ["already_paid", "This payment was already paid."],
  ])("settles the same way on a 409 %s: the same keys are marked stale", async (code, message) => {
    authedPost.mockRejectedValue(refusal(409, code, message));
    const client = seededClient();
    const result = await retry(client);
    expect(result.current.isError).toBe(true);
    for (const key of MARKED) expect(isStale(client, key)).toBe(true);
  });

  it("marks them stale on any other failure too, since coins may have moved before the answer was lost", async () => {
    authedPost.mockRejectedValue(new Error("Failed to fetch"));
    const client = seededClient();
    await retry(client);
    for (const key of MARKED) expect(isStale(client, key)).toBe(true);
  });

  it("leaves what a retry does not touch alone: a payment never moves a claim between the approval queues", async () => {
    const client = seededClient();
    await retry(client);
    for (const key of [OTHER_CLAIM_KEY, MINE_KEY, WAITING_KEY, WALLETS_KEY]) expect(isStale(client, key)).toBe(false);
  });

  it("keeps the failure as the mutation's error, for the page to word", async () => {
    const failure = refusal(409, "payment_in_progress");
    authedPost.mockRejectedValue(failure);
    const result = await retry(seededClient());
    expect(result.current.error).toBe(failure);
  });

  it("never retries by itself", async () => {
    authedPost.mockRejectedValue(refusal(500));
    await retry(seededClient());
    expect(authedPost).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a missing token", () => new Error("No access_token available from Asgardeo")],
    ["an Asgardeo exception that is no Error", () => ({ name: "AsgardeoAuthException" })],
    ["a refresh that could not reach the identity provider", () => new TypeError("Failed to fetch")],
  ])("sends nothing when the access token could not be had (%s), and that is no lost answer", async (_n, failure) => {
    token.get.mockRejectedValue(failure());
    const result = await retry(seededClient());
    expect(authedPost).not.toHaveBeenCalled();
    expect(result.current.error).toBeInstanceOf(RequestNotSentError);
    expect(isLostAnswer(result.current.error)).toBe(false);
  });

  it("asks for the payments on screen again, and settles only once they are in", async () => {
    const client = newClient();
    const list = renderHook(() => usePayments(), { wrapper: providerFor(client) });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    const release = hold(paymentList([paid]));

    const mutation = renderHook(() => useRetryPayment(), { wrapper: providerFor(client) });
    let settled = false;
    act(() => {
      void mutation.result.current.mutateAsync("RW-0012").then(() => (settled = true));
    });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    expect(authedPost).toHaveBeenCalledTimes(1);
    expect(settled).toBe(false);

    release();
    await waitFor(() => expect(settled).toBe(true));
    expect(list.result.current.data?.items.map((p) => p.status)).toEqual(["PAID"]);
  });
});
