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
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.setConfig({ testTimeout: 30_000 });

const mocks = vi.hoisted(() => ({
  rows: [] as unknown[],
  loaded: true,
  failed: false,
  hasNext: false,
  fetchNextPage: vi.fn(),
  refetch: vi.fn(),
  onSubmit: vi.fn(),
  onClose: vi.fn(),
}));
vi.mock("../../admin/useAdminContent", () => ({
  useAdminContentPicker: () => ({ data: mocks.loaded ? { pages: [{ items: mocks.rows, total: mocks.rows.length }] } : undefined, isError: mocks.failed, hasNextPage: mocks.hasNext, isFetchingNextPage: false, fetchNextPage: mocks.fetchNextPage, refetch: mocks.refetch }),
}));
vi.mock("../../api/useLinkCheck", () => ({ useBlockedFrames: () => ({ data: [] }) }));

import JourneyMediaDialog from "./JourneyMediaDialog";
import type { MediaItem } from "../blockShapes";

const row = (contentId: number, description: string, contentType = "youtube") => ({ contentId, description, contentType, contentSubtype: null });
const linkItem = (title: string, link: string, picture = ""): MediaItem => ({ kind: "link", title, link, contentType: "", contentSubtype: "", picture, available: true });
const contentItem = (contentId: number, title: string, available = true): MediaItem => ({ kind: "content", contentId, title, link: "https://x.example.com", contentType: "external", contentSubtype: "", picture: "", available });

const show = (initial: MediaItem[] = []) => render(<JourneyMediaDialog sectionTitle="Demos" initial={initial} onSubmit={mocks.onSubmit} onClose={mocks.onClose} />);
const list = () => within(screen.getByRole("list", { name: "Contents of this section" })).getAllByRole("listitem");

beforeEach(() => {
  mocks.onSubmit.mockReset();
  mocks.onClose.mockReset();
  mocks.onSubmit.mockResolvedValue(null);
  mocks.rows = [row(1, "Product tour"), row(2, "Security webinar"), row(3, "Pricing deck", "slides")];
  mocks.loaded = true;
  mocks.failed = false;
  mocks.hasNext = false;
  mocks.fetchNextPage.mockReset();
  mocks.refetch.mockReset();
});

