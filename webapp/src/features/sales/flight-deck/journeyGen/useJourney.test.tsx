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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.setConfig({ testTimeout: 30_000 });

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn(), ready: true }));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: mocks.ready }) }));
vi.mock("@hooks/useAsgardeoSub", () => ({ useAsgardeoSub: () => ({ state: { status: "ready", sub: "u1" }, retry: vi.fn() }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "tok" }));
vi.mock("@api/http", async (orig) => ({ ...(await orig<typeof import("@api/http")>()), authedGet: mocks.get, authedPost: mocks.post, authedPut: mocks.put, authedDelete: mocks.del }));
vi.mock("@config/apiConfig", async (orig) => ({ ...(await orig<typeof import("@config/apiConfig")>()), isSmartSearchBackendConfigured: () => true }));

import { HttpError } from "@api/http";
import { useAddJourneySection, useAdminJourney, useDeleteJourneySection, useGenerateJourneySection, useJourney, useJourneyProducts, usePublishJourneySection, useUpdateJourneySection, useUndoJourneySection, WRITING_POLL_MS, useReorderJourneySections, useSetJourneyContents, useUnpublishJourneySection, useJourneySizePlan, useSummarizeJourneyContents, useSaveJourneyMedia, useEditJourneyDraft } from "./useJourney";

let client = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

const text = { type: "text", paragraphs: ["Hello"], sources: [1] };
const sources = [{ contentId: "12", title: "Guide", truncated: false }];
const section = (over: Record<string, unknown> = {}) => ({ sectionId: 5, stage: "product", title: "What it is", sortOrder: 0, contents: [{ contentId: 12, title: "Guide" }], status: "draft", outOfDate: false, linksChanged: false, draft: { blocks: [text], sources, generatedBy: "a@x.com", generatedAt: "2026-12-08 10:00:00" }, published: null, ...over });
const httpError = (status: number) => new HttpError("https://x", status, "boom");

beforeEach(() => {
  [mocks.get, mocks.post, mocks.put, mocks.del].forEach((m) => m.mockReset());
  mocks.ready = true;
  client = new QueryClient();
});

describe("reading journeys", () => {
  it("asks for the products and keeps the readable ones", async () => {
    mocks.get.mockResolvedValue([{ routeId: 1, name: "Choreo", path: "/products/choreo", publishedSections: 2 }, "junk"]);
    const { result } = renderHook(() => useJourneyProducts(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.get.mock.calls[0][0]).toMatch(/\/journey\/products$/);
    expect(mocks.get.mock.calls[0][1]).toBe("tok");
    expect(result.current.data).toEqual([{ routeId: 1, name: "Choreo", path: "/products/choreo", publishedSections: 2 }]);
  });

  it("asks for one product's published journey and reads a wrong shape as nothing to draw, not a crash", async () => {
    mocks.get.mockResolvedValue({ routeId: 3, name: "Choreo", stages: "oops" });
    const { result } = renderHook(() => useJourney(3), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.get.mock.calls[0][0]).toMatch(/\/journey\/products\/3$/);
    expect(result.current.data).toEqual({ routeId: 3, name: "Choreo", stages: [] });
  });

  it("gives null for a product that is not there, and fails on any other error", async () => {
    mocks.get.mockRejectedValueOnce(httpError(404));
    const missing = renderHook(() => useJourney(3), { wrapper });
    await waitFor(() => expect(missing.result.current.isSuccess).toBe(true));
    expect(missing.result.current.data).toBeNull();
    client = new QueryClient();
    mocks.get.mockRejectedValue(httpError(400));
    const bad = renderHook(() => useJourney(3), { wrapper });
    await waitFor(() => expect(bad.result.current.isError).toBe(true));
  });

  it("fails, rather than saying there is no journey, when a successful answer cannot be read", async () => {
    mocks.get.mockResolvedValue({});
    const seller = renderHook(() => useJourney(3), { wrapper });
    await waitFor(() => expect(seller.result.current.isError).toBe(true), { timeout: 5000 });
    expect(seller.result.current.data).toBeUndefined();
    client = new QueryClient();
    const admin = renderHook(() => useAdminJourney(3, true), { wrapper });
    await waitFor(() => expect(admin.result.current.isError).toBe(true), { timeout: 5000 });
  });

  it("asks for nothing without a product, or when not signed in", async () => {
    const noProduct = renderHook(() => useJourney(null), { wrapper });
    mocks.ready = false;
    const products = renderHook(() => useJourneyProducts(), { wrapper });
    const admin = renderHook(() => useAdminJourney(3, true), { wrapper });
    // The query function waits for the access token before it asks, so let that pass before checking: without the guards these would be fetching.
    await act(async () => {});
    for (const hook of [noProduct, products, admin]) expect(hook.result.current.fetchStatus).toBe("idle");
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it("reads the admin journey only when asked to, and always fresh", async () => {
    mocks.get.mockResolvedValue({ routeId: 3, productName: "Choreo", sections: [section(), { nope: 1 }] });
    const off = renderHook(() => useAdminJourney(3, false), { wrapper });
    await act(async () => {});
    expect(off.result.current.fetchStatus).toBe("idle");
    expect(mocks.get).not.toHaveBeenCalled();
    const { result } = renderHook(() => useAdminJourney(3, true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.get.mock.calls[0][0]).toMatch(/\/admin\/journey\/products\/3$/);
    expect(result.current.data?.sections).toHaveLength(1);
  });
});

describe("changing a journey", () => {
  it("adds a section to a stage and gives back the new section", async () => {
    mocks.post.mockResolvedValue(section({ status: "empty", draft: null }));
    const { result } = renderHook(() => useAddJourneySection(), { wrapper });
    let made;
    await act(async () => { made = await result.current.mutateAsync({ routeId: 3, stage: "pricing", title: "How pricing works", format: "table", prompt: " Compare ", showSources: false }); });
    expect(mocks.post.mock.calls[0][0]).toMatch(/\/admin\/journey\/products\/3\/sections$/);
    expect(mocks.post.mock.calls[0][2]).toEqual({ stage: "pricing", title: "How pricing works", format: "table", prompt: "Compare", showSources: false });
    expect(made).toMatchObject({ sectionId: 5 });
  });

  it("treats an answer that is not a section as a failure", async () => {
    mocks.post.mockResolvedValue({ nope: 1 });
    const { result } = renderHook(() => useAddJourneySection(), { wrapper });
    await act(async () => { await expect(result.current.mutateAsync({ routeId: 3, stage: "pricing", title: "T", format: "text", prompt: "", showSources: true })).rejects.toThrow(); });
  });

  it("renames, deletes, reorders and sets contents with the right address and body", async () => {
    mocks.put.mockResolvedValue(section());
    mocks.del.mockResolvedValue(undefined);
    const rename = renderHook(() => useUpdateJourneySection(), { wrapper });
    const remove = renderHook(() => useDeleteJourneySection(), { wrapper });
    const order = renderHook(() => useReorderJourneySections(), { wrapper });
    const contents = renderHook(() => useSetJourneyContents(), { wrapper });
    await act(async () => { await rename.result.current.mutateAsync({ sectionId: 5, title: "New" }); });
    await act(async () => { await remove.result.current.mutateAsync({ sectionId: 5 }); });
    await act(async () => { await order.result.current.mutateAsync({ routeId: 3, stage: "product", sectionIds: [2, 1] }); });
    await act(async () => { await contents.result.current.mutateAsync({ sectionId: 5, contentIds: [12, 13] }); });
    const puts = mocks.put.mock.calls.map((c) => [c[0].replace(/^.*\/admin/, "/admin"), c[2]]);
    expect(puts).toEqual([
      ["/admin/journey/sections/5", { title: "New" }],
      ["/admin/journey/products/3/order", { stage: "product", sectionIds: [2, 1] }],
      ["/admin/journey/sections/5/contents", { contentIds: [12, 13] }],
    ]);
    expect(mocks.del.mock.calls[0][0]).toMatch(/\/admin\/journey\/sections\/5$/);
  });

  it("sends nothing when not signed in", async () => {
    mocks.ready = false;
    const { result } = renderHook(() => useDeleteJourneySection(), { wrapper });
    await act(async () => { await expect(result.current.mutateAsync({ sectionId: 5 })).rejects.toThrow("isn't connected"); });
    expect(mocks.del).not.toHaveBeenCalled();
  });

  it("reads every journey list again after a change, even one that failed", async () => {
    const spy = vi.spyOn(client, "invalidateQueries");
    mocks.del.mockRejectedValue(httpError(500));
    const { result } = renderHook(() => useDeleteJourneySection(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ sectionId: 5 }).catch(() => undefined); });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["flight-deck-home", "u1", "journey"], refetchType: "all" });
  });
});

describe("writing and publishing", () => {
  it("starts the writing at once, with the instruction, and reads the section that is now being written", async () => {
    mocks.post.mockResolvedValue(section({ generation: { status: "generating" } }));
    const { result } = renderHook(() => useGenerateJourneySection(), { wrapper });
    let answer;
    await act(async () => { answer = await result.current.mutateAsync({ sectionId: 5, prompt: "  Stress cost ", edit: true }); });
    expect(mocks.post.mock.calls[0][0]).toMatch(/\/admin\/journey\/sections\/5\/generate$/);
    expect(mocks.post.mock.calls[0][2]).toEqual({ prompt: "Stress cost", edit: true, confirm: false });
    expect(mocks.post.mock.calls[0][4]).toBeUndefined();
    expect(answer).toMatchObject({ generation: { status: "generating" } });
  });

  it("sends no instruction and no revision by default", async () => {
    mocks.post.mockResolvedValue(section());
    const { result } = renderHook(() => useGenerateJourneySection(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ sectionId: 5 }); });
    expect(mocks.post.mock.calls[0][2]).toEqual({ prompt: null, edit: false, confirm: false });
  });

  it("goes back to the earlier draft", async () => {
    mocks.post.mockResolvedValue(section());
    const { result } = renderHook(() => useUndoJourneySection(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ sectionId: 5 }); });
    expect(mocks.post.mock.calls[0][0]).toMatch(/\/admin\/journey\/sections\/5\/undo$/);
  });

  it("asks again every few seconds while a section is being written or its contents are being summarised, and only then", async () => {
    mocks.get.mockResolvedValue({ routeId: 3, productName: "Choreo", sections: [section()] });
    const { result } = renderHook(() => useAdminJourney(3, true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const interval = (client.getQueryCache().findAll()[0].options as unknown as { refetchInterval: (query: unknown) => number | false }).refetchInterval;
    const journey = (summaries: unknown[], generation: unknown = { status: "idle" }) => ({ state: { data: { routeId: 3, productName: "", sections: [{ ...section(), generation, summaries }] } } });
    const read = (raw: ReturnType<typeof journey>) => ({ state: { data: { sections: raw.state.data.sections.map((x) => ({ generation: { status: (x.generation as { status: string }).status }, summaries: x.summaries.map((m) => ({ status: (m as { status: string }).status })) })) } } });
    expect(interval(read(journey([{ status: "summarizing" }])))).toBe(WRITING_POLL_MS);
    expect(interval(read(journey([], { status: "generating" })))).toBe(WRITING_POLL_MS);
    expect(interval(read(journey([{ status: "ready" }, { status: "failed" }])))).toBe(false);
  });

  it("fails when the answer is neither", async () => {
    mocks.post.mockResolvedValue({ nope: 1 });
    const { result } = renderHook(() => useGenerateJourneySection(), { wrapper });
    await act(async () => { await expect(result.current.mutateAsync({ sectionId: 5 })).rejects.toThrow(); });
  });

  it("publishes the draft that was previewed, by its own time", async () => {
    mocks.post.mockResolvedValue(section({ status: "published" }));
    const { result } = renderHook(() => usePublishJourneySection(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ sectionId: 5, generatedAt: "2026-12-08 10:00:00" }); });
    expect(mocks.post.mock.calls[0][0]).toMatch(/\/admin\/journey\/sections\/5\/publish$/);
    expect(mocks.post.mock.calls[0][2]).toEqual({ generatedAt: "2026-12-08 10:00:00" });
  });

  it("passes on a refusal because the draft changed (409) as it is", async () => {
    mocks.post.mockRejectedValue(httpError(409));
    const { result } = renderHook(() => usePublishJourneySection(), { wrapper });
    await act(async () => { await expect(result.current.mutateAsync({ sectionId: 5, generatedAt: "x" })).rejects.toMatchObject({ status: 409 }); });
  });

  it("takes a published section down", async () => {
    mocks.post.mockResolvedValue(section({ status: "draft" }));
    const { result } = renderHook(() => useUnpublishJourneySection(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ sectionId: 5 }); });
    expect(mocks.post.mock.calls[0][0]).toMatch(/\/admin\/journey\/sections\/5\/unpublish$/);
  });
});

