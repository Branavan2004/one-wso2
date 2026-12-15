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
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  QueryObserver,
  type UseMutationResult,
} from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { RewardsActivityInput, RewardsCatalogKind } from "@features/rewards/api/rewardsTypes";
import { adminCatalog } from "@features/rewards/testing/fixtures";
import type { SaveActivity, SaveCategory, SaveSubcategory } from "./useCatalogMutations";

const authedPost = vi.fn();
const authedPut = vi.fn();
const authedDelete = vi.fn();

vi.mock("@api/http", async () => {
  const actual = await vi.importActual<typeof import("@api/http")>("@api/http");
  return {
    ...actual,
    authedPost: (...args: unknown[]) => authedPost(...args),
    authedPut: (...args: unknown[]) => authedPut(...args),
    authedDelete: (...args: unknown[]) => authedDelete(...args),
  };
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
}));

const { HttpError } = await import("@api/http");
const {
  CATALOG_REFRESH_WAIT_MS,
  CATALOG_SEGMENT,
  useCatalogAction,
  useSaveActivity,
  useSaveCategory,
  useSaveSubcategory,
} = await import("./useCatalogMutations");

const TREE_KEY = ["rewards", "user-1", "admin", "catalog"];
const AUDIT_KEY = ["rewards", "user-1", "admin", "catalog-audit", "all", ""];
const AUDIT_ITEM_KEY = ["rewards", "user-1", "admin", "catalog-audit", "ACTIVITY", "fire-marshal"];
const M1_CATALOG_KEY = ["rewards", "user-1", "catalog"];
const UNRELATED_KEYS = [
  ["rewards", "user-1", "claims", "all"],
  ["rewards", "user-1", "limits", 2026],
  ["rewards", "user-1", "approvals", "mine", "", ""],
];
const REFRESHED = [TREE_KEY, AUDIT_KEY, AUDIT_ITEM_KEY, M1_CATALOG_KEY];

/** A client with the tree, two histories and M1's catalog cached, kept fresh for a minute. */
function seededClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
  client.setQueryData(TREE_KEY, adminCatalog());
  client.setQueryData(AUDIT_KEY, { pages: [], pageParams: [] });
  client.setQueryData(AUDIT_ITEM_KEY, { pages: [], pageParams: [] });
  client.setQueryData(M1_CATALOG_KEY, { launchDate: "2026-12-01" });
  for (const key of UNRELATED_KEYS) client.setQueryData(key, { stays: true });
  return client;
}