describe("choosing the contents of a contents-only section", () => {
  it("starts empty, and will not save nothing", () => {
    show();
    expect(screen.getByText("Nothing yet. Add a content or a link below.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save as the new draft" })).toBeDisabled();
  });

  it("starts from what the draft already shows, a content that is gone marked", () => {
    show([linkItem("Intro", "https://vimeo.com/1"), contentItem(5, "Old deck", false)]);
    expect(list().map((li) => li.textContent)).toEqual([expect.stringContaining("Intro"), expect.stringContaining("Old deck")]);
    expect(screen.getByText("Not available any more: remove it.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save as the new draft" })).toBeDisabled();
  });

  it("adds a Library content once, and says it is added", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "Add Product tour" }));
    expect(list()).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Added: Product tour" })).toHaveAttribute("aria-disabled", "true");
    expect(within(list()[0]).getByText("Library")).toBeInTheDocument();
  });

  it("adds a link with a title, shows how it will be shown, and clears the form", async () => {
    show();
    await userEvent.type(screen.getByRole("textbox", { name: "Title" }), "Customer story");
    await userEvent.type(screen.getByRole("textbox", { name: "Address (https://…)" }), "https://www.youtube.com/watch?v=abcdefghijk");
    expect(screen.getByText("It will be shown large on the page. It is saved with the others when you click Save.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add this link" }));
    expect(list()).toHaveLength(1);
    expect(within(list()[0]).getByText("Link")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "Address (https://…)" })).toHaveValue("");
  });

  it("says what happens to a page that may not allow framing", async () => {
    show();
    await userEvent.type(screen.getByRole("textbox", { name: "Title" }), "Guide");
    await userEvent.type(screen.getByRole("textbox", { name: "Address (https://…)" }), "https://example.com/guide");
    expect(screen.getByText("It will be shown large if the site allows it, and otherwise opens in a new window. It is saved with the others when you click Save.")).toBeInTheDocument();
  });

  it.each(["http://example.com", "javascript:alert(1)", "example.com", "https://exa mple.com"])("will not add the address %s", async (address) => {
    show();
    await userEvent.type(screen.getByRole("textbox", { name: "Title" }), "Bad");
    await userEvent.type(screen.getByRole("textbox", { name: "Address (https://…)" }), address);
    expect(screen.getByText("The address must start with https:// and have no spaces.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add this link" })).toBeDisabled();
  });

  it("saves a link that is typed in without a click on Add this link, after the others", async () => {
    show([contentItem(5, "Webinar")]);
    await userEvent.type(screen.getByRole("textbox", { name: "Title" }), "Drive video");
    await userEvent.type(screen.getByRole("textbox", { name: "Address (https://…)" }), "https://drive.google.com/file/d/test-file-id/view?usp=sharing");
    expect(screen.getByText(/It is saved with the others when you click Save/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
    await waitFor(() => expect(mocks.onSubmit).toHaveBeenCalledWith([{ kind: "content", contentId: 5 }, { kind: "link", title: "Drive video", link: "https://drive.google.com/file/d/test-file-id/view?usp=sharing" }]));
  });

  it("saves a first link on its own, with nothing from the Library", async () => {
    show();
    expect(screen.getByRole("button", { name: "Save as the new draft" })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: "Title" }), "Tour");
    await userEvent.type(screen.getByRole("textbox", { name: "Address (https://…)" }), "https://vimeo.com/1");
    await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
    await waitFor(() => expect(mocks.onSubmit).toHaveBeenCalledWith([{ kind: "link", title: "Tour", link: "https://vimeo.com/1" }]));
  });

  it("does not drop a half-finished link quietly: it asks for the link to be finished or cleared", async () => {
    show([linkItem("Intro", "https://vimeo.com/1")]);
    await userEvent.type(screen.getByRole("textbox", { name: "Address (https://…)" }), "https://vimeo.com/2");
    expect(screen.getByText(/The link above is not finished/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save as the new draft" })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: "Title" }), "Second");
    expect(screen.queryByText(/The link above is not finished/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save as the new draft" })).toBeEnabled();
  });

  it("does not save a link with a wrong address along with the rest", async () => {
    show([linkItem("Intro", "https://vimeo.com/1")]);
    await userEvent.type(screen.getByRole("textbox", { name: "Title" }), "Bad");
    await userEvent.type(screen.getByRole("textbox", { name: "Address (https://…)" }), "http://example.com");
    expect(screen.getByRole("button", { name: "Save as the new draft" })).toBeDisabled();
  });

  it("will not take a thirteenth item through the typed link", async () => {
    show(Array.from({ length: 12 }, (_, i) => linkItem(`Video ${i + 1}`, `https://vimeo.com/${i + 1}`)));
    await userEvent.type(screen.getByRole("textbox", { name: "Title" }), "One more");
    await userEvent.type(screen.getByRole("textbox", { name: "Address (https://…)" }), "https://vimeo.com/99");
    expect(screen.getByText(/That is more than 12/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save as the new draft" })).toBeDisabled();
  });

  describe("the cover picture of a link", () => {
    const fill = async (title = "Wiki page") => {
      await userEvent.type(screen.getByRole("textbox", { name: "Title" }), title);
      await userEvent.type(screen.getByRole("textbox", { name: "Address (https://…)" }), "https://wiki.example.com/page");
    };

    it("offers the same choices as a Library content: default, the image library, or a picture address", () => {
      show();
      const group = screen.getByRole("group", { name: /Where the picture comes from/ });
      expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual(["Default", "Image library", "Picture address"]);
      expect(screen.getByText("Cover picture of the new link, shown if it can't be shown on the page")).toBeInTheDocument();
      expect(screen.getByText("A picture from the image library is picked for it.")).toBeInTheDocument();
    });

    it("saves a link with no picture chosen without one", async () => {
      show();
      await fill();
      await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
      await waitFor(() => expect(mocks.onSubmit).toHaveBeenCalledWith([{ kind: "link", title: "Wiki page", link: "https://wiki.example.com/page" }]));
    });

    it("saves the library picture that was chosen", async () => {
      show();
      await fill();
      await userEvent.click(screen.getByRole("button", { name: "Image library" }));
      await userEvent.click(screen.getAllByRole("radio")[2]);
      expect(screen.getAllByRole("radio")[2]).toHaveAttribute("aria-checked", "true");
      await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
      await waitFor(() => expect(mocks.onSubmit).toHaveBeenCalledWith([{ kind: "link", title: "Wiki page", link: "https://wiki.example.com/page", picture: expect.stringMatching(/^scene:[a-z]+$/) }]));
    });

    it("saves a picture address, and will not save one that is not https", async () => {
      show();
      await fill();
      await userEvent.click(screen.getByRole("button", { name: "Picture address" }));
      await userEvent.type(screen.getByRole("textbox", { name: "Picture address" }), "http://img.example.com/a.png");
      expect(screen.getByText("The picture address must start with https:// and have no spaces.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save as the new draft" })).toBeDisabled();
      await userEvent.clear(screen.getByRole("textbox", { name: "Picture address" }));
      await userEvent.type(screen.getByRole("textbox", { name: "Picture address" }), "https://img.example.com/a.png");
      await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
      await waitFor(() => expect(mocks.onSubmit).toHaveBeenCalledWith([{ kind: "link", title: "Wiki page", link: "https://wiki.example.com/page", picture: "https://img.example.com/a.png" }]));
    });

    it("starts the picture choice again for the next link", async () => {
      show();
      await fill();
      await userEvent.click(screen.getByRole("button", { name: "Picture address" }));
      await userEvent.type(screen.getByRole("textbox", { name: "Picture address" }), "https://img.example.com/a.png");
      await userEvent.click(screen.getByRole("button", { name: "Add this link" }));
      expect(screen.queryByRole("textbox", { name: "Picture address" })).not.toBeInTheDocument();
      expect(screen.getByText("A picture from the image library is picked for it.")).toBeInTheDocument();
    });

    it("keeps the picture of a link that is already in the section, and lets it be changed", async () => {
      show([linkItem("Wiki", "https://wiki.example.com/page", "https://img.example.com/a.png")]);
      expect(screen.getByRole("button", { name: "Cover picture of Wiki" })).toHaveTextContent("Picture ✓");
      await userEvent.click(screen.getByRole("button", { name: "Cover picture of Wiki" }));
      const picker = within(list()[0]);
      await userEvent.clear(picker.getByRole("textbox", { name: "Picture address" }));
      await userEvent.type(picker.getByRole("textbox", { name: "Picture address" }), "https://img.example.com/b.png");
      await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
      await waitFor(() => expect(mocks.onSubmit).toHaveBeenCalledWith([{ kind: "link", title: "Wiki", link: "https://wiki.example.com/page", picture: "https://img.example.com/b.png" }]));
    });

    it("tells two picture choices on one screen apart, by name", async () => {
      show([linkItem("Wiki", "https://wiki.example.com/page")]);
      await userEvent.click(screen.getByRole("button", { name: "Cover picture of Wiki" }));
      expect(screen.getByRole("group", { name: "Where the picture comes from: Cover picture of the new link, shown if it can't be shown on the page" })).toBeInTheDocument();
      expect(screen.getByRole("group", { name: "Where the picture comes from: Cover picture of “Wiki”" })).toBeInTheDocument();
    });

    it("keeps the open picture choice with its own link when links are moved or another is removed", async () => {
      show([linkItem("A", "https://a.example.com"), linkItem("B", "https://b.example.com"), linkItem("C", "https://c.example.com")]);
      await userEvent.click(screen.getByRole("button", { name: "Cover picture of B" }));
      expect(screen.getByRole("group", { name: /Cover picture of “B”/ })).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Move B up" }));
      expect(list()[0]).toContainElement(screen.getByRole("group", { name: /Cover picture of “B”/ }));
      await userEvent.click(screen.getByRole("button", { name: "Remove C" }));
      expect(screen.getByRole("group", { name: /Cover picture of “B”/ })).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Remove B" }));
      expect(screen.queryByRole("group", { name: /Cover picture of “B”/ })).not.toBeInTheDocument();
    });

    it("will not save a link in the list whose picture address is not one the server keeps", async () => {
      show([linkItem("Wiki", "https://wiki.example.com/page", "https://img.example.com/a b.png")]);
      expect(screen.getByRole("button", { name: "Save as the new draft" })).toBeDisabled();
      await userEvent.click(screen.getByRole("button", { name: "Cover picture of Wiki" }));
      expect(screen.getByText("The picture address must start with https:// and have no spaces.")).toBeInTheDocument();
      await userEvent.clear(screen.getByRole("textbox", { name: "Picture address" }));
      await userEvent.type(screen.getByRole("textbox", { name: "Picture address" }), "https://user:pw@img.example.com/a.png");
      expect(screen.getByRole("button", { name: "Save as the new draft" })).toBeDisabled();
    });

    it("has no picture choice for a Library content, which brings its own thumbnail", () => {
      show([contentItem(5, "Webinar")]);
      expect(screen.queryByRole("button", { name: /Cover picture of Webinar/ })).not.toBeInTheDocument();
    });
  });

  it("will not add a link without a title", async () => {
    show();
    await userEvent.type(screen.getByRole("textbox", { name: "Address (https://…)" }), "https://vimeo.com/1");
    expect(screen.getByRole("button", { name: "Add this link" })).toBeDisabled();
  });

  it("moves and removes contents", async () => {
    show([linkItem("A", "https://vimeo.com/1"), linkItem("B", "https://vimeo.com/2"), linkItem("C", "https://vimeo.com/3")]);
    expect(screen.getByRole("button", { name: "Move A up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move C down" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Move C up" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove A" }));
    expect(list().map((li) => li.textContent)).toEqual([expect.stringContaining("C"), expect.stringContaining("B")]);
  });

  it("stops at twelve", async () => {
    show(Array.from({ length: 12 }, (_, i) => linkItem(`Video ${i + 1}`, `https://vimeo.com/${i + 1}`)));
    expect(screen.getByText(/You have 12, the most a section can show/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Product tour" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.type(screen.getByRole("textbox", { name: "Title" }), "One more");
    await userEvent.type(screen.getByRole("textbox", { name: "Address (https://…)" }), "https://vimeo.com/99");
    expect(screen.getByRole("button", { name: "Add this link" })).toBeDisabled();
  });

  it("saves the contents in order: ids for Library contents, titles and addresses for links", async () => {
    show([linkItem("Intro", "https://vimeo.com/1")]);
    await userEvent.click(screen.getByRole("button", { name: "Add Security webinar" }));
    await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
    await waitFor(() => expect(mocks.onSubmit).toHaveBeenCalledWith([{ kind: "link", title: "Intro", link: "https://vimeo.com/1" }, { kind: "content", contentId: 2 }]));
  });

  it("shows the reason when the server refuses, and stays open", async () => {
    mocks.onSubmit.mockResolvedValue("The contents changed since you opened them. Close this and open the new ones.");
    show([linkItem("Intro", "https://vimeo.com/1")]);
    await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
    expect(await screen.findByText("The contents changed since you opened them. Close this and open the new ones.")).toBeInTheDocument();
    expect(mocks.onClose).not.toHaveBeenCalled();
  });

  it("keeps the contents that loaded, says so, and asks for the next page again, when more cannot be loaded", async () => {
    mocks.failed = true;
    mocks.hasNext = true;
    show();
    expect(screen.getByRole("button", { name: "Add Product tour" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Pricing deck" })).toBeInTheDocument();
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("Couldn't load more.")).toBeInTheDocument();
    await userEvent.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(mocks.fetchNextPage).toHaveBeenCalledTimes(1);
    expect(mocks.refetch).not.toHaveBeenCalled();
  });

  it("reloads the loaded pages, not a next page, when their refresh failed and nothing more is left to load", async () => {
    mocks.failed = true;
    show();
    expect(screen.getByRole("button", { name: "Add Product tour" })).toBeInTheDocument();
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("Couldn't refresh the contents.")).toBeInTheDocument();
    await userEvent.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
    expect(mocks.fetchNextPage).not.toHaveBeenCalled();
  });

  it("waits while the Library loads, and says when nothing is found", () => {
    mocks.loaded = false;
    const { unmount } = show();
    expect(screen.getByLabelText("Loading the contents")).toBeInTheDocument();
    unmount();
    mocks.loaded = true;
    mocks.rows = [];
    show();
    expect(screen.getByText("Nothing found.")).toBeInTheDocument();
  });

  it("closes", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mocks.onClose).toHaveBeenCalled();
  });
});
