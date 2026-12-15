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

import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import FilterChips from "./FilterChips";

type Pick = "a" | "b" | undefined;

const OPTIONS = [
  { key: "everything", value: undefined, label: "Everything", badge: 7 },
  { key: "a", value: "a" as const, label: "Alpha", badge: 0 },
  { key: "b", value: "b" as const, label: "Beta" },
];

function renderChips(selected: Pick, onSelect = vi.fn()) {
  render(<FilterChips<Pick> aria-label="Filter things" options={OPTIONS} selected={selected} onSelect={onSelect} />);
  return { onSelect, user: userEvent.setup() };
}

describe("FilterChips", () => {
  it("is a group named by its aria-label, with one button per option and its badge", () => {
    renderChips(undefined);
    const group = screen.getByRole("group", { name: "Filter things" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Everything 7", "Alpha 0", "Beta"]);
  });

  it("can be named by a visible label instead", () => {
    render(
      <>
        <p id="label">Pick one</p>
        <FilterChips<Pick> aria-labelledby="label" options={OPTIONS} selected="a" onSelect={vi.fn()} />
      </>,
    );
    expect(screen.getByRole("group", { name: "Pick one" })).toBeInTheDocument();
  });

  it("shows a badge of zero, and none for an option that has no badge", () => {
    renderChips(undefined);
    expect(screen.getByRole("button", { name: "Alpha 0" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Beta" })).toHaveTextContent(/^Beta$/);
  });

  it("presses the chip whose value is selected, an undefined value included", () => {
    renderChips(undefined);
    expect(screen.getByRole("button", { name: "Everything 7" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Alpha 0" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Beta" })).toHaveAttribute("aria-pressed", "false");
  });

  it("presses the one chip that is selected", () => {
    renderChips("b");
    expect(screen.getByRole("button", { name: "Beta" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Everything 7" })).toHaveAttribute("aria-pressed", "false");
  });

  it("hands the value of the chip pressed, which may be undefined", async () => {
    const { onSelect, user } = renderChips("a");
    await user.click(screen.getByRole("button", { name: "Beta" }));
    expect(onSelect).toHaveBeenLastCalledWith("b");
    await user.click(screen.getByRole("button", { name: "Everything 7" }));
    expect(onSelect).toHaveBeenLastCalledWith(undefined);
  });
});
