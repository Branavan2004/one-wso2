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
import type { RewardsAdminActivity } from "@features/rewards/api/rewardsTypes";
import { adminActivity } from "@features/rewards/testing/fixtures";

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
import ActivityFormDialog from "./ActivityFormDialog";

const SUBCATEGORY = { id: "safety", name: "Safety" };
const TREE_KEY = ["rewards", "nimal", "admin", "catalog"];
const CONFLICT = "Someone changed this activity. Reload to see their change.";

const saved = adminActivity({ id: "fire-warden", name: "Fire warden", version: 1 });
const failure = (status: number, message: string, errorCode?: string) =>
  new HttpError(rewardsServiceUrls.adminActivities, status, JSON.stringify({ message, errorCode }));

/** Holds the answer to the next write until the returned function is called. */
function holdNext(mock: typeof http.authedPost): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  mock.mockImplementationOnce(async () => {
    await gate;
    return saved;
  });
  return release;
}

function renderDialog(activity?: RewardsAdminActivity) {
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const ui = (shown?: RewardsAdminActivity) => (
    <QueryClientProvider client={client}>
      <ActivityFormDialog subcategory={SUBCATEGORY} activity={shown} onClose={onClose} />
    </QueryClientProvider>
  );
  const view = render(ui(activity));
  return {
    user: userEvent.setup(),
    onClose,
    client,
    invalidate,
    rerenderWith: (shown?: RewardsAdminActivity) => view.rerender(ui(shown)),
    ...view,
  };
}

const dialog = () => screen.getByRole("dialog", { name: /^(New|Edit) Activity$/ });
const textbox = (name: RegExp) => within(dialog()).getByRole("textbox", { name });
const nameField = () => textbox(/^Name/);
const hintField = () => textbox(/^Hint/);
const coinsField = () => textbox(/^Coins/);
const yearlyField = () => textbox(/^Yearly limit/);
const wordingField = () => textbox(/^Limit wording/);
const approverField = () => within(dialog()).getByRole("combobox", { name: /^Approver/ });
/** What the Approver select shows: an empty select holds a zero-width space, which is no choice. */
const approverShown = () => approverField().textContent?.replace(/\p{Cf}/gu, "");
const hackathonSwitch = () => within(dialog()).getByRole("switch", { name: "Hackathon activity" });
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

/** Puts text in a field in one step: typing it key by key re-draws the whole dialog for each key. */
async function fill(user: ReturnType<typeof userEvent.setup>, field: HTMLElement, text: string) {
  await user.click(field);
  await user.paste(text);
}

async function pick(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(approverField());
  await user.click(await screen.findByRole("option", { name: label }));
}

/** Fills the form with a valid new activity. */
async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await fill(user, nameField(), "Fire warden");
  await fill(user, coinsField(), "8");
  await pick(user, "People Operations");
}

beforeEach(() => {
  http.authedPost.mockReset().mockResolvedValue(saved);
  http.authedPut.mockReset().mockResolvedValue(saved);
});

afterEach(() => {
  cleanup();
});

