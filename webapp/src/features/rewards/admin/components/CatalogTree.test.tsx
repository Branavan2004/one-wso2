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
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { RewardsAdminCategory } from "@features/rewards/api/rewardsTypes";
import { adminCatalog, withoutIcon } from "@features/rewards/testing/fixtures";
import { visibleCatalog } from "../util/catalogTree";
import CatalogTree from "./CatalogTree";

const [learning, workplace, tenure] = adminCatalog().categories;

function renderTree(categories: readonly RewardsAdminCategory[] = [learning, workplace, tenure]) {
  render(
    <MemoryRouter>
      <CatalogTree rows={visibleCatalog(categories, true)} onForm={vi.fn()} onAction={vi.fn()} busy={false} />
    </MemoryRouter>,
  );
}

/** The card of the category with this name. */
function cardOf(name: string): HTMLElement {
  const card = screen.getByRole("heading", { level: 2, name }).closest<HTMLElement>(".MuiCard-root");
  if (!card) throw new Error(`No card for ${name}`);
  return card;
}

afterEach(() => {
  cleanup();
});

describe("CatalogTree", () => {
  it("draws each category's icon on its row", () => {
    renderTree();
    expect(cardOf("Learning").querySelectorAll("svg.lucide-graduation-cap")).toHaveLength(1);
    expect(cardOf("Workplace").querySelectorAll("svg.lucide-shield-check")).toHaveLength(1);
  });

  it("draws the default icon for a category with none, with no field, or with a name outside the set", () => {
    const older = withoutIcon({ ...learning, id: "older", name: "Older" });
    expect(older).not.toHaveProperty("icon");
    renderTree([tenure, older, { ...workplace, id: "unknown", name: "Unknown", icon: "not-in-the-set" }]);
    for (const name of ["Tenure", "Older", "Unknown"]) {
      expect(cardOf(name).querySelectorAll("svg.lucide-award")).toHaveLength(1);
    }
  });

  it("gives a sub-category and an activity no icon of a category", () => {
    renderTree([learning]);
    const card = cardOf("Learning");
    expect(card.querySelectorAll("svg.lucide-graduation-cap, svg.lucide-award")).toHaveLength(1);
  });

  it("hides the icon from assistive tech and leaves the heading its name alone", () => {
    renderTree();
    const icon = cardOf("Learning").querySelector("svg.lucide-graduation-cap");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon).toHaveAttribute("focusable", "false");
    expect(icon).not.toHaveAttribute("tabindex");
    expect(screen.getByRole("heading", { level: 2, name: "Learning" })).toHaveTextContent(/^Learning$/);
  });
});
