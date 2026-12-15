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

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { rewardsAdminPaths } from "../rewardsAdminItems";
import { CATALOG_COPY, CATALOG_IN_USE_RETIRED } from "../util/catalogForm";
import type { CatalogNode, SiblingPlace } from "../util/catalogTree";
import CatalogItemMenu from "./CatalogItemMenu";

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
const middle: SiblingPlace = { first: false, last: false };

function renderMenu(node: CatalogNode = fireMarshal, place: SiblingPlace = middle) {
  const onEdit = vi.fn();
  const onAction = vi.fn();
  render(
    <MemoryRouter>
      <CatalogItemMenu node={node} place={place} onEdit={onEdit} onAction={onAction} />
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), onEdit, onAction };
}

// An open menu hides the page behind it from the accessibility tree, the button that opened it included.
const opener = (name = "Fire marshal") => screen.getByRole("button", { name: `Actions for ${name}`, hidden: true });
const menu = () => screen.getByRole("menu");
const labelsOf = (): string[] =>
  within(menu())
    .getAllByRole("menuitem")
    .map((item) => item.querySelector(".MuiListItemText-primary")?.textContent ?? "");
const item = (label: string) => within(menu()).getByRole("menuitem", { name: new RegExp(`^${label}`) });
const isDisabled = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true";
const reasonOf = (label: string) => item(label).querySelector(".MuiListItemText-secondary")?.textContent;

afterEach(() => {
  cleanup();
});

