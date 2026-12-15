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
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RewardsCatalogCategory } from "../api/rewardsTypes";
import { activity } from "../testing/fixtures";
import SubcategoryChips from "./SubcategoryChips";

/** What the backend makes of repeated names: the second one's id gets a "-2", and none is refused. */
const category: RewardsCatalogCategory = {
  id: "learning",
  name: "Learning",
  caption: "Courses and certificates",
  subcategories: [
    { id: "certifications", name: "Certifications", activities: [activity({ id: "cert-1", coins: 10 })] },
    { id: "certifications-2", name: "Certifications", activities: [activity({ id: "cert-2", coins: 20 })] },
    { id: "all", name: "All", activities: [activity({ id: "other", coins: 5 })] },
  ],
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("SubcategoryChips", () => {
  it("shows a chip for every sub-category and for All, though names repeat, with no key warning", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<SubcategoryChips category={category} selectedId="" onSelect={vi.fn()} />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "All",
      "Certifications 10 coins",
      "Certifications 20 coins",
      "All 5 coins",
    ]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("selects the id of the chip pressed, so same-named sub-categories stay apart", async () => {
    const onSelect = vi.fn();
    render(<SubcategoryChips category={category} selectedId="" onSelect={onSelect} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Certifications 20 coins" }));
    expect(onSelect).toHaveBeenLastCalledWith("certifications-2");
    await user.click(screen.getByRole("button", { name: "Certifications 10 coins" }));
    expect(onSelect).toHaveBeenLastCalledWith("certifications");
  });

  it("keeps the All chip apart from a sub-category named All", async () => {
    const onSelect = vi.fn();
    render(<SubcategoryChips category={category} selectedId="all" onSelect={onSelect} />);
    const user = userEvent.setup();
    expect(screen.getByRole("button", { name: "All 5 coins" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(onSelect).toHaveBeenLastCalledWith("");
    await user.click(screen.getByRole("button", { name: "All 5 coins" }));
    expect(onSelect).toHaveBeenLastCalledWith("all");
  });

  it("presses the chip of the selected sub-category only", () => {
    render(<SubcategoryChips category={category} selectedId="certifications-2" onSelect={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Certifications 20 coins" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Certifications 10 coins" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
  });
});
