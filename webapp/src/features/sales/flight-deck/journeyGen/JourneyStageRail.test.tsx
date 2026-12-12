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
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import JourneyStageRail from "./JourneyStageRail";
import { STAGES, type StageKey } from "./journeyTypes";

const counts = Object.fromEntries(STAGES.map((s) => [s.key, 0])) as Record<StageKey, number>;
const show = (active: StageKey = "product", onChange = vi.fn()) => {
  render(<JourneyStageRail counts={counts} active={active} onChange={onChange} />);
  return onChange;
};
const tab = (key: StageKey) => screen.getByRole("tab", { name: new RegExp(STAGES.find((s) => s.key === key)!.title) });

describe("the stage list with a keyboard", () => {
  it("is entered with Tab at the chosen stage only, and Tab then leaves it", async () => {
    show("pricing");
    expect(tab("pricing")).toHaveAttribute("tabindex", "0");
    expect(screen.getAllByRole("tab").filter((t) => t.getAttribute("tabindex") === "0")).toHaveLength(1);
    await userEvent.tab();
    expect(tab("pricing")).toHaveFocus();
  });

  it("moves focus with the arrows of its layout (a row in tests), around the ends, with Home and End", async () => {
    show("product");
    tab("product").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(tab("problems")).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(tab("certify")).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(tab("product")).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(tab("certify")).toHaveFocus();
  });

  it("chooses a stage only with Enter or Space, not by moving focus", async () => {
    const onChange = show("product");
    tab("product").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("problems");
    await userEvent.keyboard("{ArrowRight} ");
    expect(onChange).toHaveBeenLastCalledWith("icp");
  });
});
