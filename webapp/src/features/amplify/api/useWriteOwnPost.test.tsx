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
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { OwnPost } from "./amplifyTypes";

const showError = vi.fn();
const showSuccess = vi.fn();
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedGet: vi.fn(),
  authedPost: vi.fn(),
  authedPostBlob: vi.fn(),
}));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "sub-1" }, retry: vi.fn() }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@config/apiConfig", () => ({
  amplifyServiceUrls: { ownPosts: "/own-posts", ownPostPhotos: "/own-posts/photos", myOwnPosts: "/me/own-posts" },
  isAmplifyBackendConfigured: () => true,
}));
vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showError, showSuccess }),
}));

import { HttpError, authedGet, authedPost, authedPostBlob } from "@api/http";
import { MY_OWN_POSTS, QUEUED_SHARE_POLL_MS, amplifyKey, useMyOwnPosts } from "./useAmplifyData";
import {
  OWN_POST_QUEUED_MESSAGE,
  PHOTO_UPLOAD_FAILED_MESSAGE,
  PHOTO_UPLOAD_RATE_LIMITED_MESSAGE,
  useWriteOwnPost,
} from "./useWriteOwnPost";

const RULES = { weeklyLimit: 3, usedThisWeek: 0, minLength: 0, maxLength: 3000, requiredText: null };
const post = (id: string, status: OwnPost["status"]): OwnPost => ({ id, status, requestedAt: "2026-12-08T10:00:00Z" });
const problem = (status: number, code: string) =>
  new HttpError("https://api.test/own-posts", status, JSON.stringify({ status, code }));

function setup() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnMount: false, refetchOnWindowFocus: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, wrapper };
}

async function withCachedOwnPosts(qc: QueryClient) {
  const load = vi.fn(async () => ({ items: [], rules: RULES }));
  await qc.fetchQuery({ queryKey: amplifyKey(MY_OWN_POSTS, "sub-1"), queryFn: load });
  return load;
}