describe("CatalogItemMenu", () => {
  it("is one button named for its row, which opens a menu", async () => {
    const { user } = renderMenu();
    expect(opener()).toHaveAttribute("aria-haspopup", "menu");
    expect(opener()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await user.click(opener());
    expect(menu()).toBeInTheDocument();
    expect(opener()).toHaveAttribute("aria-expanded", "true");
  });

  it("names the button for each kind of row it sits on", () => {
    renderMenu({ ...fireMarshal, kind: "SUBCATEGORY", name: "Safety" });
    expect(opener("Safety")).toBeInTheDocument();
  });

  describe("an active activity", () => {
    it("offers Edit, both moves, Retire, Delete and History in order, all open when nothing blocks", async () => {
      const { user } = renderMenu();
      await user.click(opener());
      expect(labelsOf()).toEqual(["Edit", "Move up", "Move down", "Retire", "Delete", "History"]);
      for (const label of ["Edit", "Move up", "Move down", "Retire", "Delete", "History"]) {
        expect(isDisabled(item(label))).toBe(false);
      }
    });

    it("runs Edit through onEdit and closes the menu", async () => {
      const { user, onEdit, onAction } = renderMenu();
      await user.click(opener());
      await user.click(item("Edit"));
      expect(onEdit).toHaveBeenCalledTimes(1);
      expect(onAction).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    });

    it.each([
      ["Move up", "up"],
      ["Move down", "down"],
      ["Retire", "retire"],
      ["Delete", "delete"],
    ] as const)("runs %s as the action %s", async (label, action) => {
      const { user, onEdit, onAction } = renderMenu();
      await user.click(opener());
      await user.click(item(label));
      expect(onAction).toHaveBeenCalledTimes(1);
      expect(onAction).toHaveBeenCalledWith(action);
      expect(onEdit).not.toHaveBeenCalled();
    });

    it("links History to this item's history", async () => {
      const { user } = renderMenu();
      await user.click(opener());
      expect(item("History")).toHaveAttribute(
        "href",
        rewardsAdminPaths.catalogHistory({ entityType: "ACTIVITY", entityId: "fire-marshal" }),
      );
    });

    it("links History of a sub-category by its kind", async () => {
      const { user } = renderMenu({ ...fireMarshal, kind: "SUBCATEGORY", id: "safety", name: "Safety" });
      await user.click(opener("Safety"));
      expect(item("History")).toHaveAttribute(
        "href",
        rewardsAdminPaths.catalogHistory({ entityType: "SUBCATEGORY", entityId: "safety" }),
      );
    });
  });

  describe("the moves", () => {
    it("disables Move up for the first, with its reason, and leaves Move down open", async () => {
      const { user, onAction } = renderMenu(fireMarshal, { first: true, last: false });
      await user.click(opener());
      expect(isDisabled(item("Move up"))).toBe(true);
      expect(reasonOf("Move up")).toBe("Already first.");
      expect(isDisabled(item("Move down"))).toBe(false);
      expect(reasonOf("Move down")).toBeUndefined();
      // A disabled item takes no pointer events, so the click is sent straight to it.
      fireEvent.click(item("Move up"));
      expect(onAction).not.toHaveBeenCalled();
    });

    it("disables Move down for the last, with its reason, and leaves Move up open", async () => {
      const { user } = renderMenu(fireMarshal, { first: false, last: true });
      await user.click(opener());
      expect(isDisabled(item("Move down"))).toBe(true);
      expect(reasonOf("Move down")).toBe("Already last.");
      expect(isDisabled(item("Move up"))).toBe(false);
    });

    it("disables both for an only child", async () => {
      const { user } = renderMenu(fireMarshal, { first: true, last: true });
      await user.click(opener());
      expect(isDisabled(item("Move up"))).toBe(true);
      expect(isDisabled(item("Move down"))).toBe(true);
    });
  });

  describe("by keyboard", () => {
    it("reaches a blocked action with the arrow keys, and reads its reason with its name", async () => {
      const { user, onAction } = renderMenu({ ...fireMarshal, claimed: true });
      await user.click(opener());
      // The menu opens on Edit; Delete is four items down, behind Move up, Move down and Retire.
      await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
      expect(item("Delete")).toHaveFocus();
      expect(item("Delete")).toHaveAttribute("aria-disabled", "true");
      expect(item("Delete")).toHaveAccessibleName(expect.stringContaining(CATALOG_COPY.in_use));
      expect(item("Delete")).toHaveAccessibleName(expect.stringMatching(/^Delete/));

      // Enter on it does nothing, and the menu stays for the next arrow.
      await user.keyboard("{Enter}");
      expect(onAction).not.toHaveBeenCalled();
      expect(menu()).toBeInTheDocument();
      await user.keyboard("{ArrowDown}");
      expect(item("History")).toHaveFocus();
    });

    it("reaches Move up at the top, with its reason, and does not move", async () => {
      const { user, onAction } = renderMenu(fireMarshal, { first: true, last: false });
      await user.click(opener());
      await user.keyboard("{ArrowDown}");
      expect(item("Move up")).toHaveFocus();
      expect(item("Move up")).toHaveAccessibleName(expect.stringContaining("Already first."));
      await user.keyboard("{Enter}");
      expect(onAction).not.toHaveBeenCalled();
    });

    it("reaches Retire of a group with active children, and Restore under a retired parent", async () => {
      const { user } = renderMenu({ ...fireMarshal, kind: "SUBCATEGORY", children: 2, activeChildren: 1 });
      await user.click(opener());
      await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
      expect(item("Retire")).toHaveFocus();
      expect(item("Retire")).toHaveAccessibleName(expect.stringContaining(CATALOG_COPY.has_active_children));
      cleanup();

      const retiredUnderRetired = renderMenu({ ...fireMarshal, active: false, parentActive: false });
      await retiredUnderRetired.user.click(opener());
      // The menu opens on the first open item, Delete; Restore is blocked, above it.
      expect(item("Delete")).toHaveFocus();
      await retiredUnderRetired.user.keyboard("{ArrowUp}");
      expect(item("Restore")).toHaveFocus();
      expect(item("Restore")).toHaveAccessibleName(expect.stringContaining(CATALOG_COPY.parent_retired));
    });

    it("still runs an open action by Enter", async () => {
      const { user, onAction } = renderMenu();
      await user.click(opener());
      await user.keyboard("{ArrowDown}{Enter}");
      expect(onAction).toHaveBeenCalledWith("up");
    });
  });

  describe("an action the backend would refuse", () => {
    it("lets its reason wrap, so a phone's narrow menu does not clip it", async () => {
      const { user } = renderMenu({ ...fireMarshal, claimed: true });
      await user.click(opener());
      const style = getComputedStyle(item("Delete"));
      expect(style.whiteSpace).toBe("normal");
      expect(style.maxWidth).toBe("320px");
    });

    it("disables Retire of a parent with an active child, with the reason", async () => {
      const { user, onAction } = renderMenu({ ...fireMarshal, kind: "SUBCATEGORY", children: 2, activeChildren: 1 });
      await user.click(opener());
      expect(isDisabled(item("Retire"))).toBe(true);
      expect(reasonOf("Retire")).toBe(CATALOG_COPY.has_active_children);
      fireEvent.click(item("Retire"));
      expect(onAction).not.toHaveBeenCalled();
    });

    it("disables Delete of a claimed activity, with the in-use reason", async () => {
      const { user, onAction } = renderMenu({ ...fireMarshal, claimed: true });
      await user.click(opener());
      expect(isDisabled(item("Delete"))).toBe(true);
      expect(reasonOf("Delete")).toBe(CATALOG_COPY.in_use);
      fireEvent.click(item("Delete"));
      expect(onAction).not.toHaveBeenCalled();
    });

    it("disables Delete of a group with children, retired ones included, with the children reason", async () => {
      const { user } = renderMenu({ ...fireMarshal, kind: "CATEGORY", children: 1, activeChildren: 0 });
      await user.click(opener());
      expect(isDisabled(item("Delete"))).toBe(true);
      expect(reasonOf("Delete")).toBe(CATALOG_COPY.has_children);
      // Nothing active is inside, so retiring it is open.
      expect(isDisabled(item("Retire"))).toBe(false);
    });

    it("still offers Edit and History on a claimed activity", async () => {
      const { user } = renderMenu({ ...fireMarshal, claimed: true });
      await user.click(opener());
      expect(isDisabled(item("Edit"))).toBe(false);
      expect(isDisabled(item("History"))).toBe(false);
    });
  });

  describe("a retired item", () => {
    const retired: CatalogNode = { ...fireMarshal, active: false };

    it("offers Restore, Delete and History only", async () => {
      const { user } = renderMenu(retired);
      await user.click(opener());
      expect(labelsOf()).toEqual(["Restore", "Delete", "History"]);
    });

    it("runs Restore and Delete as actions", async () => {
      const { user, onAction } = renderMenu(retired);
      await user.click(opener());
      await user.click(item("Restore"));
      await user.click(opener());
      await user.click(item("Delete"));
      expect(onAction.mock.calls).toEqual([["restore"], ["delete"]]);
    });

    it("disables Restore under a retired parent, with the reason", async () => {
      const { user, onAction } = renderMenu({ ...retired, parentActive: false });
      await user.click(opener());
      expect(isDisabled(item("Restore"))).toBe(true);
      expect(reasonOf("Restore")).toBe(CATALOG_COPY.parent_retired);
      fireEvent.click(item("Restore"));
      expect(onAction).not.toHaveBeenCalled();
      // Delete is a separate question.
      expect(isDisabled(item("Delete"))).toBe(false);
    });

    it("disables Delete of a retired claimed activity, saying it stays retired, not to retire it", async () => {
      const { user } = renderMenu({ ...retired, claimed: true });
      await user.click(opener());
      expect(isDisabled(item("Delete"))).toBe(true);
      expect(reasonOf("Delete")).toBe(CATALOG_IN_USE_RETIRED);
      expect(reasonOf("Delete")).not.toMatch(/retire it/i);
    });
  });

  describe("an automatic activity", () => {
    it("offers History only", async () => {
      const { user } = renderMenu({ ...fireMarshal, name: "Work anniversary", automatic: true });
      await user.click(opener("Work anniversary"));
      expect(labelsOf()).toEqual(["History"]);
    });
  });
});
