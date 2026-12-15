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
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { RewardsAdminCategory, RewardsAdminSubcategory } from "@features/rewards/api/rewardsTypes";
import { adminCatalog, withoutIcon } from "@features/rewards/testing/fixtures";
import { CATEGORY_ICONS } from "@features/rewards/util/categoryIcons";

const http = vi.hoisted(() => ({ authedPost: vi.fn(), authedPut: vi.fn() }));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "nimal" }, retry: vi.fn() }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedPost: http.authedPost,
  authedPut: http.authedPut,
}));

import { HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { CATALOG_COPY, CATALOG_GONE } from "../util/catalogForm";
import CatalogGroupFormDialog from "./CatalogGroupFormDialog";

const TREE_KEY = ["rewards", "nimal", "admin", "catalog"];
const CONFLICT = "Someone changed this category. Reload to see their change.";

const [learning, workplace] = adminCatalog().categories;
const [safety] = workplace.subcategories;

const failure = (status: number, message: string, errorCode?: string) =>
  new HttpError(rewardsServiceUrls.adminCategories, status, JSON.stringify({ message, errorCode }));

/** Holds the answer to the next write until the returned function is called. */
function holdNext(mock: typeof http.authedPost): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  mock.mockImplementationOnce(async () => {
    await gate;
    return learning;
  });
  return release;
}

type Shown =
  | { kind: "CATEGORY"; item?: RewardsAdminCategory }
  | { kind: "SUBCATEGORY"; categoryId: string; item?: undefined }
  | { kind: "SUBCATEGORY"; item: RewardsAdminSubcategory; categoryId?: string };

function renderDialog(shown: Shown) {
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const ui = (now: Shown) => (
    <QueryClientProvider client={client}>
      <CatalogGroupFormDialog {...now} onClose={onClose} />
    </QueryClientProvider>
  );
  const view = render(ui(shown));
  return {
    user: userEvent.setup(),
    onClose,
    invalidate,
    rerenderWith: (now: Shown) => view.rerender(ui(now)),
    ...view,
  };
}

const dialog = () => screen.getByRole("dialog", { name: /^(New|Edit) (Category|Sub-category)$/ });
const nameField = () => within(dialog()).getByRole("textbox", { name: /^Name/ });
const captionField = () => within(dialog()).getByRole("textbox", { name: /^Caption/ });
const iconGroup = () => within(dialog()).getByRole("radiogroup", { name: "Icon" });
const iconOption = (label: string) => within(iconGroup()).getByRole("radio", { name: label });
const checkedIcons = () => within(iconGroup()).getAllByRole("radio").filter((r) => (r as HTMLInputElement).checked);
/** The body of the nth request of a write mock, to look at its keys: a key left out is not a key of undefined. */
const bodyOf = (mock: typeof http.authedPost, n = 0): Record<string, unknown> => mock.mock.calls[n][2];
/** The label of the icon checked, shown beside the field's own for the eye. */
const shownChoice = (label: string) => within(dialog()).getByText(label, { selector: "p" });
const saveButton = () => within(dialog()).getByRole("button", { name: /^Sav/ });
const cancelButton = () => within(dialog()).getByRole("button", { name: "Cancel" });
const outsideOfDialog = (): Element => {
  const containers = document.querySelectorAll(".MuiDialog-container");
  return containers[containers.length - 1];
};
/** The alert of the dialog itself, not a field's message (which is announced as an alert too). */
const dialogAlert = () => dialog().querySelector<HTMLElement>(".MuiAlert-root");
/** Whether `first` comes before `second` in the document: what a reader meets first. */
const precedes = (first: Element | null, second: Element): boolean =>
  first !== null && Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  http.authedPost.mockReset().mockResolvedValue(learning);
  http.authedPut.mockReset().mockResolvedValue(learning);
});

afterEach(() => {
  cleanup();
});

