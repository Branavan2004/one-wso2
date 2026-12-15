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
import { adminCatalog, auditEntry, auditList } from "@features/rewards/testing/fixtures";
import type { RewardsAuditEntry } from "@features/rewards/api/rewardsTypes";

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
    adminCatalog: "https://rewards.example/v1/admin/catalog",
    adminCatalogAudit: "https://rewards.example/v1/admin/catalog/audit",
  },
}));

const { HttpError } = await import("@api/http");
const { AUDIT_PAGE_SIZE, useAdminCatalog, useCatalogAudit } = await import("./useAdminCatalog");

const TREE = "https://rewards.example/v1/admin/catalog";
const AUDIT = `${TREE}/audit`;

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

/** `count` changes, newest first, numbered down from `newest`. */
function entries(count: number, newest = 200): RewardsAuditEntry[] {
  return Array.from({ length: count }, (_, i) => auditEntry({ id: newest - i }));
}

/** Answers every audit request from `all`, as the backend pages it. */
function serve(all: readonly RewardsAuditEntry[]) {
  authedGet.mockImplementation(async (url: string) => {
    const params = new URLSearchParams(url.split("?")[1]);
    const offset = Number(params.get("offset"));
    return auditList(all.slice(offset, offset + Number(params.get("limit"))), { total: all.length });
  });
}

beforeEach(() => {
  authedGet.mockReset().mockResolvedValue(adminCatalog());
  env.retryIdentity.mockReset();
  env.flag = true;
  env.sub = { status: "ready", sub: "user-1" };
});

afterEach(() => {
  vi.useRealTimers();
  focusManager.setFocused(undefined);
});

/** The person leaves the tab and comes back: what the browser's visibility change tells the query client. */
const comeBack = () =>
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