describe("ActivityFormDialog", () => {
  describe("the form", () => {
    it("is New Activity, naming the sub-category it goes into", () => {
      renderDialog();
      expect(screen.getByRole("heading", { level: 2, name: "New Activity" })).toBeInTheDocument();
      expect(dialog()).toHaveTextContent("Sub-category: Safety");
    });

    it("is Edit Activity for an activity", () => {
      renderDialog(adminActivity());
      expect(screen.getByRole("heading", { level: 2, name: "Edit Activity" })).toBeInTheDocument();
    });

    it("has Name, Hint, Coins, Yearly limit, Limit wording, Approver and the hackathon switch", () => {
      renderDialog();
      expect(nameField()).toBeRequired();
      expect(hintField()).toBeInTheDocument();
      expect(coinsField()).toBeRequired();
      expect(yearlyField()).toBeInTheDocument();
      expect(wordingField()).toBeInTheDocument();
      expect(approverField()).toBeInTheDocument();
      expect(hackathonSwitch()).not.toBeChecked();
    });

    it("explains each field in the brief's words", () => {
      renderDialog();
      expect(hintField()).toHaveAccessibleDescription("Shown to employees with the activity.");
      expect(yearlyField()).toHaveAccessibleDescription("Blank for no limit.");
      expect(wordingField()).toHaveAccessibleDescription('Replaces the wording, such as "Once".');
      expect(hackathonSwitch()).toHaveAccessibleDescription(
        "Claims ask for the hackathon's name, and each hackathon can be claimed once across all hackathon activities.",
      );
    });

    it("tells an edit that the claims already sent keep their coins, and a new activity nothing", () => {
      const first = renderDialog();
      expect(coinsField()).not.toHaveAccessibleDescription("Claims already sent keep their coins.");
      first.unmount();
      renderDialog(adminActivity());
      expect(coinsField()).toHaveAccessibleDescription("Claims already sent keep their coins.");
    });

    it("offers the five approvers in the spec's order, and not Automatic", async () => {
      const { user } = renderDialog();
      await user.click(approverField());
      const options = within(await screen.findByRole("listbox")).getAllByRole("option");
      expect(options.map((o) => o.textContent)).toEqual([
        "Lead",
        "People Operations",
        "House organizer or People Operations",
        "Organizer",
        "Organizer or People Operations",
      ]);
      expect(screen.queryByRole("option", { name: /automatic/i })).not.toBeInTheDocument();
    });

    it("starts with no approver picked", () => {
      renderDialog();
      expect(approverShown()).toBe("");
    });

    it("opens with focus on Name", () => {
      renderDialog();
      expect(nameField()).toHaveFocus();
    });

    it("sends nothing on its own", () => {
      renderDialog();
      expect(http.authedPost).not.toHaveBeenCalled();
      expect(http.authedPut).not.toHaveBeenCalled();
    });

    it("closes with Cancel, Escape and a click outside, without sending anything", async () => {
      const { user, onClose } = renderDialog();
      await user.type(nameField(), "Fire warden");
      await user.click(cancelButton());
      await user.keyboard("{Escape}");
      await user.click(outsideOfDialog());
      expect(onClose).toHaveBeenCalledTimes(3);
      expect(http.authedPost).not.toHaveBeenCalled();
    });
  });

  describe("adding an activity", () => {
    it("sends the trimmed input with the sub-category, every field named, then closes", async () => {
      const { user, onClose } = renderDialog();
      await fill(user, nameField(), "  Fire warden ");
      await fill(user, hintField(), " For the floor you sit on ");
      await fill(user, coinsField(), "8");
      await fill(user, yearlyField(), "2");
      await fill(user, wordingField(), " Twice a year ");
      await pick(user, "House organizer or People Operations");
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledTimes(1);
      expect(http.authedPost).toHaveBeenCalledWith(rewardsServiceUrls.adminActivities, "token", {
        subcategoryId: "safety",
        name: "Fire warden",
        hint: "For the floor you sit on",
        coins: 8,
        maxPerYear: 2,
        limitText: "Twice a year",
        approver: "HOUSE_OR_PEOPLE_OPS",
        hackathon: false,
      });
      expect(http.authedPut).not.toHaveBeenCalled();
    });

    it("sends null for a blank hint, wording and yearly limit, and never leaves a field out", async () => {
      const { user, onClose } = renderDialog();
      await fillValid(user);
      await user.type(hintField(), "   ");
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      const body = http.authedPost.mock.calls[0][2] as Record<string, unknown>;
      expect(body).toEqual({
        subcategoryId: "safety",
        name: "Fire warden",
        hint: null,
        coins: 8,
        maxPerYear: null,
        limitText: null,
        approver: "PEOPLE_OPS",
        hackathon: false,
      });
    });

    it("sends hackathon: true once the switch is on", async () => {
      const { user, onClose } = renderDialog();
      await fillValid(user);
      await user.click(hackathonSwitch());
      expect(hackathonSwitch()).toBeChecked();
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost.mock.calls[0][2]).toMatchObject({ hackathon: true });
    });

    it("sends 200 characters of a name, counted by character", async () => {
      const { user, onClose } = renderDialog();
      await user.click(nameField());
      await user.paste("😀".repeat(200));
      await user.type(coinsField(), "8");
      await pick(user, "Lead");
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost.mock.calls[0][2]).toMatchObject({ name: "😀".repeat(200) });
    });
  });

  describe("editing an activity", () => {
    const existing = adminActivity({
      id: "fire-marshal",
      name: "Fire marshal",
      hint: "For the floor you sit on",
      coins: 5,
      maxPerYear: 1,
      limitText: "Once",
      approver: "ORGANIZER",
      hackathon: true,
      version: 3,
    });

    it("fills every field from the activity", () => {
      renderDialog(existing);
      expect(nameField()).toHaveValue("Fire marshal");
      expect(hintField()).toHaveValue("For the floor you sit on");
      expect(coinsField()).toHaveValue("5");
      expect(yearlyField()).toHaveValue("1");
      expect(wordingField()).toHaveValue("Once");
      expect(approverField()).toHaveTextContent("Organizer");
      expect(hackathonSwitch()).toBeChecked();
    });

    it("shows blank for a hint, wording and yearly limit the activity has none of", () => {
      renderDialog(adminActivity({ hint: null, maxPerYear: null, limitText: null }));
      expect(hintField()).toHaveValue("");
      expect(yearlyField()).toHaveValue("");
      expect(wordingField()).toHaveValue("");
    });

    it("sends every field and the version it read to the activity, and names no parent", async () => {
      const { user, onClose } = renderDialog(existing);
      await user.clear(coinsField());
      await user.type(coinsField(), "7");
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPut).toHaveBeenCalledTimes(1);
      const path = rewardsServiceUrls.adminCatalogItem("activities", "fire-marshal");
      expect(http.authedPut).toHaveBeenCalledWith(path, "token", {
        version: 3,
        name: "Fire marshal",
        hint: "For the floor you sit on",
        coins: 7,
        maxPerYear: 1,
        limitText: "Once",
        approver: "ORGANIZER",
        hackathon: true,
      });
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("sends the version it was opened at, not the version a later render of the tree holds", async () => {
      const { user, onClose, rerenderWith } = renderDialog(existing);
      // Someone else saved, and the tree behind the dialog was read again: the dialog is handed version 4.
      rerenderWith({ ...existing, version: 4, coins: 9 });
      await user.click(saveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPut.mock.calls[0][2]).toMatchObject({ version: 3, coins: 5 });
    });

    it("asks for an approver of an activity the system adds, as it has none a manager can pick", () => {
      renderDialog(adminActivity({ approver: "AUTOMATIC", automatic: true }));
      expect(approverShown()).toBe("");
    });
  });

  describe("the checks", () => {
    it("show nothing before the first Save", async () => {
      const { user } = renderDialog();
      await user.type(coinsField(), "0");
      expect(coinsField()).toBeValid();
      expect(dialog()).not.toHaveTextContent(CATALOG_COPY.coins_out_of_range);
    });

    it("refuse an empty form on Save, field by field, and send nothing", async () => {
      const { user, onClose } = renderDialog();
      await user.click(saveButton());

      expect(nameField()).toBeInvalid();
      expect(nameField()).toHaveAccessibleDescription(CATALOG_COPY.name_required);
      expect(coinsField()).toBeInvalid();
      expect(coinsField()).toHaveAccessibleDescription(CATALOG_COPY.coins_out_of_range);
      expect(approverField()).toHaveAttribute("aria-invalid", "true");
      expect(dialog()).toHaveTextContent(CATALOG_COPY.approver_not_allowed);
      expect(hintField()).toBeValid();
      expect(yearlyField()).toBeValid();
      expect(http.authedPost).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("move focus to the first field that is wrong", async () => {
      const { user } = renderDialog();
      await user.type(nameField(), "Fire warden");
      await user.click(saveButton());
      expect(coinsField()).toHaveFocus();
    });

    it("follow what is typed once Save has been pressed", async () => {
      const { user } = renderDialog();
      await user.click(saveButton());
      expect(nameField()).toBeInvalid();
      await user.type(nameField(), "Fire warden");
      expect(nameField()).toBeValid();
      expect(dialog()).not.toHaveTextContent(CATALOG_COPY.name_required);
    });

    it("keep the help of a field that is wrong, and add the rule beside it", async () => {
      const { user } = renderDialog();
      await user.type(yearlyField(), "128");
      await user.click(saveButton());
      expect(yearlyField()).toBeInvalid();
      expect(yearlyField()).toHaveAccessibleDescription(
        `Blank for no limit. ${CATALOG_COPY.max_per_year_out_of_range}`,
      );
    });

    it.each([
      ["coins of 0", () => coinsField(), "0", CATALOG_COPY.coins_out_of_range],
      ["coins of 10001", () => coinsField(), "10001", CATALOG_COPY.coins_out_of_range],
      ["coins of 1.5", () => coinsField(), "1.5", CATALOG_COPY.coins_out_of_range],
      ["a yearly limit of 0", () => yearlyField(), "0", CATALOG_COPY.max_per_year_out_of_range],
      ["a yearly limit of 128", () => yearlyField(), "128", CATALOG_COPY.max_per_year_out_of_range],
    ])("refuse %s", async (_label, field, text, copy) => {
      const { user } = renderDialog();
      await fillValid(user);
      await user.clear(field());
      await fill(user, field(), text);
      await user.click(saveButton());
      expect(field()).toBeInvalid();
      expect(dialog()).toHaveTextContent(copy);
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("refuse 201 characters of a name", async () => {
      const { user } = renderDialog();
      await user.click(nameField());
      await user.paste("ශ".repeat(201));
      await user.click(saveButton());
      expect(nameField()).toBeInvalid();
      expect(dialog()).toHaveTextContent("Keep the name to 200 characters or fewer.");
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("refuse a hint of 301 characters and wording of 61", async () => {
      const { user } = renderDialog();
      await fillValid(user);
      await user.click(hintField());
      await user.paste("a".repeat(301));
      await user.click(wordingField());
      await user.paste("a".repeat(61));
      await user.click(saveButton());
      expect(dialog()).toHaveTextContent(CATALOG_COPY.hint_too_long);
      expect(dialog()).toHaveTextContent(CATALOG_COPY.limit_text_too_long);
      expect(http.authedPost).not.toHaveBeenCalled();
    });
  });

  describe("a field the backend refuses", () => {
    it("shows coins_out_of_range on Coins, in the form's words, and keeps everything typed", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(400, "Coins must be between 1 and 10000.", "coins_out_of_range"));
      const { user, onClose } = renderDialog();
      await fillValid(user);
      await user.click(saveButton());

      await waitFor(() => expect(coinsField()).toBeInvalid());
      expect(coinsField()).toHaveAccessibleDescription(CATALOG_COPY.coins_out_of_range);
      expect(dialog()).not.toHaveTextContent("Coins must be between 1 and 10000.");
      expect(dialogAlert()).toBeNull();
      expect(onClose).not.toHaveBeenCalled();
      expect(nameField()).toHaveValue("Fire warden");
      expect(coinsField()).toHaveValue("8");
      expect(approverField()).toHaveTextContent("People Operations");
      expect(saveButton()).toBeEnabled();
    });

    it("takes focus to that field, and clears the refusal once the field is edited", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(400, "No.", "coins_out_of_range"));
      const { user } = renderDialog();
      await fillValid(user);
      await user.click(saveButton());
      await waitFor(() => expect(coinsField()).toBeInvalid());
      await waitFor(() => expect(coinsField()).toHaveFocus());

      await user.type(coinsField(), "0");
      expect(coinsField()).toBeValid();
      expect(dialog()).not.toHaveTextContent(CATALOG_COPY.coins_out_of_range);
    });

    it.each([
      ["name_required", () => nameField(), CATALOG_COPY.name_required],
      ["hint_too_long", () => hintField(), CATALOG_COPY.hint_too_long],
      ["limit_text_too_long", () => wordingField(), CATALOG_COPY.limit_text_too_long],
      ["max_per_year_out_of_range", () => yearlyField(), CATALOG_COPY.max_per_year_out_of_range],
    ])("shows %s on its own field", async (code, field, copy) => {
      http.authedPost.mockReset().mockRejectedValue(failure(400, "Server words.", code));
      const { user } = renderDialog();
      await fillValid(user);
      await user.click(saveButton());
      await waitFor(() => expect(field()).toBeInvalid());
      expect(field()).toHaveAccessibleDescription(expect.stringContaining(copy));
      expect(dialogAlert()).toBeNull();
    });

    it("shows name_too_long with the activity's 200", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(400, "The name must be 200 characters or fewer.", "name_too_long"));
      const { user } = renderDialog();
      await fillValid(user);
      await user.click(saveButton());
      await waitFor(() => expect(nameField()).toBeInvalid());
      expect(nameField()).toHaveAccessibleDescription("Keep the name to 200 characters or fewer.");
    });

    it("shows approver_not_allowed on Approver", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(400, "Server words.", "approver_not_allowed"));
      const { user } = renderDialog();
      await fillValid(user);
      await user.click(saveButton());
      await waitFor(() => expect(approverField()).toHaveAttribute("aria-invalid", "true"));
      expect(dialog()).toHaveTextContent(CATALOG_COPY.approver_not_allowed);
      expect(approverField()).toHaveAccessibleDescription(CATALOG_COPY.approver_not_allowed);
    });

    it("describes the Approver select by its rule once Save is pressed with none picked", async () => {
      const { user } = renderDialog();
      await fill(user, nameField(), "Fire warden");
      await fill(user, coinsField(), "8");
      await user.click(saveButton());
      await waitFor(() => expect(approverField()).toHaveAttribute("aria-invalid", "true"));
      expect(approverField()).toHaveAccessibleDescription(CATALOG_COPY.approver_not_allowed);
      expect(approverField()).toHaveFocus();
    });
  });

  describe("an activity that changed since it was opened", () => {
    const existing = adminActivity({ version: 3 });

    async function conflict() {
      http.authedPut.mockReset().mockRejectedValue(failure(409, CONFLICT, "version_conflict"));
      const view = renderDialog(existing);
      await view.user.click(saveButton());
      await within(dialog()).findByText(CONFLICT);
      return view;
    }

    it("save refused as changed by someone else: shows the server's message with a Reload button", async () => {
      const { onClose } = await conflict();
      expect(dialogAlert()).toHaveTextContent(CONFLICT);
      expect(within(dialog()).getByRole("button", { name: "Reload" })).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("sends nothing more while the stale version is on screen: Save waits for Reload", async () => {
      await conflict();
      expect(saveButton()).toBeDisabled();
      expect(http.authedPut).toHaveBeenCalledTimes(1);
    });

    it("reads the tree again on Reload, closes, and drops the unsaved edit", async () => {
      const { user, onClose, invalidate } = await conflict();
      invalidate.mockClear();
      await user.click(within(dialog()).getByRole("button", { name: "Reload" }));

      expect(invalidate).toHaveBeenCalledWith({ queryKey: TREE_KEY });
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(http.authedPut).toHaveBeenCalledTimes(1);
    });

    it("keeps the Reload button when a field is edited: the dialog is still stale", async () => {
      const { user } = await conflict();
      await user.type(coinsField(), "0");
      expect(within(dialog()).getByRole("button", { name: "Reload" })).toBeInTheDocument();
    });
  });

  describe("an activity that was deleted since it was opened", () => {
    // The backend's real 404: a generic router message with no code. The dialog never shows it.
    const NOT_FOUND = "The requested resource was not found!";

    async function gone(existing?: RewardsAdminActivity) {
      http.authedPut.mockReset().mockRejectedValue(failure(404, NOT_FOUND));
      http.authedPost.mockReset().mockRejectedValue(failure(404, NOT_FOUND));
      const view = renderDialog(existing);
      if (!existing) await fillValid(view.user);
      await view.user.click(saveButton());
      await within(dialog()).findByText(CATALOG_GONE);
      return view;
    }

    it("says in the catalog's words that it no longer exists, never the server's, and disables Save", async () => {
      const { onClose } = await gone(adminActivity({ version: 3 }));
      expect(dialogAlert()).toHaveTextContent(CATALOG_GONE);
      expect(dialog()).not.toHaveTextContent(NOT_FOUND);
      expect(saveButton()).toBeDisabled();
      expect(within(dialog()).queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(http.authedPut).toHaveBeenCalledTimes(1);
    });

    it("says the same for an add whose sub-category is gone, keeping what was typed", async () => {
      await gone();
      expect(saveButton()).toBeDisabled();
      expect(nameField()).toHaveValue("Fire warden");
      expect(http.authedPost).toHaveBeenCalledTimes(1);
    });

    it("has read the tree again already, so its Close button only closes", async () => {
      const { user, onClose, invalidate } = await gone(adminActivity({ version: 3 }));
      expect(invalidate).toHaveBeenCalledWith({ queryKey: TREE_KEY });
      invalidate.mockClear();
      await user.click(within(dialog()).getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(invalidate).not.toHaveBeenCalled();
    });

    it("puts the alert first and takes focus to it", async () => {
      await gone(adminActivity({ version: 3 }));
      expect(precedes(dialogAlert(), nameField())).toBe(true);
      await waitFor(() => expect(dialogAlert()).toHaveFocus());
    });
  });

  describe("any other refusal", () => {
    it("shows parent_retired in the form's words, in an alert, and stays open", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(409, "This sub-category is retired. Restore it first.", "parent_retired"));
      const { user, onClose } = renderDialog();
      await fillValid(user);
      await user.click(saveButton());

      await within(dialog()).findByText(CATALOG_COPY.parent_retired);
      expect(dialogAlert()).toHaveTextContent(CATALOG_COPY.parent_retired);
      expect(dialog()).not.toHaveTextContent("This sub-category is retired.");
      expect(within(dialog()).queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(saveButton()).toBeEnabled();
    });

    it("shows automatic_activity in the form's words", async () => {
      http.authedPut.mockReset().mockRejectedValue(failure(409, "Server words.", "automatic_activity"));
      const { user } = renderDialog(adminActivity({ approver: "PEOPLE_OPS" }));
      await user.click(saveButton());
      await within(dialog()).findByText(CATALOG_COPY.automatic_activity);
    });

    it("keeps the input and the dialog on a busy catalog (503), and Save sends again", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValueOnce(failure(503, "The catalog is busy. Try again in a moment.", "catalog_busy"))
        .mockResolvedValue(saved);
      const { user, onClose } = renderDialog();
      await fillValid(user);
      await user.click(saveButton());

      await within(dialog()).findByText("The catalog is busy. Try again in a moment.");
      expect(onClose).not.toHaveBeenCalled();
      expect(within(dialog()).queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
      expect(nameField()).toHaveValue("Fire warden");
      expect(coinsField()).toHaveValue("8");
      expect(approverField()).toHaveTextContent("People Operations");
      expect(saveButton()).toBeEnabled();

      await user.click(saveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledTimes(2);
      expect(http.authedPost.mock.calls[1][2]).toEqual(http.authedPost.mock.calls[0][2]);
    });

    it("puts the alert first, above the fields and the hackathon switch, and takes focus to it", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(503, "The catalog is busy. Try again in a moment.", "catalog_busy"));
      const { user } = renderDialog();
      await fillValid(user);
      await user.click(saveButton());

      await within(dialog()).findByText("The catalog is busy. Try again in a moment.");
      expect(precedes(dialogAlert(), nameField())).toBe(true);
      expect(precedes(dialogAlert(), hackathonSwitch())).toBe(true);
      await waitFor(() => expect(dialogAlert()).toHaveFocus());
      expect(nameField()).toHaveValue("Fire warden");
    });

    it("shows the server's message for a refusal with no code, never the raw body", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(new HttpError(rewardsServiceUrls.adminActivities, 500, "<html>stack trace</html>"));
      const { user } = renderDialog();
      await fillValid(user);
      await user.click(saveButton());
      await within(dialog()).findByText("Something went wrong (HTTP 500).");
      expect(dialog()).not.toHaveTextContent("stack trace");
    });
  });

  describe("while it saves", () => {
    it("shows Saving… and disables Save and Cancel until the answer comes", async () => {
      const release = holdNext(http.authedPost);
      const { user, onClose } = renderDialog();
      await fillValid(user);
      await user.click(saveButton());

      const pending = await within(dialog()).findByRole("button", { name: "Saving…" });
      expect(pending).toBeDisabled();
      expect(cancelButton()).toBeDisabled();
      expect(onClose).not.toHaveBeenCalled();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("ignores Escape and a click outside", async () => {
      const release = holdNext(http.authedPost);
      const { user, onClose } = renderDialog();
      await fillValid(user);
      await user.click(saveButton());
      await within(dialog()).findByRole("button", { name: "Saving…" });

      await user.keyboard("{Escape}");
      await user.click(outsideOfDialog());
      expect(onClose).not.toHaveBeenCalled();
      expect(dialog()).toBeInTheDocument();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("sends one request when Save is pressed twice before the dialog has drawn the first press", async () => {
      const release = holdNext(http.authedPost);
      const { user, onClose } = renderDialog();
      await fillValid(user);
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