function providerFor(client: QueryClient) {
  return function Provider({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const isStale = (client: QueryClient, key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated === true;

/** The tree as an open page holds it: an observer that asks the backend again when the tree is marked stale. */
function watchTree(client: QueryClient, answer: () => Promise<unknown>) {
  const fetchTree = vi.fn(answer);
  const observer = new QueryObserver(client, { queryKey: TREE_KEY, queryFn: fetchTree, staleTime: 60_000 });
  const stop = observer.subscribe(() => {});
  return { fetchTree, stop };
}

const refusal = (status: number, errorCode?: string, message = "words the server chose") =>
  new HttpError("/admin/x", status, JSON.stringify({ message, errorCode }));

const activityInput: RewardsActivityInput = {
  name: "Fire warden",
  hint: "For the floor you sit on",
  coins: 8,
  maxPerYear: 1,
  limitText: null,
  approver: "PEOPLE_OPS",
  hackathon: false,
};

beforeEach(() => {
  authedPost.mockReset().mockResolvedValue(null);
  authedPut.mockReset().mockResolvedValue(null);
  authedDelete.mockReset().mockResolvedValue(undefined);
});

describe("CATALOG_SEGMENT", () => {
  it("names the path segment of each kind of item", () => {
    expect(CATALOG_SEGMENT).toEqual({
      CATEGORY: "categories",
      SUBCATEGORY: "subcategories",
      ACTIVITY: "activities",
    });
  });
});

describe("the save shapes", () => {
  // The compiler is the test: each @ts-expect-error fails `tsc -b` if the line below it starts to compile.
  it("do not compile a create with no parent, or an edit with no version", () => {
    const category = (vars: SaveCategory) => vars;
    const subcategory = (vars: SaveSubcategory) => vars;
    const activity = (vars: SaveActivity) => vars;

    // @ts-expect-error an edit names the version it read
    category({ id: "learning", input: { name: "Learn", caption: "", icon: null } });
    // @ts-expect-error an edit names the version it read
    subcategory({ id: "safety", input: { name: "Safety" } });
    // @ts-expect-error an edit names the version it read
    activity({ id: "fire-marshal", input: activityInput });
    // @ts-expect-error a new sub-category names its category
    subcategory({ input: { name: "Safety" } });
    // @ts-expect-error a new activity names its sub-category
    activity({ input: activityInput });
    // @ts-expect-error an edit names no parent: an item never changes parent
    subcategory({ id: "safety", version: 1, categoryId: "workplace", input: { name: "Safety" } });
    // @ts-expect-error an edit names no parent: an item never changes parent
    activity({ id: "fire-marshal", version: 0, subcategoryId: "safety", input: activityInput });

    // What does compile: a create with its parent, an edit with its version.
    category({ input: { name: "Learn", caption: "", icon: null } });
    category({ id: "learning", version: 0, input: { name: "Learn", caption: "", icon: "leaf" } });
    // The icon may be left out: a create makes none, an edit keeps the stored one.
    category({ input: { name: "Learn", caption: "" } });
    category({ id: "learning", version: 0, input: { name: "Learn", caption: "" } });
    subcategory({ categoryId: "workplace", input: { name: "Safety" } });
    subcategory({ id: "safety", version: 1, input: { name: "Safety" } });
    activity({ subcategoryId: "safety", input: activityInput });
    activity({ id: "fire-marshal", version: 0, input: activityInput });
  });
});

describe("useSaveCategory", () => {
  it("adds a category with POST /admin/categories, with its fields, and gives the answer back", async () => {
    const created = { id: "wellbeing", name: "Wellbeing", caption: "Steps and sleep", icon: "heart", version: 1 };
    authedPost.mockResolvedValue(created);
    const { result } = renderHook(() => useSaveCategory(), { wrapper: providerFor(seededClient()) });
    let answer: unknown;
    await act(async () => {
      answer = await result.current.mutateAsync({
        input: { name: "Wellbeing", caption: "Steps and sleep", icon: "heart" },
      });
    });
    expect(authedPost).toHaveBeenCalledTimes(1);
    expect(authedPost).toHaveBeenCalledWith(expect.stringMatching(/\/admin\/categories$/), "access-token", {
      name: "Wellbeing",
      caption: "Steps and sleep",
      icon: "heart",
    });
    expect(authedPut).not.toHaveBeenCalled();
    expect(answer).toBe(created);
  });

  it("edits a category with PUT /admin/categories/{id}, sending the version it read with the fields", async () => {
    const { result } = renderHook(() => useSaveCategory(), { wrapper: providerFor(seededClient()) });
    await act(async () => {
      await result.current.mutateAsync({
        id: "learning",
        version: 3,
        input: { name: "Learn", caption: "", icon: null },
      });
    });
    expect(authedPut).toHaveBeenCalledTimes(1);
    expect(authedPut).toHaveBeenCalledWith(expect.stringMatching(/\/admin\/categories\/learning$/), "access-token", {
      version: 3,
      name: "Learn",
      caption: "",
      icon: null,
    });
    expect(authedPost).not.toHaveBeenCalled();
  });
});

describe("useSaveSubcategory", () => {
  it("adds a sub-category with POST /admin/subcategories, naming the category it goes under", async () => {
    const { result } = renderHook(() => useSaveSubcategory(), { wrapper: providerFor(seededClient()) });
    await act(async () => {
      await result.current.mutateAsync({ categoryId: "workplace", input: { name: "First aid" } });
    });
    expect(authedPost).toHaveBeenCalledWith(expect.stringMatching(/\/admin\/subcategories$/), "access-token", {
      categoryId: "workplace",
      name: "First aid",
    });
    expect(authedPut).not.toHaveBeenCalled();
  });

  it("edits a sub-category with PUT /admin/subcategories/{id}, with its version and no parent", async () => {
    const { result } = renderHook(() => useSaveSubcategory(), { wrapper: providerFor(seededClient()) });
    await act(async () => {
      await result.current.mutateAsync({ id: "safety", version: 1, input: { name: "Safety at work" } });
    });
    expect(authedPut).toHaveBeenCalledWith(expect.stringMatching(/\/admin\/subcategories\/safety$/), "access-token", {
      version: 1,
      name: "Safety at work",
    });
    expect(authedPost).not.toHaveBeenCalled();
  });
});

describe("useSaveActivity", () => {
  it("adds an activity with POST /admin/activities, naming its sub-category and sending every field", async () => {
    const { result } = renderHook(() => useSaveActivity(), { wrapper: providerFor(seededClient()) });
    await act(async () => {
      await result.current.mutateAsync({ subcategoryId: "safety", input: activityInput });
    });
    expect(authedPost).toHaveBeenCalledTimes(1);
    expect(authedPost).toHaveBeenCalledWith(expect.stringMatching(/\/admin\/activities$/), "access-token", {
      subcategoryId: "safety",
      name: "Fire warden",
      hint: "For the floor you sit on",
      coins: 8,
      maxPerYear: 1,
      limitText: null,
      approver: "PEOPLE_OPS",
      hackathon: false,
    });
    expect(authedPut).not.toHaveBeenCalled();
  });

  it("sends null for a field left empty, never leaves one out: the backend refuses a body that does", async () => {
    const { result } = renderHook(() => useSaveActivity(), { wrapper: providerFor(seededClient()) });
    await act(async () => {
      await result.current.mutateAsync({
        subcategoryId: "safety",
        input: { ...activityInput, hint: null, maxPerYear: null, limitText: null },
      });
    });
    const body = authedPost.mock.calls[0][2] as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(
      ["approver", "coins", "hackathon", "hint", "limitText", "maxPerYear", "name", "subcategoryId"].sort(),
    );
    expect(body).toMatchObject({ hint: null, maxPerYear: null, limitText: null });
  });

  it("edits an activity with PUT /admin/activities/{id}: the version it read, every field, no parent", async () => {
    const { result } = renderHook(() => useSaveActivity(), { wrapper: providerFor(seededClient()) });
    await act(async () => {
      await result.current.mutateAsync({
        id: "fire-marshal",
        version: 0,
        input: { ...activityInput, name: "Fire marshal", coins: 7 },
      });
    });
    expect(authedPut).toHaveBeenCalledTimes(1);
    const path = expect.stringMatching(/\/admin\/activities\/fire-marshal$/);
    expect(authedPut).toHaveBeenCalledWith(path, "access-token", {
      version: 0,
      name: "Fire marshal",
      hint: "For the floor you sit on",
      coins: 7,
      maxPerYear: 1,
      limitText: null,
      approver: "PEOPLE_OPS",
      hackathon: false,
    });
    expect(authedPost).not.toHaveBeenCalled();
  });
});

describe("useCatalogAction", () => {
  const act1 = (client: QueryClient) => renderHook(() => useCatalogAction(), { wrapper: providerFor(client) });

  it("retires with POST …/retirement and the version the manager read", async () => {
    const { result } = act1(seededClient());
    await act(async () => {
      await result.current.mutateAsync({ kind: "ACTIVITY", id: "fire-marshal", version: 0, action: "retire" });
    });
    expect(authedPost).toHaveBeenCalledTimes(1);
    expect(authedPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/admin\/activities\/fire-marshal\/retirement$/),
      "access-token",
      { version: 0 },
    );
  });

  it("restores with POST …/restoration and the version", async () => {
    const { result } = act1(seededClient());
    await act(async () => {
      await result.current.mutateAsync({ kind: "SUBCATEGORY", id: "safety", version: 4, action: "restore" });
    });
    expect(authedPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/admin\/subcategories\/safety\/restoration$/),
      "access-token",
      { version: 4 },
    );
  });

  it("deletes with DELETE on the item, the version in the query because a DELETE has no body", async () => {
    const { result } = act1(seededClient());
    await act(async () => {
      await result.current.mutateAsync({ kind: "SUBCATEGORY", id: "safety", version: 1, action: "delete" });
    });
    expect(authedDelete).toHaveBeenCalledTimes(1);
    expect(authedDelete).toHaveBeenCalledWith(
      expect.stringMatching(/\/admin\/subcategories\/safety\?version=1$/),
      "access-token",
    );
    expect(authedPost).not.toHaveBeenCalled();
  });

  it.each([
    ["up", "CATEGORY", "learning", /\/admin\/categories\/learning\/move$/],
    ["down", "SUBCATEGORY", "safety", /\/admin\/subcategories\/safety\/move$/],
    ["up", "ACTIVITY", "fire-marshal", /\/admin\/activities\/fire-marshal\/move$/],
  ] as const)("moves %s with POST …/move and exactly the direction, as a move names no version", async (
    direction,
    kind,
    id,
    path,
  ) => {
    const { result } = act1(seededClient());
    await act(async () => {
      await result.current.mutateAsync({ kind, id, action: direction });
    });
    expect(authedPost).toHaveBeenCalledTimes(1);
    expect(authedPost).toHaveBeenCalledWith(expect.stringMatching(path), "access-token", { direction });
    expect(Object.keys(authedPost.mock.calls[0][2] as object)).toEqual(["direction"]);
  });

  it.each<[RewardsCatalogKind, string]>([
    ["CATEGORY", "/admin/categories/x/retirement"],
    ["SUBCATEGORY", "/admin/subcategories/x/retirement"],
    ["ACTIVITY", "/admin/activities/x/retirement"],
  ])("reaches a %s through its own segment", async (kind, path) => {
    const { result } = act1(seededClient());
    await act(async () => {
      await result.current.mutateAsync({ kind, id: "x", version: 0, action: "retire" });
    });
    expect(authedPost.mock.calls[0][0]).toMatch(new RegExp(`${path}$`));
  });

  it("encodes the id it is given", async () => {
    const { result } = act1(seededClient());
    await act(async () => {
      await result.current.mutateAsync({ kind: "ACTIVITY", id: "a/b", version: 0, action: "delete" });
    });
    expect(authedDelete.mock.calls[0][0]).toMatch(/\/admin\/activities\/a%2Fb\?version=0$/);
  });
});

/** Starts one write the way a page would, and waits for it to settle, however it ends. */
async function settled<D, V>(client: QueryClient, useWrite: () => UseMutationResult<D, Error, V>, vars: V) {
  const { result } = renderHook(useWrite, { wrapper: providerFor(client) });
  await act(async () => {
    await result.current.mutateAsync(vars).catch(() => undefined);
  });
  return result;
}

/** Every kind of write, each started the way a page would start it. */
const WRITES: readonly [string, (client: QueryClient) => Promise<{ current: { isError: boolean } }>][] = [
  [
    "a category save",
    (c) =>
      settled(c, useSaveCategory, { id: "learning", version: 0, input: { name: "Learn", caption: "", icon: null } }),
  ],
  ["a sub-category save", (c) => settled(c, useSaveSubcategory, { categoryId: "learning", input: { name: "S" } })],
  ["an activity save", (c) => settled(c, useSaveActivity, { subcategoryId: "safety", input: activityInput })],
  ["a move", (c) => settled(c, useCatalogAction, { kind: "CATEGORY", id: "learning", action: "up" })],
  [
    "a retirement",
    (c) => settled(c, useCatalogAction, { kind: "ACTIVITY", id: "fire-marshal", version: 0, action: "retire" }),
  ],
  [
    "a restoration",
    (c) => settled(c, useCatalogAction, { kind: "ACTIVITY", id: "first-aid-refresher", version: 1, action: "restore" }),
  ],
  [
    "a deletion",
    (c) => settled(c, useCatalogAction, { kind: "SUBCATEGORY", id: "safety", version: 1, action: "delete" }),
  ],
];

/** Makes every transport the writes use fail with `failure`. */
function failWith(failure: unknown): void {
  authedPost.mockReset().mockRejectedValue(failure);
  authedPut.mockReset().mockRejectedValue(failure);
  authedDelete.mockReset().mockRejectedValue(failure);
}

const versionConflict = () =>
  refusal(409, "version_conflict", "Someone changed this activity. Reload to see their change.");
const notFound = () =>
  new HttpError("/admin/x", 404, JSON.stringify({ message: "The requested resource was not found!" }));

describe.each(WRITES)("after %s", (_name, run) => {
  it("marks the tree, the history and M1's catalog stale when it succeeded, and nothing else", async () => {
    const client = seededClient();
    await run(client);
    for (const key of REFRESHED) expect(isStale(client, key)).toBe(true);
    for (const key of UNRELATED_KEYS) expect(isStale(client, key)).toBe(false);
  });

  it.each([
    ["409 version_conflict", versionConflict],
    ["409 has_children", () => refusal(409, "has_children")],
    ["409 in_use", () => refusal(409, "in_use")],
    ["409 parent_retired", () => refusal(409, "parent_retired")],
    ["409 automatic_activity", () => refusal(409, "automatic_activity")],
    ["404", notFound],
  ])("marks the same three stale when it is refused with %s: the tree is not what was shown", async (_n, failure) => {
    failWith(failure());
    const client = seededClient();
    await run(client);
    for (const key of REFRESHED) expect(isStale(client, key)).toBe(true);
    for (const key of UNRELATED_KEYS) expect(isStale(client, key)).toBe(false);
  });

  it.each([
    ["400 with a code", () => refusal(400, "name_required")],
    ["400 with none", () => new HttpError("/admin/x", 400, JSON.stringify({ message: "version is required" }))],
    ["403", () => refusal(403)],
    ["429", () => refusal(429, "rate_limited")],
    ["503 catalog_busy, where nothing was written", () => refusal(503, "catalog_busy")],
    ["500", () => refusal(500)],
    ["a lost connection", () => new TypeError("Failed to fetch")],
  ])("changes nothing when it fails with %s", async (_n, failure) => {
    failWith(failure());
    const client = seededClient();
    const result = await run(client);
    await waitFor(() => expect(result.current.isError).toBe(true));
    for (const key of [...REFRESHED, ...UNRELATED_KEYS]) expect(isStale(client, key)).toBe(false);
  });

  it("is not retried by itself, whatever the client's defaults say", async () => {
    failWith(refusal(503, "catalog_busy"));
    const client = new QueryClient({ defaultOptions: { mutations: { retry: 3, retryDelay: 0 } } });
    await run(client);
    expect(authedPost.mock.calls.length + authedPut.mock.calls.length + authedDelete.mock.calls.length).toBe(1);
  });

  it.each([
    ["it succeeds", () => undefined],
    ["it is refused with 409 version_conflict", () => failWith(versionConflict())],
    ["it is refused with 404", () => failWith(notFound())],
  ])("settles only once the tree is read again when %s, so no page shows the old tree beside the answer", async (
    _n,
    arrange,
  ) => {
    arrange();
    const client = seededClient();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { fetchTree, stop } = watchTree(client, async () => {
      await gate;
      return adminCatalog();
    });
    let settledAt = false;
    const done = run(client).then(() => (settledAt = true));
    await waitFor(() => expect(fetchTree).toHaveBeenCalledTimes(1));
    expect(settledAt).toBe(false);

    await act(async () => release());
    await done;
    expect(settledAt).toBe(true);
    stop();
  });
});

describe("a read of the catalog that does not answer", () => {
  afterEach(() => {
    vi.useRealTimers();
    onlineManager.setOnline(true);
  });

  /** Starts a write the way a page would, and tells whether it has settled. */
  function startDelete(client: QueryClient) {
    const { result } = renderHook(() => useCatalogAction(), { wrapper: providerFor(client) });
    const state = { settled: false };
    act(() => {
      void result.current
        .mutateAsync({ kind: "ACTIVITY", id: "fire-marshal", version: 0, action: "delete" })
        .then(() => (state.settled = true));
    });
    return { result, state };
  }
  const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  it("lets a write that went through settle after a few seconds when the read of the tree stalls", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const client = seededClient();
    const { fetchTree, stop } = watchTree(client, () => new Promise(() => {}));
    const { result, state } = startDelete(client);

    await advance(CATALOG_REFRESH_WAIT_MS - 1);
    expect(fetchTree).toHaveBeenCalledTimes(1);
    expect(state.settled).toBe(false);
    expect(result.current.isPending).toBe(true);

    await advance(1);
    expect(state.settled).toBe(true);
    await advance(10);
    expect(result.current.isSuccess).toBe(true);
    // The completed write is not sent again, and the tree is still marked to be read.
    expect(authedDelete).toHaveBeenCalledTimes(1);
    expect(isStale(client, TREE_KEY)).toBe(true);
    stop();
  });

  it("settles a refused-as-stale write after a few seconds too, with the refusal as its error", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const conflict = versionConflict();
    failWith(conflict);
    const client = seededClient();
    const { stop } = watchTree(client, () => new Promise(() => {}));
    const { result } = renderHook(() => useCatalogAction(), { wrapper: providerFor(client) });
    act(() => {
      void result.current
        .mutateAsync({ kind: "ACTIVITY", id: "fire-marshal", version: 0, action: "retire" })
        .catch(() => undefined);
    });
    await advance(CATALOG_REFRESH_WAIT_MS - 1);
    expect(result.current.isPending).toBe(true);
    await advance(1);
    await advance(10);
    expect(result.current.error).toBe(conflict);
    stop();
  });

  it("lets a write settle after a few seconds when the connection drops and the read pauses", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const client = seededClient();
    // The read goes out online, fails as the connection drops, and its retry waits for the connection to return.
    const fetchTree = vi
      .fn<() => Promise<unknown>>()
      .mockImplementationOnce(async () => {
        onlineManager.setOnline(false);
        throw new TypeError("Failed to fetch");
      })
      .mockResolvedValue(adminCatalog());
    const observer = new QueryObserver(client, {
      queryKey: TREE_KEY,
      queryFn: fetchTree,
      staleTime: 60_000,
      retry: 1,
      retryDelay: 0,
    });
    const stop = observer.subscribe(() => {});
    const { result, state } = startDelete(client);

    await advance(CATALOG_REFRESH_WAIT_MS - 1);
    expect(fetchTree).toHaveBeenCalledTimes(1);
    expect(client.getQueryState(TREE_KEY)?.fetchStatus).toBe("paused");
    expect(state.settled).toBe(false);

    await advance(1);
    expect(state.settled).toBe(true);
    await advance(10);
    expect(result.current.isPending).toBe(false);
    expect(authedDelete).toHaveBeenCalledTimes(1);
    // The read was paused, not dropped: it goes on once the connection is back.
    act(() => onlineManager.setOnline(true));
    await advance(10);
    expect(fetchTree).toHaveBeenCalledTimes(2);
    expect(authedDelete).toHaveBeenCalledTimes(1);
    stop();
  });

  it("does not wait the few seconds out when the read answers sooner", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const client = seededClient();
    const { stop } = watchTree(client, async () => adminCatalog());
    const { state } = startDelete(client);
    await advance(0);
    expect(state.settled).toBe(true);
    stop();
  });
});

describe("a write on a lost connection", () => {
  it("goes out at once rather than waiting to be sent on reconnect, after the manager has moved on", async () => {
    onlineManager.setOnline(false);
    try {
      const { result } = renderHook(() => useCatalogAction(), { wrapper: providerFor(seededClient()) });
      act(() => {
        void result.current.mutateAsync({ kind: "ACTIVITY", id: "fire-marshal", version: 0, action: "delete" });
      });
      await waitFor(() => expect(authedDelete).toHaveBeenCalledTimes(1));
      expect(result.current.isPaused).toBe(false);
    } finally {
      onlineManager.setOnline(true);
    }
  });
});

describe("a write the backend refuses", () => {
  it("fails with the server's error, unchanged, so the page can show its message", async () => {
    const failure = refusal(409, "in_use", "A claim used this activity, so it can't be deleted. Retire it instead.");
    failWith(failure);
    const { result } = renderHook(() => useCatalogAction(), { wrapper: providerFor(seededClient()) });
    await act(async () => {
      await result.current
        .mutateAsync({ kind: "ACTIVITY", id: "external-certification", version: 2, action: "delete" })
        .catch(() => undefined);
    });
    await waitFor(() => expect(result.current.error).toBe(failure));
  });
});
