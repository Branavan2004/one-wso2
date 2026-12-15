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
import { QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";

const http = vi.hoisted(() => ({ authedPost: vi.fn(), authedDelete: vi.fn() }));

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
  authedDelete: http.authedDelete,
}));

import { HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { CATALOG_REFRESH_WAIT_MS } from "../api/useCatalogMutations";
import { CATALOG_COPY, CATALOG_GONE } from "../util/catalogForm";
import type { CatalogNode } from "../util/catalogTree";
import CatalogConfirmDialog from "./CatalogConfirmDialog";

const TREE_KEY = ["rewards", "nimal", "admin", "catalog"];
const CONFLICT = "Someone changed this activity. Reload to see their change.";

const fireMarshal: CatalogNode = {
  kind: "ACTIVITY",
  id: "fire-marshal",
  name: "Fire marshal",
  version: 4,
  active: true,
  automatic: false,
  claimed: false,
  children: 0,
  activeChildren: 0,
  parentActive: true,
};
const safety: CatalogNode = { ...fireMarshal, kind: "SUBCATEGORY", id: "safety", name: "Safety", version: 1 };
const workplace: CatalogNode = { ...fireMarshal, kind: "CATEGORY", id: "workplace", name: "Workplace", version: 0 };

const failure = (status: number, message: string, errorCode?: string) =>
  new HttpError(rewardsServiceUrls.adminCatalog, status, JSON.stringify({ message, errorCode }));

type Action = "retire" | "restore" | "delete";

/** The write each action sends: a POST for retire and restore, a DELETE for delete. */
const writeOf = (action: Action) => (action === "delete" ? http.authedDelete : http.authedPost);

/** Holds the answer to the next write until the returned function is called. */
function holdNext(action: Action): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  writeOf(action).mockImplementationOnce(async () => {
    await gate;
    return null;
  });
  return release;
}

function renderDialog(action: Action, node: CatalogNode = fireMarshal) {
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const ui = (now: CatalogNode) => (
    <QueryClientProvider client={client}>
      <CatalogConfirmDialog action={action} node={now} onClose={onClose} />
    </QueryClientProvider>
  );
  const view = render(ui(node));
  return {
    user: userEvent.setup(),
    client,
    onClose,
    invalidate,
    rerenderWith: (now: CatalogNode) => view.rerender(ui(now)),
    ...view,
  };
}

const dialog = () => screen.getByRole("dialog", { name: /^(Retire|Restore|Delete) .+\?$/ });
const confirmButton = () => within(dialog()).getByRole("button", { name: /^(Retir|Restor|Delet)/ });
const cancelButton = () => within(dialog()).getByRole("button", { name: "Cancel" });
const outsideOfDialog = (): Element => {
  const containers = document.querySelectorAll(".MuiDialog-container");
  return containers[containers.length - 1];
};
/** The alert of the dialog itself. */
const dialogAlert = () => dialog().querySelector<HTMLElement>(".MuiAlert-root");
/** Whether `first` comes before `second` in the document: what a reader meets first. */
const precedes = (first: Element | null, second: Element): boolean =>
  first !== null && Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  http.authedPost.mockReset().mockResolvedValue(null);
  http.authedDelete.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
});

