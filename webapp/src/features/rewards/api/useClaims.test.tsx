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
import { claim, claimCounts, claimList, claimSummary } from "../testing/fixtures";
import type { RewardsClaimList, RewardsClaimStatus, RewardsClaimSummary } from "./rewardsTypes";

const authedGet = vi.fn();
const env = vi.hoisted(() => ({
  retryIdentity: vi.fn(),
  flag: true,
  sub: { status: "ready", sub: "user-1" } as
    | { status: "loading" }
    | { status: "ready"; sub: string }
    | { status: "error"; message: string },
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
    claims: "https://rewards.example/v1/claims",
    claim: (claimNo: string) => `https://rewards.example/v1/claims/${encodeURIComponent(claimNo)}`,
  },
}));

const { HttpError } = await import("@api/http");
const { CLAIMS_PAGE_SIZE, useClaim, useClaims } = await import("./useClaims");

const CLAIMS = "https://rewards.example/v1/claims";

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

/** `count` waiting claims, numbered from `first`. */
function claims(count: number, first = 1): RewardsClaimSummary[] {
  return Array.from({ length: count }, (_, i) =>
    claimSummary({ claimNo: `RW-${String(first + i).padStart(4, "0")}` }),
  );
}

/** Answers the next request with `answer` only once the returned function is called. */
function hold(answer: RewardsClaimList): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  authedGet.mockImplementationOnce(async () => {
    await gate;
    return answer;
  });
  return release;
}

/** What the backend answers for `offset` of `all` claims, a page at a time. */
function pageOf(all: readonly RewardsClaimSummary[], offset: number, limit: number): RewardsClaimList {
  return { items: all.slice(offset, offset + limit), total: all.length, counts: claimCounts({ WAITING: all.length }) };
}