describe("summarising long contents", () => {
  const plan = { limit: 400000, fullTotal: 600000, effectiveTotal: 600000, usesSummaries: true, fits: false, contents: [{ contentId: 12, title: "Guide", chars: 600000, state: "full", effectiveChars: 600000, minChars: 5000, canSummarize: true }] };

  it("starts summarising the chosen contents and reads the section that now shows it", async () => {
    mocks.post.mockResolvedValue(section({ summaries: [{ contentId: 12, status: "summarizing", partsDone: 0, partsTotal: 5 }] }));
    const { result } = renderHook(() => useSummarizeJourneyContents(), { wrapper });
    let answer: unknown;
    await act(async () => { answer = await result.current.mutateAsync({ sectionId: 5, contentIds: [12, 13] }); });
    expect(mocks.post.mock.calls[0][0]).toMatch(/\/admin\/journey\/sections\/5\/summarize$/);
    expect(mocks.post.mock.calls[0][2]).toEqual({ contentIds: [12, 13] });
    expect((answer as { summaries: unknown[] }).summaries).toHaveLength(1);
  });

  it("sends nothing when not signed in, and fails on an answer that is not a section", async () => {
    mocks.post.mockResolvedValue({ nope: 1 });
    const { result } = renderHook(() => useSummarizeJourneyContents(), { wrapper });
    await act(async () => { await expect(result.current.mutateAsync({ sectionId: 5, contentIds: [12] })).rejects.toThrow(); });
    mocks.ready = false;
    mocks.post.mockClear();
    const off = renderHook(() => useSummarizeJourneyContents(), { wrapper });
    await act(async () => { await expect(off.result.current.mutateAsync({ sectionId: 5, contentIds: [12] })).rejects.toThrow(); });
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it("asks how long the contents are and reads the answer", async () => {
    mocks.get.mockResolvedValue(plan);
    const { result } = renderHook(() => useJourneySizePlan(5, "sig"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.get.mock.calls[0][0]).toMatch(/\/admin\/journey\/sections\/5\/size$/);
    expect(result.current.data?.contents[0].title).toBe("Guide");
  });

  it("fails on an answer that is not a size check, rather than taking it for one that fits", async () => {
    mocks.get.mockResolvedValue({ fits: true });
    const { result } = renderHook(() => useJourneySizePlan(5, "sig"), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 8000 });
  });

  it("keeps the last answer on screen while the new check is made", async () => {
    mocks.get.mockResolvedValueOnce(plan);
    let release: (value: unknown) => void = () => undefined;
    mocks.get.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }));
    const { result, rerender } = renderHook(({ sig }) => useJourneySizePlan(5, sig), { wrapper, initialProps: { sig: "a" } });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    rerender({ sig: "b" });
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
    expect(result.current.data?.contents[0].title).toBe("Guide");
    expect(result.current.isPlaceholderData).toBe(true);
    await act(async () => { release({ ...plan, contents: [{ ...plan.contents[0], title: "New" }] }); });
    await waitFor(() => expect(result.current.data?.contents[0].title).toBe("New"));
  });

  it("asks again when the summaries change", async () => {
    mocks.get.mockResolvedValue(plan);
    const { result, rerender } = renderHook(({ sig }) => useJourneySizePlan(5, sig), { wrapper, initialProps: { sig: "a" } });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    rerender({ sig: "b" });
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
  });
});

