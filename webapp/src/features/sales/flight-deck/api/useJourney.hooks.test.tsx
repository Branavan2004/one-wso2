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

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Stand-ins for the network and sign-in: they pull Asgardeo in, which does not resolve under vitest's ESM loader.
const mocks = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), patch: vi.fn(),
}));
vi.mock("@api/http", async () => {
  class HttpError extends Error {
    status: number;
    constructor(url: string, status: number, body: string) { super(`HTTP ${status} ${url} ${body}`); this.status = status; }
  }
  return { HttpError, authedGet: mocks.get, authedPost: mocks.post, authedPatch: mocks.patch, authedPut: vi.fn(), authedDelete: vi.fn() };
});
vi.mock("@api/errors", () => ({ httpRetry: () => false }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => () => Promise.resolve("token") }));
vi.mock("../api/useFlightDeckHome", () => ({ useFlightDeckBasis: () => ({ getAccessToken: () => Promise.resolve("token"), userSub: "me", ready: true }) }));

import { HttpError } from "@api/http";
import { useCreateJourney, useJourney, useJourneyEditor } from "./useJourney";

const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const spy = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, spy, wrapper };
};
const keysInvalidated = (spy: ReturnType<typeof setup>["spy"]) => spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown[] }).queryKey));

beforeEach(() => { mocks.get.mockReset(); mocks.post.mockReset(); mocks.patch.mockReset(); });

describe("useJourney", () => {
  it("answers null when there is no such journey (404), not an error", async () => {
    mocks.get.mockRejectedValue(new HttpError("u", 404, ""));
    const { wrapper } = setup();
    const { result } = renderHook(() => useJourney("nope"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });
  it("passes every other failure on, so the page can say it couldn't load", async () => {
    mocks.get.mockRejectedValue(new HttpError("u", 500, ""));
    const { wrapper } = setup();
    const { result } = renderHook(() => useJourney("atlas"), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
  it("reads a journey when the backend sends one", async () => {
    mocks.get.mockResolvedValue({ product: { code: "atlas", name: "Atlas", status: "PUBLISHED" }, stages: [{ key: "a", title: "A" }] });
    const { wrapper } = setup();
    const { result } = renderHook(() => useJourney("atlas"), { wrapper });
    await waitFor(() => expect(result.current.data?.name).toBe("Atlas"));
  });
});

describe("saving a change to a journey", () => {
  it("refreshes the journey and the product list, so a publish shows on the cards", async () => {
    mocks.patch.mockResolvedValue(null);
    const { spy, wrapper } = setup();
    const { result } = renderHook(() => useJourneyEditor("atlas"), { wrapper });
    await result.current.setStatus("PUBLISHED");
    await waitFor(() => expect(keysInvalidated(spy)).toEqual(expect.arrayContaining([
      JSON.stringify(["flight-deck-home", "me", "journey", "atlas"]),
      JSON.stringify(["flight-deck-home", "me", "journey-products"]),
    ])));
    expect(mocks.patch).toHaveBeenCalledWith(expect.stringContaining("/products/atlas"), "token", { status: "PUBLISHED" });
  });
});

describe("creating a journey", () => {
  it("refreshes the product list and any journey cached as missing under the new code", async () => {
    mocks.post.mockResolvedValue(null);
    const { spy, wrapper } = setup();
    const { result } = renderHook(() => useCreateJourney(), { wrapper });
    result.current.mutate({ code: "nova", name: "Nova" });
    await waitFor(() => expect(keysInvalidated(spy)).toEqual(expect.arrayContaining([
      JSON.stringify(["flight-deck-home", "me", "journey-products"]),
      JSON.stringify(["flight-deck-home", "me", "journey", "nova"]),
    ])));
  });
});
