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
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RewardsCatalogCategory } from "../api/rewardsTypes";
import { catalog, withoutIcon } from "../testing/fixtures";
import CategoryPicker from "./CategoryPicker";

const [learning, tenure] = catalog().categories;
/** A category from a backend older than icons: the field is not there at all. */
const older: RewardsCatalogCategory = withoutIcon({ ...learning, id: "older", name: "Older" });
const unknown: RewardsCatalogCategory = { ...tenure, id: "unknown", name: "Unknown", icon: "not-in-the-set" };

function renderPicker(categories: readonly RewardsCatalogCategory[] = [learning, tenure], selectedId = "learning") {
  const onSelect = vi.fn();
  render(<CategoryPicker categories={categories} selectedId={selectedId} onSelect={onSelect} />);
  return { user: userEvent.setup(), onSelect };
}

const group = () => screen.getByRole("group", { name: "Category" });
const card = (name: string) => within(group()).getByRole("button", { name: new RegExp(`^${name}`) });
/** The one drawing in a card. */
const iconIn = (element: HTMLElement): SVGElement | null => element.querySelector("svg");

afterEach(() => {
  cleanup();
});

describe("CategoryPicker", () => {
  it("draws a category's own icon in its card", () => {
    renderPicker();
    const icon = iconIn(card("Learning"));
    expect(icon).not.toBeNull();
    expect(icon).toHaveClass("lucide-graduation-cap");
  });

  it("draws the default icon for a category with none, with no field, or with a name outside the set", () => {
    renderPicker([tenure, older, unknown], "tenure");
    for (const name of ["Tenure", "Older", "Unknown"]) {
      expect(iconIn(card(name))).toHaveClass("lucide-award");
    }
  });

  it("hides the icon from assistive tech, and never makes it a stop of its own", () => {
    renderPicker();
    const icon = iconIn(card("Learning"));
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon).toHaveAttribute("focusable", "false");
    expect(icon).not.toHaveAttribute("tabindex");
  });

  it("keeps each card one button named by its name and caption alone", () => {
    renderPicker();
    const buttons = within(group()).getAllByRole("button");
    expect(buttons).toHaveLength(2);
    // The very name the card had before icons came: its two lines of text, run together as the test DOM reads them.
    expect(buttons[0]).toHaveAccessibleName("LearningCertifications, hackathons");
    expect(buttons[1]).toHaveAccessibleName("TenureAdded automatically");
    expect(buttons.map((b) => b.textContent)).toEqual([
      "LearningCertifications, hackathons",
      "TenureAdded automatically",
    ]);
  });

  it("selects a category when its card is pressed, the icon included", async () => {
    const { user, onSelect } = renderPicker();
    expect(card("Learning")).toHaveAttribute("aria-pressed", "true");
    expect(card("Tenure")).toHaveAttribute("aria-pressed", "false");
    const icon = iconIn(card("Tenure"));
    if (!icon) throw new Error("Tenure's card has no icon");
    await user.click(icon);
    expect(onSelect).toHaveBeenCalledWith("tenure");
  });
});
