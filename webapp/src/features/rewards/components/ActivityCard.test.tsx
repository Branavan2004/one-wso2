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

import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { activity } from "../testing/fixtures";
import type { RewardsCatalogActivity } from "../api/rewardsTypes";
import ActivityCard from "./ActivityCard";

function renderCard(a: RewardsCatalogActivity) {
  return render(
    <MemoryRouter>
      <ActivityCard activity={a} path="Learning › Certifications" />
    </MemoryRouter>,
  );
}

// jsdom has no layout engine, so these check the styles that place the coins and the link, not where they land at a
// given width.
describe("ActivityCard", () => {
  it("puts the coins above Claim this, in one column, on every card", () => {
    // 8 coins is narrower than Claim this: before, such a card put the two side by side.
    for (const coins of [8, 10, 100]) {
      const { unmount } = renderCard(activity({ coins }));
      const amount = screen.getByText(`${coins} coins`);
      const link = screen.getByRole("link", { name: "Claim this" });
      const column = amount.parentElement as HTMLElement;
      expect(column).toContainElement(link);
      expect(getComputedStyle(column).flexDirection).toBe("column");
      expect(getComputedStyle(column).flexWrap).not.toBe("wrap");
      expect(amount.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      unmount();
    }
  });

  it("keeps the column at the right of the card, also when it moves below the text", () => {
    renderCard(activity());
    const column = screen.getByText("10 coins").parentElement as HTMLElement;
    expect(getComputedStyle(column).marginLeft).toBe("auto");
    expect(getComputedStyle(column).flexGrow).toBe("0");
  });

  it("right-aligns the coins and Claim this, so a narrow amount shares the link's right edge", () => {
    renderCard(activity({ coins: 8 }));
    const column = screen.getByText("8 coins").parentElement as HTMLElement;
    expect(getComputedStyle(column).alignItems).toBe("flex-end");
  });

  it("lets the column move below the text when the card is too narrow for one line", () => {
    renderCard(activity());
    const column = screen.getByText("10 coins").parentElement as HTMLElement;
    const card = column.parentElement as HTMLElement;
    const text = column.previousElementSibling as HTMLElement;
    expect(text).toContainElement(screen.getByRole("heading", { name: activity().name }));
    // The card wraps, and the text asks for 320px and takes every spare pixel, so the column goes below it on a
    // narrow card and beside it on a wide one.
    expect(getComputedStyle(card).display).toBe("flex");
    expect(getComputedStyle(card).flexWrap).toBe("wrap");
    expect(getComputedStyle(text).flexBasis).toBe("320px");
    expect(getComputedStyle(text).flexGrow).toBe("999");
  });

  it("shows only the coins for an automatic activity", () => {
    renderCard(activity({ automatic: true, approver: "AUTOMATIC" }));
    expect(screen.getByText("10 coins")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Claim this" })).not.toBeInTheDocument();
  });
});
