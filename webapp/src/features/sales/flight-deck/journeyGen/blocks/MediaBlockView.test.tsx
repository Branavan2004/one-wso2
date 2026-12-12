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
import { fireEvent, render, screen, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ blocked: [] as string[], blockedLoading: false, check: { data: undefined as undefined | { status: string }, isPending: false }, checked: [] as (string | null)[] }));
vi.mock("../../api/useLinkCheck", () => ({
  useBlockedFrames: () => ({ data: mocks.blocked, isLoading: mocks.blockedLoading }),
  useLinkCheck: (link: string | null) => { mocks.checked.push(link); return link === null ? { data: undefined, isPending: false } : mocks.check; },
}));

vi.mock("../../flight/art", async (original) => ({ ...(await original<typeof import("../../flight/art")>()), FlightScene: ({ scene }: { scene: string }) => <i data-testid="scene" data-scene={scene} /> }));

import MediaBlockView from "./MediaBlockView";
import type { MediaItem } from "../blockShapes";

const link = (title: string, address: string, picture = ""): MediaItem => ({ kind: "link", title, link: address, contentType: "", contentSubtype: "", picture, available: true });
const content = (contentId: number, title: string, address: string, contentType: string, over: Partial<MediaItem> = {}): MediaItem => ({ kind: "content", contentId, title, link: address, contentType, contentSubtype: "", picture: "", available: true, ...over });

beforeEach(() => {
  mocks.blocked = [];
  mocks.blockedLoading = false;
  mocks.check = { data: undefined, isPending: false };
  mocks.checked = [];
});

