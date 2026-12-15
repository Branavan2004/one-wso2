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
import { QueryClient, QueryClientProvider, type UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { HttpError, RequestTimeoutError } from "@api/http";

// What useSalesUserInfo does with an answer it already has: open with it, ask meet-app again,
// let a refusal override it (for good, until meet-app says otherwise), and keep it only through
// a check that got no answer.

const authedGet = vi.fn();

vi.mock("@api/http", async () => {
  const actual = await vi.importActual<typeof import("@api/http")>("@api/http");
  return { ...actual, authedGet: (...args: unknown[]) => authedGet(...args) };
});
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "access-token" }));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "sub-a" }, retry: () => undefined }),
  // With the identity ready, the real fold hands the query back untouched.
  foldIdentityError: (query: UseQueryResult) => query,
}));
vi.mock("@config/apiConfig", () => ({
  buildMeetingsUrl: () => "https://meet.test/meetings",
  isSalesBackendConfigured: () => true,
  salesServiceUrls: { userInfo: "https://meet.test/user-info" },
}));

const { useSalesUserInfo } = await import("./useSalesData");
const { SALES_ACCESS_KEY_PREFIX, __resetForTests, readSalesAccess, saveSalesAccess } = await import(
  "./salesAccessCache"
);

const KEY = `${SALES_ACCESS_KEY_PREFIX}.sub-a`;
const remembered = { privileges: [987], workEmail: "a@example.com" };
const fresh = {
  employeeId: "LK000001",
  firstName: "A",
  lastName: "B",
  workEmail: "a@example.com",
  employeeThumbnail: null,
  jobRole: "Engineer",
  privileges: [762],
};
const latest = { privileges: [762], workEmail: "a@example.com" };
const MINUTE = 60_000;
/** Older than the hook's five-minute staleTime, so it is asked again on mount. */
const STALE = 10 * MINUTE;

const refused = (status = 403) => new HttpError("https://meet.test/user-info", status, "");
const held = () => new RequestTimeoutError("https://meet.test/user-info", 5_000);

function render() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnMount: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useSalesUserInfo(), { wrapper });
}

/** Wait until a background check has run to the end. */
async function settled(result: { current: { isFetching: boolean } }) {
  await waitFor(() => expect(result.current.isFetching).toBe(false));
}

beforeEach(() => {
  window.localStorage.clear();
  __resetForTests();
  authedGet.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useSalesUserInfo", () => {
  it("with nothing remembered, waits for meet-app and then remembers its answer", async () => {
    authedGet.mockResolvedValue(fresh);
    const { result } = render();

    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(latest);
    expect(readSalesAccess("sub-a")?.access).toEqual(latest);
  });

  it("opens at once with a recent answer and does not ask again", async () => {
    saveSalesAccess("sub-a", remembered, Date.now() - MINUTE);
    authedGet.mockResolvedValue(fresh);
    const { result } = render();

    expect(result.current.isPending).toBe(false);
    expect(result.current.data).toEqual(remembered);

    // meetAppGet only reaches authedGet after awaiting the token, so give a mount
    // refetch the time it would need before checking that none was made.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(result.current.isFetching).toBe(false);
    expect(authedGet).not.toHaveBeenCalled();
  });

  it("opens at once with an older answer, then replaces it with meet-app's new one", async () => {
    saveSalesAccess("sub-a", remembered, Date.now() - STALE);
    authedGet.mockResolvedValue(fresh);
    const { result } = render();

    expect(result.current.isPending).toBe(false);
    expect(result.current.data).toEqual(remembered);

    await waitFor(() => expect(result.current.data).toEqual(latest));
    expect(authedGet).toHaveBeenCalledTimes(1);
    expect(readSalesAccess("sub-a")?.access).toEqual(latest);
  });

  it("lets a 403 override the remembered answer, and forgets it", async () => {
    saveSalesAccess("sub-a", remembered, Date.now() - STALE);
    authedGet.mockRejectedValue(refused());
    const { result } = render();

    expect(result.current.data).toEqual(remembered);
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.data).toBeUndefined();
    expect((result.current.error as HttpError).status).toBe(403);
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it("keeps a 403 through a later check that gets no answer", async () => {
    saveSalesAccess("sub-a", remembered, Date.now() - STALE);
    authedGet.mockRejectedValue(refused());
    const { result } = render();
    await waitFor(() => expect(result.current.isError).toBe(true));

    authedGet.mockReset().mockRejectedValue(held());
    await act(async () => {
      await result.current.refetch();
    });
    await settled(result);

    expect(authedGet).toHaveBeenCalled();
    expect(result.current.isError).toBe(true);
    expect((result.current.error as HttpError).status).toBe(403);
    expect(result.current.data).toBeUndefined();
  });

  it("opens again once meet-app answers with access after a 403", async () => {
    authedGet.mockRejectedValue(refused());
    const { result } = render();
    await waitFor(() => expect(result.current.isError).toBe(true));

    authedGet.mockReset().mockResolvedValue(fresh);
    await act(async () => {
      await result.current.refetch();
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(latest);
  });

  it("keeps the remembered answer when the check is held at the gateway", async () => {
    saveSalesAccess("sub-a", remembered, Date.now() - STALE);
    authedGet.mockRejectedValue(held());
    const { result } = render();

    // Every attempt on the ladder times out, then the query settles.
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(3));
    await settled(result);

    expect(result.current.isError).toBe(false);
    expect(result.current.isSuccess).toBe(true);
    expect(result.current.data).toEqual(remembered);
    expect(readSalesAccess("sub-a")?.access).toEqual(remembered);
  });

  it("keeps an answer from earlier in this tab when a later check is held, with nothing remembered", async () => {
    authedGet.mockResolvedValue(fresh);
    const { result } = render();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    window.localStorage.clear();

    authedGet.mockReset().mockRejectedValue(held());
    await act(async () => {
      await result.current.refetch();
    });
    await settled(result);

    expect(result.current.isError).toBe(false);
    expect(result.current.data).toEqual(latest);
  });

  it("keeps the answer on screen through a 5xx", async () => {
    saveSalesAccess("sub-a", remembered, Date.now() - STALE);
    // meetAppRetry retries a 5xx once, after a second; reject both times.
    authedGet.mockRejectedValue(refused(503));
    const { result } = render();

    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2), { timeout: 3_000 });
    await settled(result);

    expect(result.current.isError).toBe(false);
    expect(result.current.data).toEqual(remembered);
  });

  it.each([401, 404])("closes Sales on a %i, even with an answer on screen", async (status) => {
    saveSalesAccess("sub-a", remembered, Date.now() - STALE);
    authedGet.mockRejectedValue(refused(status));
    const { result } = render();

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
    expect((result.current.error as HttpError).status).toBe(status);
  });

  it("with nothing remembered, still reports a held check as a failure", async () => {
    authedGet.mockRejectedValue(held());
    const { result } = render();

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
    expect(result.current.error).toBeInstanceOf(RequestTimeoutError);
  });
});