describe("useWriteOwnPost", () => {
  beforeEach(() => vi.clearAllMocks());

  it("uploads the photo first, then sends only LinkedIn's image id and the alt text with the post", async () => {
    const { wrapper } = setup();
    vi.mocked(authedPostBlob).mockResolvedValue({ linkedinImageUrn: "urn:li:image:C4E10AQF_1" });
    vi.mocked(authedPost).mockResolvedValue(post("p1", "QUEUED"));
    const file = new File([new Uint8Array(10)], "team.png", { type: "image/png" });
    const { result } = renderHook(() => useWriteOwnPost(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ text: "Launch day #ChoreoLabs", requestId: "r-1", photos: [{ file, altText: " Team " }] });
    });
    expect(vi.mocked(authedPostBlob).mock.calls[0]).toEqual(["/own-posts/photos", "token", file, "image/png"]);
    expect(vi.mocked(authedPost).mock.calls[0]).toEqual([
      "/own-posts",
      "token",
      { text: "Launch day #ChoreoLabs", requestId: "r-1", photos: [{ linkedinImageUrn: "urn:li:image:C4E10AQF_1", altText: "Team" }] },
    ]);
  });

  it("uploads several photos one at a time in order and sends their ids in that order", async () => {
    const { wrapper } = setup();
    vi.mocked(authedPostBlob)
      .mockResolvedValueOnce({ linkedinImageUrn: "urn:li:image:A" })
      .mockResolvedValueOnce({ linkedinImageUrn: "urn:li:image:B" })
      .mockResolvedValueOnce({ linkedinImageUrn: "urn:li:image:C" });
    vi.mocked(authedPost).mockResolvedValue(post("p1", "QUEUED"));
    const files = ["a.png", "b.jpg", "c.png"].map((n) => new File([new Uint8Array(10)], n, { type: n.endsWith("jpg") ? "image/jpeg" : "image/png" }));
    const { result } = renderHook(() => useWriteOwnPost(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        text: "Launch day",
        requestId: "r-4",
        photos: [{ file: files[0], altText: "Stage" }, { file: files[1] }, { file: files[2], altText: "  " }],
      });
    });
    expect(vi.mocked(authedPostBlob).mock.calls.map((c) => c[2])).toEqual(files);
    expect(vi.mocked(authedPost).mock.calls[0][2]).toEqual({
      text: "Launch day",
      requestId: "r-4",
      photos: [{ linkedinImageUrn: "urn:li:image:A", altText: "Stage" }, { linkedinImageUrn: "urn:li:image:B" }, { linkedinImageUrn: "urn:li:image:C" }],
    });
  });

  it("doesn't queue the post when the photo upload fails", async () => {
    const { wrapper } = setup();
    vi.mocked(authedPostBlob).mockRejectedValue(problem(422, "INVALID_PHOTO"));
    const file = new File([new Uint8Array(10)], "team.png", { type: "image/png" });
    const { result } = renderHook(() => useWriteOwnPost(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ text: "x", requestId: "r-2", photos: [{ file }] }).catch(() => {});
    });
    expect(authedPost).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(showError).toHaveBeenCalledWith(
        "That photo couldn't be added. Use a JPEG or PNG up to 5 MB, or post without photos (photos may be off right now).",
      ),
    );
  });

  it("stops at the first photo that fails: the rest aren't uploaded, the post isn't sent, and the toast names the photo", async () => {
    const { wrapper } = setup();
    vi.mocked(authedPostBlob)
      .mockResolvedValueOnce({ linkedinImageUrn: "urn:li:image:A" })
      .mockRejectedValueOnce(problem(413, "PAYLOAD_TOO_LARGE"));
    const files = ["a.png", "b.png", "c.png"].map((n) => new File([new Uint8Array(10)], n, { type: "image/png" }));
    const { result } = renderHook(() => useWriteOwnPost(), { wrapper });
    await act(async () => {
      await result.current
        .mutateAsync({
          text: "x",
          requestId: "r-5",
          photos: files.map((file) => ({ file })),
          photoRules: { types: ["image/jpeg", "image/png", "image/gif"], maxBytes: 8 * 1024 * 1024 },
        })
        .catch(() => {});
    });
    expect(authedPostBlob).toHaveBeenCalledTimes(2);
    expect(authedPost).not.toHaveBeenCalled();
    await waitFor(() => expect(showError).toHaveBeenCalledWith("Photo 2 is too large. Use a JPEG, PNG or GIF up to 8 MB."));
  });

  it("treats an upload that answers without LinkedIn's image id as a failed upload", async () => {
    const { wrapper } = setup();
    vi.mocked(authedPostBlob).mockResolvedValueOnce({ linkedinImageUrn: "urn:li:image:A" }).mockResolvedValueOnce({});
    const files = ["a.png", "b.png"].map((n) => new File([new Uint8Array(10)], n, { type: "image/png" }));
    const { result } = renderHook(() => useWriteOwnPost(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ text: "x", requestId: "r-6", photos: files.map((file) => ({ file })) }).catch(() => {});
    });
    expect(authedPost).not.toHaveBeenCalled();
    await waitFor(() => expect(showError).toHaveBeenCalledWith(PHOTO_UPLOAD_FAILED_MESSAGE));
  });

  it("says to try later when photo uploads are refused for being too many (429)", async () => {
    const { wrapper } = setup();
    vi.mocked(authedPostBlob).mockRejectedValue(problem(429, "RATE_LIMITED"));
    const file = new File([new Uint8Array(10)], "team.png", { type: "image/png" });
    const { result } = renderHook(() => useWriteOwnPost(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ text: "x", requestId: "r-7", photos: [{ file }] }).catch(() => {});
    });
    await waitFor(() => expect(showError).toHaveBeenCalledWith(PHOTO_UPLOAD_RATE_LIMITED_MESSAGE));
  });

  it("words a 413 from POST /own-posts as the post being too large, not a photo", async () => {
    const { wrapper } = setup();
    vi.mocked(authedPost).mockRejectedValue(problem(413, "PAYLOAD_TOO_LARGE"));
    const { result } = renderHook(() => useWriteOwnPost(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ text: "x", requestId: "r-8" }).catch(() => {});
    });
    await waitFor(() => expect(showError).toHaveBeenCalledWith("Your post is too large to send. Shorten it and try again."));
  });

  it.each([
    ["no answer", new TypeError("Failed to fetch")],
    ["a 503", problem(503, "DEPENDENCY_UNAVAILABLE")],
  ])("after %s on the photo upload: says the post wasn't sent, not that it may be on its way", async (_, err) => {
    const { qc, wrapper } = setup();
    const load = await withCachedOwnPosts(qc);
    vi.mocked(authedPostBlob).mockRejectedValue(err);
    const file = new File([new Uint8Array(10)], "team.png", { type: "image/png" });
    const { result } = renderHook(() => useWriteOwnPost(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ text: "x", requestId: "r-3", photos: [{ file }] }).catch(() => {});
    });
    expect(authedPost).not.toHaveBeenCalled();
    expect(showError).toHaveBeenCalledWith(PHOTO_UPLOAD_FAILED_MESSAGE);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("sends the text and the draft's request id to POST /own-posts, thanks the caller and rereads their posts", async () => {
    const { qc, wrapper } = setup();
    const load = await withCachedOwnPosts(qc);
    vi.mocked(authedPost).mockResolvedValue(post("p1", "QUEUED"));
    const { result } = renderHook(() => useWriteOwnPost(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ text: "We shipped it #ChoreoLabs", requestId: "r-1" });
    });
    expect(vi.mocked(authedPost).mock.calls[0]).toEqual([
      "/own-posts",
      "token",
      { text: "We shipped it #ChoreoLabs", requestId: "r-1" },
    ]);
    expect(showSuccess).toHaveBeenCalledWith(OWN_POST_QUEUED_MESSAGE);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["no answer", new TypeError("Failed to fetch"), "It may already be on its way. Check Your posts before posting again.", 2],
    ["a 504", problem(504, "DEPENDENCY_UNAVAILABLE"), "It may already be on its way. Check Your posts before posting again.", 2],
    ["the weekly limit", problem(429, "WEEKLY_LIMIT_REACHED"), "You've posted this week's own posts through Amplify. Try again in a few days.", 2],
    ["the same text still queued", problem(409, "DUPLICATE_ACTION"), "This post is already on its way to LinkedIn.", 2],
    ["a too-short text", problem(422, "POST_TEXT_TOO_SHORT"), "Your post is too short. Add a few more words.", 1],
  ])("after %s: says what happened, and rereads the caller's posts when they may have changed", async (_, err, message, loads) => {
    const { qc, wrapper } = setup();
    const load = await withCachedOwnPosts(qc);
    vi.mocked(authedPost).mockRejectedValue(err);
    const { result } = renderHook(() => useWriteOwnPost(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ text: "x", requestId: "r-1" }).catch(() => undefined);
    });
    expect(showError).toHaveBeenCalledWith(message);
    expect(load).toHaveBeenCalledTimes(loads);
  });

  it("still reports the outcome after the dialog has gone", async () => {
    const { wrapper } = setup();
    let answer: (p: OwnPost) => void = () => {};
    vi.mocked(authedPost).mockReturnValue(new Promise<OwnPost>((resolve) => (answer = resolve)));
    const { result, unmount } = renderHook(() => useWriteOwnPost(), { wrapper });
    act(() => result.current.mutate({ text: "x", requestId: "r-1" }));
    unmount();
    await act(async () => answer(post("p1", "QUEUED")));
    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith(OWN_POST_QUEUED_MESSAGE));
  });
});