describe("the contents of a contents-only section", () => {
  it("shows a video large, in a frame, with its title above it", () => {
    render(<MediaBlockView items={[link("Product tour", "https://www.youtube.com/watch?v=abcdefghijk")]} />);
    const frame = screen.getByTitle("Product tour");
    expect(frame).toHaveAttribute("src", "https://www.youtube.com/embed/abcdefghijk");
    expect(frame.tagName).toBe("IFRAME");
    expect(screen.getByText("Product tour", { selector: "figcaption" })).toBeInTheDocument();
  });

  it("frames it the safe way: sandboxed, lazily, with no referrer for pages and a short one for YouTube", () => {
    render(<MediaBlockView items={[link("Tour", "https://www.youtube.com/watch?v=abcdefghijk"), link("Slides", "https://docs.google.com/presentation/d/abc123/edit")]} />);
    const tour = screen.getByTitle("Tour");
    const slides = screen.getByTitle("Slides");
    for (const frame of [tour, slides]) {
      expect(frame).toHaveAttribute("sandbox", "allow-same-origin allow-scripts allow-presentation allow-forms");
      expect(frame).toHaveAttribute("loading", "lazy");
    }
    expect(tour).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    expect(slides).toHaveAttribute("referrerpolicy", "no-referrer");
  });

  it("shows a Vimeo video, and a Library content by what the Library says it is", () => {
    render(<MediaBlockView items={[link("Demo", "https://vimeo.com/123456"), content(7, "Webinar", "https://youtu.be/abcdefghijk", "youtube")]} />);
    expect(screen.getByTitle("Demo")).toHaveAttribute("src", "https://player.vimeo.com/video/123456");
    expect(screen.getByTitle("Webinar")).toHaveAttribute("src", "https://www.youtube.com/embed/abcdefghijk");
  });

  it("shows the contents one after another, in the order they were given", () => {
    render(<MediaBlockView items={[link("First", "https://vimeo.com/1"), link("Second", "https://vimeo.com/2"), link("Third", "https://vimeo.com/3")]} />);
    expect(screen.getAllByTestId("media-item").map((el) => within(el).getByText(/First|Second|Third/, { selector: "figcaption" }).textContent)).toEqual(["First", "Second", "Third"]);
  });

  it("opens it in a new window without letting the page it opens reach this one", () => {
    render(<MediaBlockView items={[link("Tour", "https://www.youtube.com/watch?v=abcdefghijk")]} />);
    const open = screen.getByRole("link", { name: /Open in New Window/ });
    expect(open).toHaveAttribute("href", "https://www.youtube.com/watch?v=abcdefghijk");
    expect(open).toHaveAttribute("target", "_blank");
    expect(open).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("checks a page before framing it, and says so while it waits", () => {
    mocks.check = { data: undefined, isPending: true };
    render(<MediaBlockView items={[link("Guide", "https://example.com/guide")]} />);
    expect(screen.getByLabelText("Checking the link")).toBeInTheDocument();
    expect(screen.queryByTitle("Guide")).not.toBeInTheDocument();
    expect(mocks.checked).toContain("https://example.com/guide");
  });

  it("does not ask about a link until the list of sites that can't be framed is known", () => {
    mocks.blockedLoading = true;
    render(<MediaBlockView items={[link("Wiki", "https://wiki.example.com/page")]} />);
    expect(screen.getByLabelText("Checking the link")).toBeInTheDocument();
    expect(mocks.checked.every((c) => c === null)).toBe(true);
  });

  it("frames a page the check allows", () => {
    mocks.check = { data: { status: "SUCCESS" }, isPending: false };
    render(<MediaBlockView items={[link("Guide", "https://example.com/guide")]} />);
    expect(screen.getByTitle("Guide")).toHaveAttribute("src", "https://example.com/guide");
  });

  it("says why a page can't be shown here, and still offers to open it", () => {
    mocks.check = { data: { status: "RESTRICTED" }, isPending: false };
    const { unmount } = render(<MediaBlockView items={[link("Guide", "https://example.com/guide")]} />);
    expect(screen.getByRole("status")).toHaveTextContent("This site doesn't allow itself to be shown inside another page.");
    expect(screen.queryByTitle("Guide")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Open in New Window/ }).length).toBeGreaterThan(0);
    unmount();
    mocks.check = { data: { status: "BROKEN" }, isPending: false };
    render(<MediaBlockView items={[link("Guide", "https://example.com/guide")]} />);
    expect(screen.getByRole("status")).toHaveTextContent("This link can't be reached right now");
  });

  it("opens a content from a site that can't be framed in a new window, without asking the site", () => {
    mocks.blocked = ["wiki.example.com"];
    render(<MediaBlockView items={[link("Wiki", "https://wiki.example.com/page")]} />);
    expect(screen.getByRole("status")).toHaveTextContent("This content opens in a new window.");
    expect(mocks.checked.every((c) => c === null)).toBe(true);
    expect(screen.queryByTitle("Wiki")).not.toBeInTheDocument();
  });

  it("never frames an address that is not https", () => {
    render(<MediaBlockView items={[link("Old", "http://example.com/old"), link("Script", "javascript:alert(1)")]} />);
    expect(screen.queryByTitle("Old")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Script")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open in New Window/ })).not.toBeInTheDocument();
  });

  it("tells an admin that a content is not available any more, with no frame and no way to open it", () => {
    render(<MediaBlockView items={[content(9, "Gone", "", "", { available: false })]} />);
    expect(screen.getByText(/This content isn't available any more/)).toBeInTheDocument();
    expect(screen.queryByTitle("Gone")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open in New Window/ })).not.toBeInTheDocument();
  });

  describe("a content that can't be framed", () => {
    const blockedPage = (picture: string) => { mocks.blocked = ["wiki.example.com"]; return link("Wiki", "https://wiki.example.com/page", picture); };

    it("shows the cover picture the admin chose from the library, behind the way to open it", () => {
      render(<MediaBlockView items={[blockedPage("scene:radar")]} />);
      const cover = screen.getByTestId("media-cover");
      expect(within(cover).getByTestId("scene")).toHaveAttribute("data-scene", "radar");
      expect(within(cover).getByText("This content opens in a new window.")).toBeInTheDocument();
      expect(within(cover).getByRole("link", { name: /Open in New Window/ })).toHaveAttribute("href", "https://wiki.example.com/page");
    });

    it("shows a picture from an address the admin gave", () => {
      render(<MediaBlockView items={[blockedPage("https://img.example.com/cover.png")]} />);
      const image = screen.getByTestId("media-cover").querySelector("img");
      expect(image).toHaveAttribute("src", "https://img.example.com/cover.png");
      expect(image).toHaveAttribute("referrerpolicy", "no-referrer");
    });

    it("falls back to a library picture when the picture address can't be loaded", () => {
      render(<MediaBlockView items={[blockedPage("https://img.example.com/missing.png")]} />);
      const cover = screen.getByTestId("media-cover");
      fireEvent.error(cover.querySelector("img") as HTMLImageElement);
      expect(cover.querySelector("img")).toBeNull();
      expect(within(cover).getByTestId("scene")).toBeInTheDocument();
    });

    it("picks a library picture by itself when the admin chose none, the same one every time", () => {
      const first = render(<MediaBlockView items={[blockedPage("")]} />);
      const scene = within(screen.getByTestId("media-cover")).getByTestId("scene").getAttribute("data-scene");
      expect(scene).toBeTruthy();
      first.unmount();
      render(<MediaBlockView items={[blockedPage("")]} />);
      expect(within(screen.getByTestId("media-cover")).getByTestId("scene")).toHaveAttribute("data-scene", scene as string);
    });

    it("uses the picture of a Library content (its own thumbnail)", () => {
      mocks.blocked = ["lms.example.com"];
      render(<MediaBlockView items={[content(4, "Course", "https://lms.example.com/c/4", "external", { picture: "scene:deck" })]} />);
      expect(within(screen.getByTestId("media-cover")).getByTestId("scene")).toHaveAttribute("data-scene", "deck");
    });

    it("treats a picture it can't read as no choice, never as an address to load", () => {
      render(<MediaBlockView items={[blockedPage("javascript:alert(1)")]} />);
      const cover = screen.getByTestId("media-cover");
      expect(cover.querySelector("img")).toBeNull();
      expect(within(cover).getByTestId("scene")).toBeInTheDocument();
    });

    it("shows the cover when the site refuses the check, too", () => {
      mocks.check = { data: { status: "RESTRICTED" }, isPending: false };
      render(<MediaBlockView items={[link("Guide", "https://example.com/guide", "scene:climb")]} />);
      expect(within(screen.getByTestId("media-cover")).getByTestId("scene")).toHaveAttribute("data-scene", "climb");
      expect(screen.getByTestId("media-cover")).toHaveTextContent("This site doesn't allow itself to be shown inside another page.");
    });
  });
});