beforeEach(() => {
  authedGet.mockReset().mockResolvedValue(claimList(claims(2)));
  env.retryIdentity.mockReset();
  env.flag = true;
  env.sub = { status: "ready", sub: "user-1" };
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useClaims", () => {
  it("asks GET /claims for the first fifty, with the access token", async () => {
    const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(CLAIMS_PAGE_SIZE).toBe(50);
    expect(authedGet).toHaveBeenCalledTimes(1);
    expect(authedGet).toHaveBeenCalledWith(`${CLAIMS}?limit=50&offset=0`, "access-token");
  });

  it("asks for one state, in the backend's upper case", async () => {
    const { result } = renderHook(() => useClaims("REJECTED"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(`${CLAIMS}?status=REJECTED&limit=50&offset=0`, "access-token");
  });

  it("gives the claims, the total and the counts", async () => {
    const list = claimList(claims(2), { total: 2, counts: claimCounts({ WAITING: 2, APPROVED: 3, REJECTED: 1 }) });
    authedGet.mockResolvedValue(list);
    const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ items: list.items, total: 2, counts: list.counts, skewed: false });
  });

  it("is cached per subject and state", async () => {
    const client = newClient();
    const all = renderHook(() => useClaims(), { wrapper: providerFor(client) });
    const waiting = renderHook(() => useClaims("WAITING"), { wrapper: providerFor(client) });
    await waitFor(() => expect(all.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(waiting.result.current.isSuccess).toBe(true));
    expect(client.getQueryCache().find({ queryKey: ["rewards", "user-1", "claims", "all"] })).toBeDefined();
    expect(client.getQueryCache().find({ queryKey: ["rewards", "user-1", "claims", "WAITING"] })).toBeDefined();
    expect(authedGet).toHaveBeenCalledTimes(2);
  });

  it("asks for the next page at the offset of the claims it already has", async () => {
    const all = claims(120);
    authedGet.mockImplementation(async (url: string) => {
      const params = new URLSearchParams(url.split("?")[1]);
      return pageOf(all, Number(params.get("offset")), Number(params.get("limit")));
    });
    const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.items).toHaveLength(50);
    expect(result.current.hasNextPage).toBe(true);

    await act(async () => {
      await result.current.fetchNextPage();
    });
    expect(authedGet).toHaveBeenLastCalledWith(`${CLAIMS}?limit=50&offset=50`, "access-token");
    await waitFor(() => expect(result.current.data?.items).toHaveLength(100));
    expect(result.current.data?.items[50].claimNo).toBe("RW-0051");

    await act(async () => {
      await result.current.fetchNextPage();
    });
    expect(authedGet).toHaveBeenLastCalledWith(`${CLAIMS}?limit=50&offset=100`, "access-token");
    await waitFor(() => expect(result.current.data?.items).toHaveLength(120));
    expect(result.current.hasNextPage).toBe(false);
  });

  it("starts another state at offset 0, not on from where the first one had got to", async () => {
    const all = claims(120);
    authedGet.mockImplementation(async (url: string) => {
      const params = new URLSearchParams(url.split("?")[1]);
      return pageOf(all, Number(params.get("offset")), Number(params.get("limit")));
    });
    const { result, rerender } = renderHook(({ status }) => useClaims(status), {
      initialProps: { status: undefined as RewardsClaimStatus | undefined },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(100));

    rerender({ status: "WAITING" });
    await waitFor(() =>
      expect(authedGet).toHaveBeenLastCalledWith(`${CLAIMS}?status=WAITING&limit=50&offset=0`, "access-token"),
    );
    expect(authedGet.mock.calls.filter(([url]) => String(url).includes("status=WAITING"))).toHaveLength(1);
  });

  it("keeps the previous state's claims, marked as a placeholder, while another state loads", async () => {
    authedGet.mockResolvedValueOnce(claimList(claims(2)));
    const { result, rerender } = renderHook(({ status }) => useClaims(status), {
      initialProps: { status: undefined as RewardsClaimStatus | undefined },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(2));
    const release = hold(claimList([claimSummary({ claimNo: "RW-0500" })]));

    rerender({ status: "WAITING" });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data?.items.map((c) => c.claimNo)).toEqual(["RW-0001", "RW-0002"]);

    release();
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
    expect(result.current.data?.items.map((c) => c.claimNo)).toEqual(["RW-0500"]);
  });

  it("never shows one account's claims as the placeholder while another account's load", async () => {
    authedGet.mockResolvedValueOnce(claimList(claims(2)));
    const { result, rerender } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(2));
    const release = hold(claimList([claimSummary({ claimNo: "RW-0500" })]));

    env.sub = { status: "ready", sub: "user-2" };
    rerender();
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPlaceholderData).toBe(false);
    expect(result.current.isPending).toBe(true);

    release();
    await waitFor(() => expect(result.current.data?.items.map((c) => c.claimNo)).toEqual(["RW-0500"]));
  });

  it("keeps the state filter on every page", async () => {
    const all = claims(60);
    authedGet.mockImplementation(async (url: string) => {
      const params = new URLSearchParams(url.split("?")[1]);
      return pageOf(all, Number(params.get("offset")), Number(params.get("limit")));
    });
    const { result } = renderHook(() => useClaims("WAITING"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    expect(authedGet).toHaveBeenLastCalledWith(`${CLAIMS}?status=WAITING&limit=50&offset=50`, "access-token");
  });

  it("has no next page when every claim is already here", async () => {
    authedGet.mockResolvedValue(pageOf(claims(50), 0, 50));
    const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(false);
  });

  it("stops at an empty page, however large the total says it is", async () => {
    authedGet.mockResolvedValue({ items: [], total: 90, counts: claimCounts({ WAITING: 90 }) });
    const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(false);
  });

  it("shows a claim once when two pages hold it and nothing in the totals says the list changed", async () => {
    // A claim was sent and another left the state in between, so the totals agree and the next offset is off by one.
    const first = claims(50);
    const shifted = [claimSummary({ claimNo: "RW-0099" }), ...first, ...claims(9, 51)];
    authedGet
      .mockResolvedValueOnce({ items: first, total: 59, counts: claimCounts({ WAITING: 59 }) })
      .mockResolvedValueOnce({ items: shifted.slice(50), total: 59, counts: claimCounts({ WAITING: 59 }) });
    const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(59));
    const numbers = result.current.data?.items.map((c) => c.claimNo) ?? [];
    // The repeat of RW-0050 is dropped, not shown twice.
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  describe("when a claim comes on two pages", () => {
    const WAITING_AT = "2027-03-03T09:00:00Z";
    const DECIDED_AT = "2027-03-04T09:00:00Z";
    const decision = { outcome: "APPROVED", reason: null, byName: "Nimal Perera", at: DECIDED_AT } as const;
    const waitingCopy = claimSummary({ claimNo: "RW-0050", updatedAt: WAITING_AT });
    const approvedCopy = claimSummary({
      claimNo: "RW-0050",
      status: "APPROVED",
      decision,
      updatedAt: DECIDED_AT,
    });

    /** Loads a first page ending in `onFirst` and a second page starting with `onSecond`. */
    async function loadBoth(onFirst: RewardsClaimSummary, onSecond: RewardsClaimSummary) {
      const first = [...claims(49), onFirst];
      authedGet
        .mockResolvedValueOnce({ items: first, total: 59, counts: claimCounts({ WAITING: 59 }) })
        .mockResolvedValueOnce({
          items: [onSecond, ...claims(9, 51)],
          total: 59,
          counts: claimCounts({ WAITING: 59 }),
        });
      const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(59));
      return result.current.data?.items ?? [];
    }

    it("shows the newer copy, which the later page has read, where the claim first stood", async () => {
      const items = await loadBoth(waitingCopy, approvedCopy);
      expect(items[49]).toEqual(approvedCopy);
      expect(items.filter((c) => c.claimNo === "RW-0050")).toHaveLength(1);
    });

    it("keeps the first copy when the later page holds an older one", async () => {
      const items = await loadBoth(approvedCopy, waitingCopy);
      expect(items[49]).toEqual(approvedCopy);
    });
  });

  describe("when the list changes between two pages", () => {
    /** Serves `server.all` a page at a time, as the backend does. */
    function serve(server: { all: RewardsClaimSummary[] }) {
      authedGet.mockImplementation(async (url: string) => {
        const params = new URLSearchParams(url.split("?")[1]);
        return pageOf(server.all, Number(params.get("offset")), Number(params.get("limit")));
      });
    }
    const numbersOf = (view: { items: readonly RewardsClaimSummary[] } | undefined) =>
      view?.items.map((c) => c.claimNo) ?? [];

    it("reads the pages again from the start, so a claim on the page boundary is not skipped", async () => {
      const server = { all: claims(51) };
      serve(server);
      const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
      expect(result.current.hasNextPage).toBe(true);

      // RW-0005 is decided and leaves the state: every claim after it moves up one place, RW-0051 onto the first page.
      server.all = server.all.filter((c) => c.claimNo !== "RW-0005");
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(numbersOf(result.current.data)).toContain("RW-0051"));
      expect(numbersOf(result.current.data)).not.toContain("RW-0005");
      expect(result.current.data?.items).toHaveLength(50);
      expect(result.current.hasNextPage).toBe(false);
    });

    it("reads the pages again when a claim was sent meanwhile, and shows each claim once", async () => {
      const server = { all: claims(51) };
      serve(server);
      const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));

      server.all = [claimSummary({ claimNo: "RW-0099" }), ...server.all];
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(52));
      const numbers = numbersOf(result.current.data);
      expect(numbers[0]).toBe("RW-0099");
      expect(new Set(numbers).size).toBe(52);
    });

    it("reads nothing again when the pages agree", async () => {
      serve({ all: claims(60) });
      const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(60));
      await settle();
      expect(authedGet).toHaveBeenCalledTimes(2);
    });

    it("reads them again once only: a refused read is left to Retry, not asked again by itself", async () => {
      const server = { all: claims(51) };
      serve(server);
      const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
      await waitFor(() => expect(result.current.data?.items).toHaveLength(50));

      // The second page answers, and shows the list changed; the read from the start that follows is refused.
      server.all = server.all.filter((c) => c.claimNo !== "RW-0005");
      authedGet.mockImplementationOnce(async () => pageOf(server.all, 50, 50));
      authedGet.mockRejectedValueOnce(new HttpError(CLAIMS, 403, "{}"));
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(result.current.isError).toBe(true));
      await settle();
      expect(authedGet).toHaveBeenCalledTimes(3);
    });
  });

  it("shows the counts and total of the newest read", async () => {
    const all = claims(60);
    let counts = claimCounts({ WAITING: 60 });
    authedGet.mockImplementation(async (url: string) => {
      const params = new URLSearchParams(url.split("?")[1]);
      return { ...pageOf(all, Number(params.get("offset")), Number(params.get("limit"))), counts };
    });
    const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.data?.counts).toEqual(claimCounts({ WAITING: 60 })));
    counts = claimCounts({ WAITING: 59, APPROVED: 1 });
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.counts).toEqual(claimCounts({ WAITING: 59, APPROVED: 1 })));
  });

  it("keeps an answer for 30 seconds, then asks again on the next mount", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const client = newClient();
    const first = renderHook(() => useClaims(), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();
    expect(authedGet).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 29_000);
    const second = renderHook(() => useClaims(), { wrapper: providerFor(client) });
    await settle();
    expect(authedGet).toHaveBeenCalledTimes(1);
    second.unmount();

    vi.setSystemTime(Date.now() + 2_000);
    const third = renderHook(() => useClaims(), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    third.unmount();
  });

  it("asks again on mount for claims invalidated while no page showed them, whatever the app's defaults", async () => {
    const client = newClient();
    const first = renderHook(() => useClaims(), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    // A claim is sent on another page: nothing watches the list, so the invalidation only marks it stale.
    authedGet.mockResolvedValue(claimList(claims(3), { total: 3 }));
    await act(() => client.invalidateQueries({ queryKey: ["rewards", "user-1", "claims"] }));
    expect(authedGet).toHaveBeenCalledTimes(1);

    const second = renderHook(() => useClaims(), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(second.result.current.data?.items).toHaveLength(3));
    second.unmount();
  });

  it("does not retry a refusal", async () => {
    authedGet.mockRejectedValue(new HttpError(CLAIMS, 403, "{}"));
    const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("asks nothing before the identity is known, and shows loading meanwhile", async () => {
    env.sub = { status: "loading" };
    const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);
  });

  it("shows a failed identity as its error, and refetch retries the identity", async () => {
    env.sub = { status: "error", message: "Signed in, but the identity token has no `sub` claim." };
    const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isError).toBe(true);
    expect(result.current.error?.message).toMatch(/no `sub` claim/);
    await act(async () => {
      await result.current.refetch();
    });
    expect(env.retryIdentity).toHaveBeenCalledTimes(1);
  });

  it("asks nothing while the preview flag is off", async () => {
    env.flag = false;
    const { result } = renderHook(() => useClaims(), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });
});