describe("useAdminCatalog", () => {
  it("reads GET /admin/catalog with the access token", async () => {
    const { result } = renderHook(() => useAdminCatalog(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
    expect(authedGet).toHaveBeenCalledWith(TREE, "access-token");
    expect(result.current.data).toEqual(adminCatalog());
  });

  it("is cached under the admin catalog key, for the signed-in subject", async () => {
    const client = newClient();
    const { result } = renderHook(() => useAdminCatalog(), { wrapper: providerFor(client) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const key = ["rewards", "user-1", "admin", "catalog"];
    expect(client.getQueryCache().find({ queryKey: key, exact: true })).toBeDefined();
  });

  it("keeps an answer for 30 seconds, then asks again on the next mount", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const client = newClient();
    const first = renderHook(() => useAdminCatalog(), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    vi.setSystemTime(Date.now() + 29_000);
    const second = renderHook(() => useAdminCatalog(), { wrapper: providerFor(client) });
    await settle();
    expect(authedGet).toHaveBeenCalledTimes(1);
    second.unmount();

    vi.setSystemTime(Date.now() + 2_000);
    const third = renderHook(() => useAdminCatalog(), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    third.unmount();
  });

  it("asks again on mount for a tree a write invalidated while no page showed it", async () => {
    const client = newClient();
    const first = renderHook(() => useAdminCatalog(), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    await act(async () => {
      await client.invalidateQueries({ queryKey: ["rewards", "user-1", "admin", "catalog"] });
    });
    expect(authedGet).toHaveBeenCalledTimes(1);

    const second = renderHook(() => useAdminCatalog(), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    second.unmount();
  });

  it("asks again when the person comes back to the tab, once the answer is 30 seconds old", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // The app's own client says refetchOnWindowFocus: false, so the hook must ask for it itself.
    const { result } = renderHook(() => useAdminCatalog(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    comeBack();
    await settle();
    expect(authedGet).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 31_000);
    comeBack();
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
  });

  it("asks nothing while it is not wanted, and reads the tree once it is", async () => {
    const client = newClient();
    const { result, rerender } = renderHook(({ wanted }) => useAdminCatalog({ enabled: wanted }), {
      wrapper: providerFor(client),
      initialProps: { wanted: false },
    });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();

    rerender({ wanted: true });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("does not retry a refusal", async () => {
    authedGet.mockRejectedValue(new HttpError(TREE, 403, "{}"));
    const { result } = renderHook(() => useAdminCatalog(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("asks nothing while the rewards flag is off", async () => {
    env.flag = false;
    const { result } = renderHook(() => useAdminCatalog(), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });

  it("asks nothing before the identity is known, and shows loading meanwhile", async () => {
    env.sub = { status: "loading" };
    const { result } = renderHook(() => useAdminCatalog(), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);
  });

  it("shows a failed identity as its error, and refetch retries the identity", async () => {
    env.sub = { status: "error", message: "Signed in, but the identity token has no `sub` claim." };
    const { result } = renderHook(() => useAdminCatalog(), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isError).toBe(true);
    await act(async () => {
      await result.current.refetch();
    });
    expect(env.retryIdentity).toHaveBeenCalledTimes(1);
  });
});

describe("useCatalogAudit", () => {
  beforeEach(() => {
    authedGet.mockReset().mockResolvedValue(auditList());
  });

  it("asks for the first fifty changes of one item, kind first", async () => {
    const { result } = renderHook(() => useCatalogAudit({ entityType: "ACTIVITY", entityId: "fire-marshal" }), {
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(AUDIT_PAGE_SIZE).toBe(50);
    expect(authedGet).toHaveBeenCalledTimes(1);
    expect(authedGet).toHaveBeenCalledWith(
      `${AUDIT}?entityType=ACTIVITY&entityId=fire-marshal&limit=50&offset=0`,
      "access-token",
    );
  });

  it("sends neither filter when it is given none", async () => {
    const { result } = renderHook(() => useCatalogAudit({}), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(`${AUDIT}?limit=50&offset=0`, "access-token");
  });

  it("gives the changes and the total", async () => {
    const list = auditList(entries(2), { total: 7 });
    authedGet.mockResolvedValue(list);
    const { result } = renderHook(() => useCatalogAudit({}), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ items: list.items, total: 7 });
  });

  it("asks for the next page at the offset of the changes it already has", async () => {
    serve(entries(120));
    const { result } = renderHook(() => useCatalogAudit({ entityType: "ACTIVITY", entityId: "fire-marshal" }), {
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.items).toHaveLength(50);
    expect(result.current.hasNextPage).toBe(true);

    await act(async () => {
      await result.current.fetchNextPage();
    });
    expect(authedGet).toHaveBeenLastCalledWith(
      `${AUDIT}?entityType=ACTIVITY&entityId=fire-marshal&limit=50&offset=50`,
      "access-token",
    );
    await waitFor(() => expect(result.current.data?.items).toHaveLength(100));
    expect(result.current.data?.items[50].id).toBe(150);

    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(120));
    expect(result.current.hasNextPage).toBe(false);
  });

  it("has no next page when every change is already here, or the page is empty", async () => {
    serve(entries(50));
    const full = renderHook(() => useCatalogAudit({}), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(full.result.current.isSuccess).toBe(true));
    expect(full.result.current.hasNextPage).toBe(false);

    authedGet.mockReset().mockResolvedValue(auditList([], { total: 90 }));
    const empty = renderHook(() => useCatalogAudit({}), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(empty.result.current.isSuccess).toBe(true));
    expect(empty.result.current.hasNextPage).toBe(false);
  });

  it("shows a change once when a newer one shifts it onto the next page", async () => {
    const first = entries(50);
    authedGet
      .mockResolvedValueOnce(auditList(first, { total: 59 }))
      .mockResolvedValueOnce(auditList([first[49], ...entries(9, 150)], { total: 59 }));
    const { result } = renderHook(() => useCatalogAudit({}), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(59));
    const ids = result.current.data?.items.map((e) => e.id) ?? [];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("is cached per subject, kind and item, with 'all' and '' for a history with no filter", async () => {
    const client = newClient();
    const hooks = [
      renderHook(() => useCatalogAudit({}), { wrapper: providerFor(client) }),
      renderHook(() => useCatalogAudit({ entityType: "CATEGORY", entityId: "safety" }), {
        wrapper: providerFor(client),
      }),
      renderHook(() => useCatalogAudit({ entityType: "SUBCATEGORY", entityId: "safety" }), {
        wrapper: providerFor(client),
      }),
      renderHook(() => useCatalogAudit({ entityType: "ACTIVITY", entityId: "fire-marshal" }), {
        wrapper: providerFor(client),
      }),
    ];
    for (const hook of hooks) await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
    const cache = client.getQueryCache();
    const audit = (...parts: string[]) => ["rewards", "user-1", "admin", "catalog-audit", ...parts];
    expect(cache.find({ queryKey: audit("all", ""), exact: true })).toBeDefined();
    // A category and a sub-category may share an id, so the kind keeps their histories apart.
    expect(cache.find({ queryKey: audit("CATEGORY", "safety"), exact: true })).toBeDefined();
    expect(cache.find({ queryKey: audit("SUBCATEGORY", "safety"), exact: true })).toBeDefined();
    expect(cache.find({ queryKey: audit("ACTIVITY", "fire-marshal"), exact: true })).toBeDefined();
    expect(authedGet).toHaveBeenCalledTimes(4);
  });

  it("is not under the tree's key, so a write must refresh each by its own", async () => {
    const client = newClient();
    const { result } = renderHook(() => useCatalogAudit({}), { wrapper: providerFor(client) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["rewards", "user-1", "admin", "catalog"] });
    });
    expect(client.getQueryState(["rewards", "user-1", "admin", "catalog-audit", "all", ""])?.isInvalidated).toBe(false);
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("starts another item at offset 0 and never shows the earlier item's changes in its place", async () => {
    serve(entries(120));
    const { result, rerender } = renderHook(({ entityId }) => useCatalogAudit({ entityType: "ACTIVITY", entityId }), {
      initialProps: { entityId: "fire-marshal" },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(50));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(100));

    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    authedGet.mockImplementationOnce(async () => {
      await gate;
      return auditList([auditEntry({ id: 7, entityId: "safety" })]);
    });
    rerender({ entityId: "safety" });
    await waitFor(() =>
      expect(authedGet).toHaveBeenLastCalledWith(
        `${AUDIT}?entityType=ACTIVITY&entityId=safety&limit=50&offset=0`,
        "access-token",
      ),
    );
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPending).toBe(true);

    release();
    await waitFor(() => expect(result.current.data?.items.map((e) => e.id)).toEqual([7]));
  });

  it("asks again when the person comes back to the tab, once the history is 30 seconds old", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { result } = renderHook(() => useCatalogAudit({}), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    comeBack();
    await settle();
    expect(authedGet).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 31_000);
    comeBack();
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
  });

  it("asks again on mount for a history a write invalidated while no page showed it", async () => {
    const client = newClient();
    const first = renderHook(() => useCatalogAudit({}), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    await act(async () => {
      await client.invalidateQueries({ queryKey: ["rewards", "user-1", "admin", "catalog-audit"] });
    });
    expect(authedGet).toHaveBeenCalledTimes(1);

    const second = renderHook(() => useCatalogAudit({}), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    second.unmount();
  });

  it("does not retry a refusal", async () => {
    authedGet.mockRejectedValue(new HttpError(AUDIT, 400, "{}"));
    const { result } = renderHook(() => useCatalogAudit({}), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("asks nothing before the identity is known", async () => {
    env.sub = { status: "loading" };
    const { result } = renderHook(() => useCatalogAudit({}), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);
  });
});