describe("CatalogConfirmDialog", () => {
  describe("the question", () => {
    it.each([
      [
        "retire",
        "Retire Fire marshal?",
        "Employees stop seeing it within 5 minutes. Claims already sent keep it, waiting ones can still be decided, " +
          "and you can restore it later.",
        "Retire",
      ],
      ["restore", "Restore Fire marshal?", "Employees see it again within 5 minutes.", "Restore"],
      [
        "delete",
        "Delete Fire marshal?",
        "No claim has used it, so it is removed for good. This can't be undone.",
        "Delete",
      ],
    ] as const)("asks to %s in its title and text, with Cancel and the action", (action, title, text, button) => {
      renderDialog(action);
      expect(screen.getByRole("heading", { level: 2, name: title })).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: title })).toHaveTextContent(text);
      expect(cancelButton()).toBeEnabled();
      expect(confirmButton()).toHaveTextContent(new RegExp(`^${button}$`));
      expect(confirmButton()).toBeEnabled();
    });

    it.each([
      ["retire", "Employees stop seeing it within 5 minutes."],
      ["restore", "Employees see it again within 5 minutes."],
      ["delete", "This can't be undone."],
    ] as const)("announces what %s does with its question, as the dialog's description", (action, text) => {
      renderDialog(action);
      expect(dialog()).toHaveAccessibleDescription(expect.stringContaining(text));
    });

    it.each([
      ["a category", workplace, "Delete Workplace?"],
      ["a sub-category", safety, "Delete Safety?"],
    ] as const)(
      "says that %s is empty, so it is removed for good, and does not speak of claims",
      (_kind, node, title) => {
        renderDialog("delete", node);
        const text = "It is empty, so it is removed for good. This can't be undone.";
        expect(screen.getByRole("dialog", { name: title })).toHaveTextContent(text);
        expect(dialog()).toHaveAccessibleDescription(text);
        expect(dialog()).not.toHaveTextContent("claim");
      },
    );

    it("keeps the claim wording for an activity, the one thing a claim can have used", () => {
      renderDialog("delete", fireMarshal);
      expect(dialog()).toHaveTextContent("No claim has used it, so it is removed for good. This can't be undone.");
      expect(dialog()).not.toHaveTextContent("It is empty");
    });

    it.each([workplace, safety])("words a retire and a restore of a $kind alike, whatever the kind", (node) => {
      renderDialog("retire", node);
      expect(dialog()).toHaveTextContent("Employees stop seeing it within 5 minutes.");
      cleanup();
      renderDialog("restore", node);
      expect(dialog()).toHaveTextContent("Employees see it again within 5 minutes.");
    });

    it("opens with focus held by the dialog, not left on the page behind it", () => {
      renderDialog("delete");
      // The modal's own container takes it, which is the dialog's paper's parent.
      expect(document.activeElement?.closest(".MuiDialog-root")).toBe(dialog().closest(".MuiDialog-root"));
    });

    it("sends nothing on its own", () => {
      renderDialog("retire");
      expect(http.authedPost).not.toHaveBeenCalled();
      expect(http.authedDelete).not.toHaveBeenCalled();
    });

    it("names a group by its own name", () => {
      renderDialog("retire", safety);
      expect(screen.getByRole("heading", { level: 2, name: "Retire Safety?" })).toBeInTheDocument();
    });

    it("closes with Cancel, Escape and a click outside, without sending anything", async () => {
      const { user, onClose } = renderDialog("delete");
      await user.click(cancelButton());
      await user.keyboard("{Escape}");
      await user.click(outsideOfDialog());
      expect(onClose).toHaveBeenCalledTimes(3);
      expect(http.authedDelete).not.toHaveBeenCalled();
    });
  });

  describe("what it sends", () => {
    it("retires with the node's version", async () => {
      const { user, onClose } = renderDialog("retire");
      await user.click(confirmButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledTimes(1);
      expect(http.authedPost).toHaveBeenCalledWith(
        rewardsServiceUrls.adminCatalogRetirement("activities", "fire-marshal"),
        "token",
        { version: 4 },
      );
    });

    it("restores with the node's version", async () => {
      const { user, onClose } = renderDialog("restore", { ...fireMarshal, active: false, version: 7 });
      await user.click(confirmButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledWith(
        rewardsServiceUrls.adminCatalogRestoration("activities", "fire-marshal"),
        "token",
        { version: 7 },
      );
    });

    it("deletes with the node's version in the query", async () => {
      const { user, onClose } = renderDialog("delete", safety);
      await user.click(confirmButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedDelete).toHaveBeenCalledTimes(1);
      expect(http.authedDelete).toHaveBeenCalledWith(
        `${rewardsServiceUrls.adminCatalogItem("subcategories", "safety")}?version=1`,
        "token",
      );
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("sends the version it was opened at, even if the tree behind it is read again", async () => {
      const { user, rerenderWith } = renderDialog("retire");
      rerenderWith({ ...fireMarshal, version: 5 });
      await user.click(confirmButton());
      await waitFor(() => expect(http.authedPost).toHaveBeenCalledTimes(1));
      expect(http.authedPost.mock.calls[0][2]).toEqual({ version: 4 });
    });

    it("reads the tree again once the write is done", async () => {
      const { user, onClose, invalidate } = renderDialog("retire");
      await user.click(confirmButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(invalidate).toHaveBeenCalledWith({ queryKey: TREE_KEY });
    });
  });

  describe("when the read of the tree after the write does not answer", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("closes after a few seconds, once the write has answered, and does not send it again", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const { client, onClose } = renderDialog("retire");
      // A page holds the tree, and its read never answers.
      const observer = new QueryObserver(client, { queryKey: TREE_KEY, queryFn: () => new Promise(() => {}) });
      const stop = observer.subscribe(() => {});
      const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

      act(() => {
        fireEvent.click(confirmButton());
      });
      await advance(CATALOG_REFRESH_WAIT_MS - 1);
      expect(http.authedPost).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();
      expect(within(dialog()).getByRole("button", { name: "Retiring…" })).toBeDisabled();

      await advance(10);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(http.authedPost).toHaveBeenCalledTimes(1);
      stop();
    });
  });

  describe("while it sends", () => {
    it("shows the action's -ing word and disables both buttons until the answer comes", async () => {
      const release = holdNext("delete");
      const { user, onClose } = renderDialog("delete");
      await user.click(confirmButton());

      const pending = await within(dialog()).findByRole("button", { name: "Deleting…" });
      expect(pending).toBeDisabled();
      expect(cancelButton()).toBeDisabled();

      await user.keyboard("{Escape}");
      await user.click(outsideOfDialog());
      expect(onClose).not.toHaveBeenCalled();
      expect(dialog()).toBeInTheDocument();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it.each([
      ["retire", "Retiring…"],
      ["restore", "Restoring…"],
    ] as const)("reads %s as %s", async (action, word) => {
      const release = holdNext(action);
      const { user, onClose } = renderDialog(action);
      await user.click(confirmButton());
      expect(await within(dialog()).findByRole("button", { name: word })).toBeDisabled();
      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("sends one request when the action is pressed twice before the dialog has drawn the first press", async () => {
      const release = holdNext("retire");
      const { onClose } = renderDialog("retire");
      const button = confirmButton();
      act(() => {
        fireEvent.click(button);
        fireEvent.click(button);
      });
      await within(dialog()).findByRole("button", { name: "Retiring…" });
      expect(http.authedPost).toHaveBeenCalledTimes(1);

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });
  });

  describe("a version that moved on", () => {
    async function conflict(action: Action = "retire") {
      writeOf(action).mockReset().mockRejectedValue(failure(409, CONFLICT, "version_conflict"));
      const view = renderDialog(action);
      await view.user.click(confirmButton());
      await within(dialog()).findByText(CONFLICT);
      return view;
    }

    it("retire refused as changed by someone else: shows the server's message with a Reload button", async () => {
      const { onClose } = await conflict();
      expect(dialogAlert()).toHaveTextContent(CONFLICT);
      expect(within(dialog()).getByRole("button", { name: "Reload" })).toBeInTheDocument();
      expect(confirmButton()).toBeDisabled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("reads the tree again on Reload and closes", async () => {
      const { user, onClose, invalidate } = await conflict();
      invalidate.mockClear();
      await user.click(within(dialog()).getByRole("button", { name: "Reload" }));
      expect(invalidate).toHaveBeenCalledWith({ queryKey: TREE_KEY });
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(http.authedPost).toHaveBeenCalledTimes(1);
    });

    it("answers a delete the same way", async () => {
      await conflict("delete");
      expect(within(dialog()).getByRole("button", { name: "Reload" })).toBeInTheDocument();
      expect(http.authedDelete).toHaveBeenCalledTimes(1);
    });

    it("lets Cancel close it without reloading", async () => {
      const { user, onClose, invalidate } = await conflict();
      invalidate.mockClear();
      await user.click(cancelButton());
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(invalidate).not.toHaveBeenCalled();
    });
  });

  describe("a refusal that names a rule", () => {
    it("shows the form's words for a retire refused with 409 has_active_children, and stays open", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(409, "Server words.", "has_active_children"));
      const { user, onClose } = renderDialog("retire", safety);
      await user.click(confirmButton());
      await within(dialog()).findByText(CATALOG_COPY.has_active_children);
      expect(dialogAlert()).toHaveTextContent(CATALOG_COPY.has_active_children);
      expect(within(dialog()).queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(confirmButton()).toBeEnabled();
    });

    it("shows the form's words for a delete refused with 409 in_use", async () => {
      http.authedDelete.mockReset().mockRejectedValue(failure(409, "Server words.", "in_use"));
      const { user, onClose } = renderDialog("delete");
      await user.click(confirmButton());
      await within(dialog()).findByText(CATALOG_COPY.in_use);
      expect(onClose).not.toHaveBeenCalled();
    });

    it("shows the form's words for a delete refused with 409 has_children", async () => {
      http.authedDelete.mockReset().mockRejectedValue(failure(409, "Server words.", "has_children"));
      const { user } = renderDialog("delete", safety);
      await user.click(confirmButton());
      await within(dialog()).findByText(CATALOG_COPY.has_children);
    });

    it("shows the form's words for a restore refused with 409 parent_retired", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(409, "Server words.", "parent_retired"));
      const { user } = renderDialog("restore", { ...fireMarshal, active: false });
      await user.click(confirmButton());
      await within(dialog()).findByText(CATALOG_COPY.parent_retired);
    });

    it("reads the tree again after a refusal that the tree explains", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(409, "Server words.", "has_active_children"));
      const { user, invalidate } = renderDialog("retire", safety);
      await user.click(confirmButton());
      await within(dialog()).findByText(CATALOG_COPY.has_active_children);
      expect(invalidate).toHaveBeenCalledWith({ queryKey: TREE_KEY });
    });
  });

  describe("a busy catalog", () => {
    it("keeps the dialog open on 503 catalog_busy with the server's message, and the action tries again", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValueOnce(failure(503, "The catalog is busy. Try again in a moment.", "catalog_busy"))
        .mockResolvedValue(null);
      const { user, onClose } = renderDialog("retire");
      await user.click(confirmButton());

      await within(dialog()).findByText("The catalog is busy. Try again in a moment.");
      expect(onClose).not.toHaveBeenCalled();
      expect(within(dialog()).queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
      expect(confirmButton()).toBeEnabled();
      await waitFor(() => expect(dialogAlert()).toHaveFocus());

      await user.click(confirmButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledTimes(2);
      expect(http.authedPost.mock.calls[1][2]).toEqual({ version: 4 });
    });
  });

  describe("an item that is gone", () => {
    // The backend's real 404: a generic router message with no code. The dialog never shows it.
    const NOT_FOUND = "The requested resource was not found!";

    async function gone(action: Action, node: CatalogNode = fireMarshal) {
      writeOf(action).mockReset().mockRejectedValue(failure(404, NOT_FOUND));
      const view = renderDialog(action, node);
      await view.user.click(confirmButton());
      await within(dialog()).findByText(CATALOG_GONE);
      return view;
    }

    it.each(["retire", "restore", "delete"] as const)(
      "says in the catalog's words that it no longer exists on a %s, never the server's, and stays open",
      async (action) => {
        const { onClose } = await gone(action);
        expect(dialogAlert()).toHaveTextContent(CATALOG_GONE);
        expect(dialog()).not.toHaveTextContent(NOT_FOUND);
        expect(onClose).not.toHaveBeenCalled();
        expect(writeOf(action)).toHaveBeenCalledTimes(1);
      },
    );

    it("holds the action, since it could only be refused again, and offers Close and Cancel", async () => {
      await gone("retire");
      expect(confirmButton()).toBeDisabled();
      expect(within(dialog()).queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
      expect(within(dialog()).getByRole("button", { name: "Close" })).toBeEnabled();
      expect(cancelButton()).toBeEnabled();
    });

    it("has read the tree again already, so its Close button only closes", async () => {
      const { user, onClose, invalidate } = await gone("delete");
      expect(invalidate).toHaveBeenCalledWith({ queryKey: TREE_KEY });
      invalidate.mockClear();
      await user.click(within(dialog()).getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(invalidate).not.toHaveBeenCalled();
    });

    it("puts the alert first, above the question's text, and takes focus to it", async () => {
      await gone("retire");
      expect(precedes(dialogAlert(), within(dialog()).getByText(/^Employees stop seeing it/))).toBe(true);
      await waitFor(() => expect(dialogAlert()).toHaveFocus());
    });

    it("keeps the question as the dialog's description, not the alert", async () => {
      await gone("delete");
      expect(dialog()).toHaveAccessibleDescription(expect.stringContaining("This can't be undone."));
      expect(dialog()).not.toHaveAccessibleDescription(expect.stringContaining(CATALOG_GONE));
    });
  });

  describe("any other failure", () => {
    it("shows the server's message and stays open with the action ready", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(500, "Something broke on our side."));
      const { user, onClose } = renderDialog("retire");
      await user.click(confirmButton());
      await within(dialog()).findByText("Something broke on our side.");
      expect(onClose).not.toHaveBeenCalled();
      expect(confirmButton()).toBeEnabled();
    });
  });
});