describe("useClaim", () => {
  const whole = claim({ claimNo: "RW-0012" });

  beforeEach(() => {
    authedGet.mockReset().mockResolvedValue(whole);
  });

  it("asks GET /claims/{claimNo} with the access token", async () => {
    const { result } = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(`${CLAIMS}/RW-0012`, "access-token");
    expect(result.current.data).toEqual(whole);
  });

  it("is cached per subject and claim number", async () => {
    const client = newClient();
    const { result } = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(client) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryCache().find({ queryKey: ["rewards", "user-1", "claim", "RW-0012"] })).toBeDefined();
  });

  it.each([undefined, "", "RW-12", "rw-0012", "RW-0012/withdrawal", "../users/me", "RW-0012 "])(
    "asks nothing for %j, which is not a claim number",
    async (claimNo) => {
      const { result } = renderHook(() => useClaim(claimNo), { wrapper: providerFor(newClient()) });
      await settle();
      expect(authedGet).not.toHaveBeenCalled();
      expect(result.current.fetchStatus).toBe("idle");
    },
  );

  it("asks for a claim number of more than four digits", async () => {
    const { result } = renderHook(() => useClaim("RW-123456"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(`${CLAIMS}/RW-123456`, "access-token");
  });

  it("asks for the new claim when the number changes", async () => {
    const { result, rerender } = renderHook(({ no }) => useClaim(no), {
      initialProps: { no: "RW-0012" },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    rerender({ no: "RW-0013" });
    await waitFor(() => expect(authedGet).toHaveBeenLastCalledWith(`${CLAIMS}/RW-0013`, "access-token"));
  });

  it("keeps an answer for 30 seconds, then asks again on the next mount", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const client = newClient();
    const first = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    vi.setSystemTime(Date.now() + 29_000);
    const second = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(client) });
    await settle();
    expect(authedGet).toHaveBeenCalledTimes(1);
    second.unmount();

    vi.setSystemTime(Date.now() + 2_000);
    const third = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    third.unmount();
  });

  it("asks again on mount for a claim invalidated while no drawer showed it, whatever the app's defaults", async () => {
    const client = newClient();
    const first = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    const decided = claim({ claimNo: "RW-0012", status: "APPROVED" });
    authedGet.mockResolvedValue(decided);
    await act(() => client.invalidateQueries({ queryKey: ["rewards", "user-1", "claim", "RW-0012"] }));
    expect(authedGet).toHaveBeenCalledTimes(1);

    const second = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(second.result.current.data?.status).toBe("APPROVED"));
    second.unmount();
  });

  it("asks again every ten minutes while it is shown, as the signed file links it carries last fifteen", async () => {
    vi.useFakeTimers();
    const { unmount } = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(newClient()) });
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
    const { result } = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(newClient()) });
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

  describe("and the list behind it", () => {
    /** The list as the backend answers it, and the claim on its own, both in `status`. */
    function serve(status: RewardsClaimStatus) {
      authedGet.mockImplementation(async (url: string) =>
        url.startsWith(`${CLAIMS}?`)
          ? claimList([claimSummary({ claimNo: "RW-0012", status })])
          : claim({ claimNo: "RW-0012", status }),
      );
    }
    const listAsks = () => authedGet.mock.calls.filter(([url]) => String(url).startsWith(`${CLAIMS}?`)).length;

    /** My Claims with the list loaded and the claim waiting in it; the claim opens when `open` is set. */
    async function listThenClaim() {
      serve("WAITING");
      const view = renderHook(({ open }) => ({ list: useClaims(), claim: useClaim(open ? "RW-0012" : undefined) }), {
        initialProps: { open: false },
        wrapper: providerFor(newClient()),
      });
      await waitFor(() => expect(view.result.current.list.data?.items[0]?.status).toBe("WAITING"));
      return view;
    }

    it("asks for the list again when the claim has been decided since the list was read", async () => {
      const { result, rerender } = await listThenClaim();
      serve("APPROVED");
      rerender({ open: true });
      await waitFor(() => expect(result.current.claim.data?.status).toBe("APPROVED"));
      await waitFor(() => expect(result.current.list.data?.items[0]?.status).toBe("APPROVED"));
      expect(result.current.list.data?.counts).toEqual(claimCounts({ APPROVED: 1 }));
      expect(listAsks()).toBe(2);
    });

    it("asks for the list again when the claim, read first, is further on than a list that comes after it", async () => {
      // A claim's own address opens the list and the claim together. The list answers later, from before the decision.
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      let listAsks = 0;
      authedGet.mockImplementation(async (url: string) => {
        if (!url.startsWith(`${CLAIMS}?`)) return claim({ claimNo: "RW-0012", status: "APPROVED" });
        if (listAsks++ === 0) {
          await gate;
          return claimList([claimSummary({ claimNo: "RW-0012", status: "WAITING" })]);
        }
        return claimList([claimSummary({ claimNo: "RW-0012", status: "APPROVED" })]);
      });
      const { result } = renderHook(() => ({ list: useClaims(), claim: useClaim("RW-0012") }), {
        wrapper: providerFor(newClient()),
      });
      await waitFor(() => expect(result.current.claim.data?.status).toBe("APPROVED"));
      expect(result.current.list.data).toBeUndefined();

      release();
      await waitFor(() => expect(result.current.list.data?.items[0]?.status).toBe("APPROVED"));
      expect(result.current.list.data?.counts).toEqual(claimCounts({ APPROVED: 1 }));
      expect(listAsks).toBe(2);
    });

    it("leaves a list that comes after the claim alone when they agree", async () => {
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      authedGet.mockImplementation(async (url: string) => {
        if (!url.startsWith(`${CLAIMS}?`)) return claim({ claimNo: "RW-0012", status: "WAITING" });
        await gate;
        return claimList([claimSummary({ claimNo: "RW-0012", status: "WAITING" })]);
      });
      const { result } = renderHook(() => ({ list: useClaims(), claim: useClaim("RW-0012") }), {
        wrapper: providerFor(newClient()),
      });
      await waitFor(() => expect(result.current.claim.data?.status).toBe("WAITING"));
      release();
      await waitFor(() => expect(result.current.list.data?.items[0]?.status).toBe("WAITING"));
      await settle();
      expect(listAsks()).toBe(1);
      expect(authedGet).toHaveBeenCalledTimes(2);
    });

    it("does not ask for the list again for a claim that is no longer open, whatever it said when it was", async () => {
      serve("WAITING");
      const { result, rerender } = renderHook(
        ({ open }) => ({ list: useClaims(), claim: useClaim(open ? "RW-0012" : undefined) }),
        { initialProps: { open: true }, wrapper: providerFor(newClient()) },
      );
      await waitFor(() => expect(result.current.list.data?.items[0]?.status).toBe("WAITING"));
      await waitFor(() => expect(result.current.claim.data?.status).toBe("WAITING"));
      // The drawer closes, and a later read of the list finds the claim decided: the claim is not on screen to disagree.
      rerender({ open: false });
      serve("APPROVED");
      await act(async () => {
        await result.current.list.refetch();
      });
      await waitFor(() => expect(result.current.list.data?.items[0]?.status).toBe("APPROVED"));
      await settle();
      expect(listAsks()).toBe(2);
    });

    it("leaves the list alone when the claim stands where the list has it", async () => {
      const { result, rerender } = await listThenClaim();
      rerender({ open: true });
      await waitFor(() => expect(result.current.claim.data?.status).toBe("WAITING"));
      await settle();
      expect(listAsks()).toBe(1);
    });
  });

  it("does not retry a claim that is not there", async () => {
    authedGet.mockRejectedValue(new HttpError(`${CLAIMS}/RW-0099`, 404, "{}"));
    const { result } = renderHook(() => useClaim("RW-0099"), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("asks nothing before the identity is known, and shows loading meanwhile", async () => {
    env.sub = { status: "loading" };
    const { result } = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);
  });

  it("shows a failed identity as its error, and refetch retries the identity", async () => {
    env.sub = { status: "error", message: "Signed in, but the identity token has no `sub` claim." };
    const { result } = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(newClient()) });
    await settle();
    expect(result.current.isError).toBe(true);
    await act(async () => {
      await result.current.refetch();
    });
    expect(env.retryIdentity).toHaveBeenCalledTimes(1);
  });

  it("asks nothing while the preview flag is off", async () => {
    env.flag = false;
    const { result } = renderHook(() => useClaim("RW-0012"), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });
});