describe("CatalogGroupFormDialog", () => {
  describe("the form", () => {
    it.each([
      ["New Category", { kind: "CATEGORY" } as Shown],
      ["Edit Category", { kind: "CATEGORY", item: learning } as Shown],
      ["New Sub-category", { kind: "SUBCATEGORY", categoryId: "workplace" } as Shown],
      ["Edit Sub-category", { kind: "SUBCATEGORY", item: safety } as Shown],
    ])("is titled %s", (title, shown) => {
      renderDialog(shown);
      expect(screen.getByRole("heading", { level: 2, name: title })).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: title })).toBeInTheDocument();
    });

    it("has a required Name and a Caption for a category", () => {
      renderDialog({ kind: "CATEGORY" });
      expect(nameField()).toBeRequired();
      expect(captionField()).not.toBeRequired();
    });

    it("has a Name and no Caption for a sub-category", () => {
      renderDialog({ kind: "SUBCATEGORY", categoryId: "workplace" });
      expect(nameField()).toBeRequired();
      expect(within(dialog()).queryByRole("textbox", { name: /^Caption/ })).not.toBeInTheDocument();
    });

    it("opens with focus on Name", () => {
      renderDialog({ kind: "CATEGORY" });
      expect(nameField()).toHaveFocus();
    });

    it("closes with Cancel, Escape and a click outside, without sending anything", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "Wellbeing");
      await user.click(cancelButton());
      await user.keyboard("{Escape}");
      await user.click(outsideOfDialog());
      expect(onClose).toHaveBeenCalledTimes(3);
      expect(http.authedPost).not.toHaveBeenCalled();
    });
  });

  describe("the icon", () => {
    it("is a radio group of Default and every icon of the set, by their labels, for a category alone", () => {
      renderDialog({ kind: "CATEGORY" });
      const labels = within(iconGroup())
        .getAllByRole("radio")
        .map((radio) => radio.getAttribute("aria-label"));
      expect(labels).toEqual(["Default", ...CATEGORY_ICONS.map((icon) => icon.label)]);
      for (const radio of within(iconGroup()).getAllByRole("radio")) {
        expect(radio).toHaveAccessibleName(radio.getAttribute("aria-label") ?? "");
      }
    });

    it("is not offered for a sub-category", () => {
      renderDialog({ kind: "SUBCATEGORY", categoryId: "workplace" });
      expect(within(dialog()).queryByRole("radiogroup")).not.toBeInTheDocument();
    });

    it("draws each option's icon for the eye only", () => {
      renderDialog({ kind: "CATEGORY" });
      const drawings = iconGroup().querySelectorAll("svg");
      expect(drawings).toHaveLength(CATEGORY_ICONS.length + 1);
      for (const svg of drawings) expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(iconOption("Default").closest(".MuiRadio-root")?.querySelector("svg")).toHaveClass("lucide-award");
      expect(iconOption("Trophy").closest(".MuiRadio-root")?.querySelector("svg")).toHaveClass("lucide-trophy");
    });

    it("lays the icons out as a grid across the dialog's width, not one column", () => {
      renderDialog({ kind: "CATEGORY" });
      // jsdom has no layout: the field must take the dialog's width (a shrink-wrapped field left the auto-fill grid
      // one column wide in a browser), and the options form a grid that fills that width.
      const field = iconGroup().closest(".MuiFormControl-root") as HTMLElement;
      expect(getComputedStyle(field).width).toBe("100%");
      expect(getComputedStyle(iconGroup()).display).toBe("grid");
    });

    it("marks the checked tile with a thicker border when forced colours wipe its tint and shadow", () => {
      renderDialog({ kind: "CATEGORY", item: learning });
      // jsdom cannot force colours, so the rules the tiles were given are read instead: the forced-colours block of
      // each tile's own class, as the page's style sheets hold it.
      const css = [...document.querySelectorAll("style")].map((style) => style.textContent).join("\n");
      const forcedRuleOf = (radio: HTMLElement): string | undefined => {
        const tile = radio.closest(".MuiRadio-root")?.querySelector(":scope > span:not(input)");
        const classes = [...(tile?.classList ?? [])];
        for (const name of classes) {
          const at = css.indexOf(`@media (forced-colors: active){.${name}{`);
          if (at >= 0) return css.slice(at, css.indexOf("}}", at) + 2);
        }
        return undefined;
      };
      const checked = forcedRuleOf(iconOption("Graduation cap"));
      expect(checked).toMatch(/border-width:3px/);
      // The outer size stays 40px, so the grid does not shift: the border grows inwards.
      expect(checked).toMatch(/box-sizing:border-box/);
      expect(forcedRuleOf(iconOption("Trophy"))).toBeUndefined();
    });

    it("starts a new category on Default, the one option checked, and sends no icon", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      expect(iconOption("Default")).toBeChecked();
      expect(checkedIcons()).toEqual([iconOption("Default")]);
      expect(shownChoice("Default")).toHaveAttribute("aria-hidden", "true");
      await user.type(nameField(), "Wellbeing");
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(bodyOf(http.authedPost)).toStrictEqual({ name: "Wellbeing", caption: "" });
      expect("icon" in bodyOf(http.authedPost)).toBe(false);
    });

    it("sends the name of the icon chosen, and says which one it is", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "Wellbeing");
      await user.click(iconOption("Leaf"));
      expect(iconOption("Leaf")).toBeChecked();
      expect(iconOption("Default")).not.toBeChecked();
      expect(checkedIcons()).toEqual([iconOption("Leaf")]);
      expect(shownChoice("Leaf")).toBeInTheDocument();
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(bodyOf(http.authedPost)).toStrictEqual({ name: "Wellbeing", caption: "", icon: "leaf" });
    });

    it("starts an edit on the category's icon, and Default sends null to clear it", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY", item: { ...learning, version: 3 } });
      expect(iconOption("Graduation cap")).toBeChecked();
      await user.click(iconOption("Default"));
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(bodyOf(http.authedPut)).toStrictEqual({
        version: 3,
        name: learning.name,
        caption: learning.caption,
        icon: null,
      });
    });

    it("sends the name of another icon an edit switches to", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY", item: { ...learning, version: 3 } });
      await user.click(iconOption("Trophy"));
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(bodyOf(http.authedPut)).toStrictEqual({
        version: 3,
        name: learning.name,
        caption: learning.caption,
        icon: "trophy",
      });
    });

    it("sends no icon for an edit that leaves it, so the backend keeps the one stored", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY", item: learning });
      await user.type(captionField(), " and talks");
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect("icon" in bodyOf(http.authedPut)).toBe(false);
    });

    it("sends no icon for an edit that picks another and comes back to the one it opened on", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY", item: learning });
      await user.click(iconOption("Trophy"));
      await user.click(iconOption("Graduation cap"));
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect("icon" in bodyOf(http.authedPut)).toBe(false);
    });

    it.each([
      ["no icon", { ...learning, icon: null }],
      ["no icon field (an older backend)", withoutIcon(learning)],
      ["a name outside the set", { ...learning, icon: "not-in-the-set" }],
    ])("starts an edit of a category with %s on Default, and sends no icon if it is left there", async (_, item) => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY", item });
      expect(iconOption("Default")).toBeChecked();
      await user.click(saveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      // Not null: that would clear a name the set lacks, which the backend keeps when the key is left out.
      expect("icon" in bodyOf(http.authedPut)).toBe(false);
    });

    it("sends a picked icon for a category whose stored one the set lacks", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY", item: { ...learning, icon: "not-in-the-set" } });
      await user.click(iconOption("Leaf"));
      await user.click(saveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(bodyOf(http.authedPut)).toHaveProperty("icon", "leaf");
    });

    it("is reached by Tab on the checked option, and the arrow keys choose", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY", item: { ...learning, icon: "trophy" } });
      await user.tab();
      expect(captionField()).toHaveFocus();
      await user.tab();
      expect(iconOption("Trophy")).toHaveFocus();
      await user.keyboard("{ArrowRight}");
      expect(iconOption("Medal")).toHaveFocus();
      expect(iconOption("Medal")).toBeChecked();
      await user.keyboard("{ArrowLeft}{ArrowLeft}");
      expect(iconOption("Pen")).toBeChecked();
      expect(checkedIcons()).toEqual([iconOption("Pen")]);
      await user.tab();
      expect(iconGroup()).not.toContainElement(document.activeElement as HTMLElement);

      await user.click(saveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(bodyOf(http.authedPut)).toHaveProperty("icon", "pen-tool");
    });

    it("is held while the request is in flight", async () => {
      const release = holdNext(http.authedPost);
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "Wellbeing");
      await user.click(saveButton());
      await within(dialog()).findByRole("button", { name: "Saving…" });
      for (const radio of within(iconGroup()).getAllByRole("radio")) expect(radio).toBeDisabled();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });
  });

  describe("adding", () => {
    it("sends a category's trimmed name and caption by POST, then closes", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "  Wellbeing ");
      await user.type(captionField(), " Steps and sleep ");
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledTimes(1);
      expect(http.authedPost).toHaveBeenCalledWith(rewardsServiceUrls.adminCategories, "token", {
        name: "Wellbeing",
        caption: "Steps and sleep",
      });
      expect(bodyOf(http.authedPost)).toStrictEqual({ name: "Wellbeing", caption: "Steps and sleep" });
      expect(http.authedPut).not.toHaveBeenCalled();
    });

    it("sends an empty caption when a category has none: the name and caption are always sent", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "Wellbeing");
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(bodyOf(http.authedPost)).toStrictEqual({ name: "Wellbeing", caption: "" });
    });

    it("sends a new sub-category's name with the category it goes under", async () => {
      const { user, onClose } = renderDialog({ kind: "SUBCATEGORY", categoryId: "workplace" });
      await user.type(nameField(), " First aid ");
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledWith(rewardsServiceUrls.adminSubcategories, "token", {
        categoryId: "workplace",
        name: "First aid",
      });
      expect(http.authedPut).not.toHaveBeenCalled();
    });
  });

  describe("editing", () => {
    it("fills a category's name, caption and icon, and sends the version it read, but not the icon kept", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY", item: { ...learning, version: 3 } });
      expect(nameField()).toHaveValue(learning.name);
      expect(captionField()).toHaveValue(learning.caption);
      expect(iconOption("Graduation cap")).toBeChecked();
      await user.clear(nameField());
      await user.type(nameField(), "Learn");
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPut).toHaveBeenCalledTimes(1);
      expect(http.authedPut).toHaveBeenCalledWith(
        rewardsServiceUrls.adminCatalogItem("categories", learning.id),
        "token",
        { version: 3, name: "Learn", caption: learning.caption },
      );
      expect(bodyOf(http.authedPut)).toStrictEqual({ version: 3, name: "Learn", caption: learning.caption });
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("fills a sub-category's name and sends it with its version and no parent", async () => {
      const { user, onClose } = renderDialog({ kind: "SUBCATEGORY", item: { ...safety, version: 2 } });
      expect(nameField()).toHaveValue(safety.name);
      await user.type(nameField(), " at work");
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPut).toHaveBeenCalledWith(
        rewardsServiceUrls.adminCatalogItem("subcategories", safety.id),
        "token",
        { version: 2, name: `${safety.name} at work` },
      );
    });

    it("takes the category an edit is handed too, and still names no parent", async () => {
      const { user, onClose } = renderDialog({ kind: "SUBCATEGORY", item: safety, categoryId: workplace.id });
      await user.click(saveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPut.mock.calls[0][2]).not.toHaveProperty("categoryId");
    });

    it("sends the version it was opened at, not the version a later render of the tree holds", async () => {
      const item = { ...learning, version: 3 };
      const { user, onClose, rerenderWith } = renderDialog({ kind: "CATEGORY", item });
      rerenderWith({ kind: "CATEGORY", item: { ...item, version: 4, name: "Renamed by someone else" } });
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPut.mock.calls[0][2]).toMatchObject({ version: 3, name: learning.name });
    });
  });

  describe("the checks", () => {
    it("show nothing before the first Save", async () => {
      const { user } = renderDialog({ kind: "CATEGORY" });
      await user.type(captionField(), "a");
      expect(nameField()).toHaveAttribute("aria-invalid", "false");
      expect(dialog()).not.toHaveTextContent(CATALOG_COPY.name_required);
    });

    it("ask for a name on Save, send nothing, and take focus to the field", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "   ");
      await user.click(saveButton());

      expect(nameField()).toBeInvalid();
      expect(nameField()).toHaveAccessibleDescription(CATALOG_COPY.name_required);
      expect(nameField()).toHaveFocus();
      expect(http.authedPost).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("follow what is typed once Save has been pressed", async () => {
      const { user } = renderDialog({ kind: "SUBCATEGORY", categoryId: "workplace" });
      await user.click(saveButton());
      expect(nameField()).toBeInvalid();
      await user.type(nameField(), "First aid");
      expect(nameField()).toBeValid();
    });

    it("pass 120 characters of a category's name and refuse 121", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      await user.click(nameField());
      await user.paste("ශ".repeat(121));
      await user.click(saveButton());
      expect(nameField()).toBeInvalid();
      expect(dialog()).toHaveTextContent("Keep the name to 120 characters or fewer.");
      expect(http.authedPost).not.toHaveBeenCalled();

      await user.type(nameField(), "{Backspace}");
      await user.click(saveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost.mock.calls[0][2]).toMatchObject({ name: "ශ".repeat(120) });
    });

    it("hold a sub-category's name to 120 characters too", async () => {
      const { user } = renderDialog({ kind: "SUBCATEGORY", categoryId: "workplace" });
      await user.click(nameField());
      await user.paste("a".repeat(121));
      await user.click(saveButton());
      expect(dialog()).toHaveTextContent("Keep the name to 120 characters or fewer.");
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("refuse a caption of 201 characters, and pass 200", async () => {
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "Wellbeing");
      await user.click(captionField());
      await user.paste("ශ".repeat(201));
      await user.click(saveButton());
      expect(captionField()).toBeInvalid();
      expect(captionField()).toHaveAccessibleDescription(CATALOG_COPY.caption_too_long);
      expect(http.authedPost).not.toHaveBeenCalled();

      await user.type(captionField(), "{Backspace}");
      await user.click(saveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });
  });

  describe("a field the backend refuses", () => {
    it("shows name_too_long on Name with the category's 120, and keeps what was typed", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(400, "The name must be 120 characters or fewer.", "name_too_long"));
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "Wellbeing");
      await user.click(saveButton());

      await waitFor(() => expect(nameField()).toBeInvalid());
      expect(nameField()).toHaveAccessibleDescription("Keep the name to 120 characters or fewer.");
      expect(dialogAlert()).toBeNull();
      expect(nameField()).toHaveValue("Wellbeing");
      expect(onClose).not.toHaveBeenCalled();
      expect(saveButton()).toBeEnabled();
    });

    it("shows caption_too_long on Caption, and clears it once the caption is edited", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(400, "No.", "caption_too_long"));
      const { user } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "Wellbeing");
      await user.click(saveButton());
      await waitFor(() => expect(captionField()).toBeInvalid());
      await waitFor(() => expect(captionField()).toHaveFocus());
      expect(captionField()).toHaveAccessibleDescription(CATALOG_COPY.caption_too_long);

      await user.type(captionField(), "x");
      expect(captionField()).toBeValid();
    });

    it("shows icon_invalid on Icon, focus on the checked option, and clears it once another is chosen", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(400, "Choose an icon from the list, or none.", "icon_invalid"));
      const { user } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "Wellbeing");
      await user.click(iconOption("Rocket"));
      await user.click(saveButton());

      await waitFor(() => expect(iconGroup()).toHaveAccessibleDescription(CATALOG_COPY.icon_invalid));
      expect(iconGroup()).toHaveAttribute("aria-invalid", "true");
      await waitFor(() => expect(iconOption("Rocket")).toHaveFocus());
      expect(dialogAlert()).toBeNull();
      expect(iconOption("Rocket")).toBeChecked();

      await user.click(iconOption("Default"));
      expect(iconGroup()).not.toHaveAccessibleDescription(CATALOG_COPY.icon_invalid);
      expect(iconGroup()).not.toHaveAttribute("aria-invalid", "true");
    });

    it("shows a caption refusal on a sub-category, which has no Caption, in the dialog's alert", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(400, "No.", "caption_too_long"));
      const { user } = renderDialog({ kind: "SUBCATEGORY", categoryId: "workplace" });
      await user.type(nameField(), "First aid");
      await user.click(saveButton());
      await within(dialog()).findByText(CATALOG_COPY.caption_too_long);
      expect(dialogAlert()).toHaveTextContent(CATALOG_COPY.caption_too_long);
    });
  });

  describe("a category that changed since it was opened", () => {
    async function conflict() {
      http.authedPut.mockReset().mockRejectedValue(failure(409, CONFLICT, "version_conflict"));
      const view = renderDialog({ kind: "CATEGORY", item: learning });
      await view.user.click(saveButton());
      await within(dialog()).findByText(CONFLICT);
      return view;
    }

    it("save refused as changed by someone else: shows the server's message with a Reload button", async () => {
      const { onClose } = await conflict();
      expect(dialogAlert()).toHaveTextContent(CONFLICT);
      expect(within(dialog()).getByRole("button", { name: "Reload" })).toBeInTheDocument();
      expect(saveButton()).toBeDisabled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("reads the tree again on Reload, closes, and drops the unsaved edit", async () => {
      const { user, onClose, invalidate } = await conflict();
      invalidate.mockClear();
      await user.click(within(dialog()).getByRole("button", { name: "Reload" }));

      expect(invalidate).toHaveBeenCalledWith({ queryKey: TREE_KEY });
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(http.authedPut).toHaveBeenCalledTimes(1);
    });
  });

  describe("any other refusal", () => {
    it("keeps the input and the dialog on a busy catalog (503), and Save sends again", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValueOnce(failure(503, "The catalog is busy. Try again in a moment.", "catalog_busy"))
        .mockResolvedValue(learning);
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "Wellbeing");
      await user.type(captionField(), "Steps and sleep");
      await user.click(saveButton());

      await within(dialog()).findByText("The catalog is busy. Try again in a moment.");
      expect(onClose).not.toHaveBeenCalled();
      expect(within(dialog()).queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
      expect(nameField()).toHaveValue("Wellbeing");
      expect(captionField()).toHaveValue("Steps and sleep");
      expect(saveButton()).toBeEnabled();

      await user.click(saveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledTimes(2);
    });

    it("puts the alert first in the dialog and takes focus to it, with the input kept", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(503, "The catalog is busy. Try again in a moment.", "catalog_busy"));
      const { user } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "Wellbeing");
      await user.click(saveButton());

      await within(dialog()).findByText("The catalog is busy. Try again in a moment.");
      expect(precedes(dialogAlert(), nameField())).toBe(true);
      await waitFor(() => expect(dialogAlert()).toHaveFocus());
      expect(nameField()).toHaveValue("Wellbeing");
    });
  });

  describe("an item that was deleted since it was opened", () => {
    // The backend's real 404: a generic router message with no code. The dialog never shows it.
    const NOT_FOUND = "The requested resource was not found!";

    async function gone(shown: Shown) {
      http.authedPut.mockReset().mockRejectedValue(failure(404, NOT_FOUND));
      http.authedPost.mockReset().mockRejectedValue(failure(404, NOT_FOUND));
      const view = renderDialog(shown);
      if (!shown.item) await view.user.type(nameField(), "First aid");
      await view.user.click(saveButton());
      await within(dialog()).findByText(CATALOG_GONE);
      return view;
    }

    it("says in the catalog's words that it no longer exists, never the server's, and disables Save", async () => {
      const { onClose } = await gone({ kind: "SUBCATEGORY", item: safety });
      expect(dialogAlert()).toHaveTextContent(CATALOG_GONE);
      expect(dialog()).not.toHaveTextContent(NOT_FOUND);
      expect(saveButton()).toBeDisabled();
      expect(within(dialog()).queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(http.authedPut).toHaveBeenCalledTimes(1);
    });

    it("says the same for an add whose category is gone, and takes focus to the alert", async () => {
      await gone({ kind: "SUBCATEGORY", categoryId: "workplace" });
      expect(saveButton()).toBeDisabled();
      expect(precedes(dialogAlert(), nameField())).toBe(true);
      await waitFor(() => expect(dialogAlert()).toHaveFocus());
    });

    it("has read the tree again already, so its Close button only closes", async () => {
      const { user, onClose, invalidate } = await gone({ kind: "CATEGORY", item: learning });
      expect(invalidate).toHaveBeenCalledWith({ queryKey: TREE_KEY });
      invalidate.mockClear();
      await user.click(within(dialog()).getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(invalidate).not.toHaveBeenCalled();
    });

    it("keeps Save disabled when a field is edited: the item is still gone", async () => {
      const { user } = await gone({ kind: "CATEGORY", item: learning });
      await user.type(nameField(), "x");
      expect(saveButton()).toBeDisabled();
      expect(http.authedPut).toHaveBeenCalledTimes(1);
    });
  });

  describe("while it saves", () => {
    it("shows Saving… and disables Save and Cancel until the answer comes", async () => {
      const release = holdNext(http.authedPost);
      const { user, onClose } = renderDialog({ kind: "CATEGORY" });
      await user.type(nameField(), "Wellbeing");
      await user.click(saveButton());

      const pending = await within(dialog()).findByRole("button", { name: "Saving…" });
      expect(pending).toBeDisabled();
      expect(cancelButton()).toBeDisabled();

      await user.keyboard("{Escape}");
      await user.click(outsideOfDialog());
      expect(onClose).not.toHaveBeenCalled();
      expect(dialog()).toBeInTheDocument();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("sends one request when Save is pressed twice before the dialog has drawn the first press", async () => {
      const release = holdNext(http.authedPost);
      const { user, onClose } = renderDialog({ kind: "SUBCATEGORY", categoryId: "workplace" });
      await user.type(nameField(), "First aid");
      const button = saveButton();
      act(() => {
        fireEvent.click(button);
        fireEvent.click(button);
      });
      await within(dialog()).findByRole("button", { name: "Saving…" });
      expect(http.authedPost).toHaveBeenCalledTimes(1);

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledTimes(1);
    });
  });
});