describe("useMyOwnPosts", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads GET /me/own-posts under the shared key", async () => {
    const { qc, wrapper } = setup();
    vi.mocked(authedGet).mockResolvedValue({ items: [post("p1", "PUBLISHED")], rules: RULES });
    const { result } = renderHook(() => useMyOwnPosts(), { wrapper });
    await waitFor(() => expect(result.current.data?.items[0].status).toBe("PUBLISHED"));
    expect(vi.mocked(authedGet).mock.calls[0][0]).toBe("/me/own-posts");
    expect(qc.getQueryData(["amplify", "my-own-posts", "sub-1"])).toEqual(result.current.data);
  });

  it("checks again every 30 s while a post is posting, and refetches the boards once it's on LinkedIn", async () => {
    vi.useFakeTimers();
    const { qc, wrapper } = setup();
    const loadMine = vi.fn(async () => ({}));
    await qc.fetchQuery({ queryKey: ["amplify", "my-points", "sub-1", "ALL"], queryFn: loadMine });
    vi.mocked(authedGet)
      .mockResolvedValueOnce({ items: [post("p1", "QUEUED")], rules: RULES })
      .mockResolvedValue({ items: [post("p1", "PUBLISHED")], rules: RULES });
    const { unmount } = renderHook(() => useMyOwnPosts(), { wrapper });
    try {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(authedGet).toHaveBeenCalledTimes(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(QUEUED_SHARE_POLL_MS);
      });
      expect(authedGet).toHaveBeenCalledTimes(2);
      expect(loadMine).toHaveBeenCalledTimes(2);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(QUEUED_SHARE_POLL_MS * 4);
      });
      expect(authedGet).toHaveBeenCalledTimes(2);
    } finally {
      unmount();
      vi.useRealTimers();
    }
  });
});