describe("editing a draft by hand", () => {
  it("puts the block with the time of the draft that was edited, which is what the server's stale-draft check uses, and passes a 409 on as it is", async () => {
    mocks.put.mockResolvedValue(section());
    const { result } = renderHook(() => useEditJourneyDraft(), { wrapper });
    const block = { type: "text", paragraphs: ["Edited"], paragraphSources: [[1]] };
    let answer: unknown;
    await act(async () => { answer = await result.current.mutateAsync({ sectionId: 5, block, generatedAt: "2026-12-08 10:00:00" }); });
    expect(mocks.put.mock.calls[0][0]).toMatch(/\/admin\/journey\/sections\/5\/draft$/);
    expect(mocks.put.mock.calls[0][2]).toEqual({ block, generatedAt: "2026-12-08 10:00:00" });
    expect((answer as { sectionId: number }).sectionId).toBe(5);
    mocks.put.mockRejectedValue(httpError(409));
    await act(async () => { await expect(result.current.mutateAsync({ sectionId: 5, block, generatedAt: "2026-12-08 10:00:00" })).rejects.toBeInstanceOf(HttpError); });
  });
});

describe("a contents-only section", () => {
  it("saves its contents as the new draft, against the draft that was opened, and reads the section it gets back", async () => {
    mocks.put.mockResolvedValue(section({ format: "media" }));
    const { result } = renderHook(() => useSaveJourneyMedia(), { wrapper });
    const items = [{ kind: "content" as const, contentId: 12 }, { kind: "link" as const, title: "Tour", link: "https://vimeo.com/1" }];
    let answer: unknown;
    await act(async () => { answer = await result.current.mutateAsync({ sectionId: 5, items, generatedAt: "2026-12-08 10:00:00" }); });
    expect(mocks.put.mock.calls[0][0]).toMatch(/\/admin\/journey\/sections\/5\/media$/);
    expect(mocks.put.mock.calls[0][2]).toEqual({ items, generatedAt: "2026-12-08 10:00:00" });
    expect((answer as { format: string }).format).toBe("media");
  });

  it("sends no time when there was no draft, passes a refusal on as it is, and sends nothing when not signed in", async () => {
    mocks.put.mockResolvedValue(section());
    const { result } = renderHook(() => useSaveJourneyMedia(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ sectionId: 5, items: [{ kind: "content", contentId: 1 }], generatedAt: null }); });
    expect(mocks.put.mock.calls[0][2]).toEqual({ items: [{ kind: "content", contentId: 1 }], generatedAt: null });
    mocks.put.mockRejectedValue(httpError(409));
    await act(async () => { await expect(result.current.mutateAsync({ sectionId: 5, items: [{ kind: "content", contentId: 1 }], generatedAt: null })).rejects.toBeInstanceOf(HttpError); });
    mocks.ready = false;
    mocks.put.mockClear();
    const off = renderHook(() => useSaveJourneyMedia(), { wrapper });
    await act(async () => { await expect(off.result.current.mutateAsync({ sectionId: 5, items: [{ kind: "content", contentId: 1 }], generatedAt: null })).rejects.toThrow(); });
    expect(mocks.put).not.toHaveBeenCalled();
  });
});
