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

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { OwnPost } from "../api/amplifyTypes";

const h = vi.hoisted(() => ({
  mine: { data: undefined as { items: OwnPost[] } | undefined, isError: false, error: null as unknown, refetch: () => {} },
}));
vi.mock("../api/useAmplifyData", () => ({ useMyOwnPosts: () => h.mine }));

import MyOwnPostsPanel from "./MyOwnPostsPanel";

const post = (id: string, extra: Partial<OwnPost>): OwnPost => ({
  id,
  status: "QUEUED",
  requestedAt: "2026-12-08T10:00:00Z",
  ...extra,
});

describe("MyOwnPostsPanel", () => {
  it("shows nothing until the caller has written a post", () => {
    h.mine = { ...h.mine, data: { items: [] }, isError: false };
    const { container } = render(<MyOwnPostsPanel />);
    expect(container.textContent).toBe("");
  });

  it("lists each post with where it is, the LinkedIn link once posted, and why one wasn't posted", () => {
    h.mine = {
      ...h.mine,
      isError: false,
      data: {
        items: [
          post("p1", {}),
          post("p2", { status: "PUBLISHED", linkedinUrl: "https://www.linkedin.com/feed/update/urn:li:share:7/" }),
          post("p3", { status: "FAILED", failureReason: "NEEDS_RECONNECT" }),
        ],
      },
    };
    render(<MyOwnPostsPanel />);
    const items = screen.getAllByRole("listitem");
    expect(items[0].textContent).toContain("Posting");
    expect(items[1].textContent).toContain("On LinkedIn");
    expect(screen.getByRole("link", { name: /Open on LinkedIn/ }).getAttribute("href")).toBe(
      "https://www.linkedin.com/feed/update/urn:li:share:7/",
    );
    expect(items[2].textContent).toContain("Not posted");
    expect(items[2].textContent).toContain("Your LinkedIn link expired. Link it again, then write the post again.");
  });

  it("says LinkedIn couldn't be reached when a failed post has no reason", () => {
    h.mine = { ...h.mine, isError: false, data: { items: [post("p5", { status: "FAILED", failureReason: null })] } };
    render(<MyOwnPostsPanel />);
    expect(screen.getByRole("listitem").textContent).toContain("LinkedIn couldn't be reached. Write the post again later.");
  });

  it("marks a post with a photo, and asks to post again when LinkedIn refused the photo", () => {
    h.mine = {
      ...h.mine,
      isError: false,
      data: {
        items: [
          post("p6", { status: "PUBLISHED", hasPhoto: true }),
          post("p8", { status: "PUBLISHED", hasPhoto: true, photoCount: 3 }),
          post("p7", { status: "FAILED", failureReason: "PROVIDER_REJECTED", hasPhoto: true, photoRefused: true }),
          post("p6", { status: "FAILED", failureReason: "PROVIDER_REJECTED", hasPhoto: true, photoCount: 3, photoRefused: true }),
        ],
      },
    };
    render(<MyOwnPostsPanel />);
    const items = screen.getAllByRole("listitem");
    expect(items[0].textContent).toContain("With photo");
    expect(items[1].textContent).toContain("With 3 photos");
    expect(items[2].textContent).toContain("LinkedIn didn't take the photo (it may have expired). Post it again.");
    expect(items[3].textContent).toContain("LinkedIn didn't take the photos (they may have expired). Post it again.");
    expect(items[3].textContent).toContain("With 3 photos");
  });

  it("never links outside LinkedIn", () => {
    h.mine = {
      ...h.mine,
      isError: false,
      data: { items: [post("p4", { status: "PUBLISHED", linkedinUrl: "https://evil.example/x" })] },
    };
    render(<MyOwnPostsPanel />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says when the posts can't be loaded", () => {
    h.mine = { ...h.mine, data: undefined, isError: true, error: new Error("down") };
    render(<MyOwnPostsPanel />);
    expect(screen.getByRole("alert").textContent).toContain("Couldn't load the posts you wrote in Amplify.");
  });
});
