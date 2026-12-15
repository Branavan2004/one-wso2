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
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HttpError } from "@api/http";

// The one request Discounts Provided makes. The body is pinned in
// `topLineDiscounts.test.ts`; under test here is that it goes to the discount-summary
// endpoint, that a refusal is a failure and not an empty table, and that a changed
// filter is another request.

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-one" }, retry: () => {} }),
}));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@config/apiConfig", () => ({
  isMisArrConfigured: () => true,
  misArrServiceUrls: { discountSummary: "https://mis.example/opportunities/discount-summary" },
}));

const answer: { status?: number; body: unknown } = { body: [] };
const authedPost = vi.fn(async (url: string, body: unknown) => {
  if (!body) throw new Error("the request carried no body");
  if (answer.status) throw new HttpError(url, answer.status, "refused");
  return answer.body;
});
vi.mock("@api/http", async () => {
  const actual = await vi.importActual<typeof import("@api/http")>("@api/http");
  return { ...actual, authedPost: (url: string, _token: string, body: unknown) => authedPost(url, body) };
});

const { useTopLineDiscounts } = await import("./useTopLineDiscounts");

const periods = [
  { key: "2025-FY", label: "2025 FY", kind: "fy" as const, asOf: { year: 2025, month: 12, day: 31 } },
  { key: "2026-YTD", label: "2026 YTD", kind: "ytd" as const, asOf: { year: 2026, month: 10, day: 13 } },
];
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);

beforeEach(() => {
  authedPost.mockClear();
  answer.status = undefined;
  answer.body = [{ year: 2025, pso: { totalBookings: 5 } }];
});

describe("useTopLineDiscounts", () => {
  it("posts the window and filters to the discount-summary endpoint once, and hands back its rows", async () => {
    const { result } = renderHook(() => useTopLineDiscounts(periods, { salesChannel: "Partner", region: "NA" }), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(authedPost).toHaveBeenCalledTimes(1);
    expect(authedPost).toHaveBeenCalledWith("https://mis.example/opportunities/discount-summary", {
      startDate: "2024-12-31",
      endDate: "2026-10-13",
      partnerType: "Channel",
      salesRegions: ["NA"],
    });
    expect(result.current.rows).toEqual([{ year: 2025, pso: { totalBookings: 5 } }]);
  });

  it("asks for nothing while disabled, then asks once enabled", async () => {
    const { result, rerender } = renderHook(({ enabled }) => useTopLineDiscounts(periods, {}, enabled), {
      wrapper,
      initialProps: { enabled: false },
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(authedPost).not.toHaveBeenCalled();
    expect(result.current.rows).toBeUndefined();

    rerender({ enabled: true });
    await waitFor(() => expect(authedPost).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.rows).toEqual([{ year: 2025, pso: { totalBookings: 5 } }]));
  });

  it("is a failure with no rows, never an empty table, when the service refuses", async () => {
    answer.status = 403;
    const { result } = renderHook(() => useTopLineDiscounts(periods, {}), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.rows).toBeUndefined();
    expect(result.current.errorMessage).not.toBe("");
  });

  it("treats a 404 the same way", async () => {
    answer.status = 404;
    const { result } = renderHook(() => useTopLineDiscounts(periods, {}), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.rows).toBeUndefined();
  });

  it("asks again for a changed filter", async () => {
    const { result, rerender } = renderHook(({ channel }) => useTopLineDiscounts(periods, { salesChannel: channel }), {
      wrapper,
      initialProps: { channel: "all" },
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    rerender({ channel: "Direct" });
    await waitFor(() => expect(authedPost).toHaveBeenCalledTimes(2));
    expect(authedPost.mock.calls[1][1]).toMatchObject({ partnerType: "Direct" });
  });

  it("drops the rows it had once a refetch of the same request fails", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const sharedClient = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useTopLineDiscounts(periods, {}), { wrapper: sharedClient });
    await waitFor(() => expect(result.current.rows).toEqual([{ year: 2025, pso: { totalBookings: 5 } }]));

    answer.status = 403;
    await act(() => client.refetchQueries());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.rows).toBeUndefined();
  });
});
