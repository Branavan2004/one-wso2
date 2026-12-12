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

const none = Object.fromEntries(STAGES.map((s) => [s.key, 0])) as Record<StageKey, number>;

describe("the stage rail", () => {
  it("lists the ten stages in order, each with its number, title and subtitle", () => {
    render(<JourneyStageRail counts={none} active="product" onChange={() => undefined} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(10);
    expect(tabs[0]).toHaveTextContent("1");
    expect(tabs[0]).toHaveTextContent("Product and platform");
    expect(tabs[0]).toHaveTextContent("What it is");
    expect(tabs[9]).toHaveTextContent("Get certified");
    expect(tabs[9]).toHaveTextContent("Prove it");
  });

  it("marks only the chosen stage as selected", () => {
    render(<JourneyStageRail counts={none} active="icp" onChange={() => undefined} />);
    expect(screen.getAllByRole("tab").filter((t) => t.getAttribute("aria-selected") === "true").map((t) => t.textContent)).toEqual([expect.stringContaining("ICP and buying signals")]);
  });

  it("shows how many sections each stage has, in words a screen reader can read", () => {
    render(<JourneyStageRail counts={{ ...none, product: 6, problems: 1 }} active="product" onChange={() => undefined} />);
    expect(screen.getByLabelText("6 sections")).toHaveTextContent("6");
    expect(screen.getByLabelText("1 section")).toHaveTextContent("1");
    expect(screen.getAllByLabelText("0 sections")).toHaveLength(8);
  });

  it("tells which stage was chosen", async () => {
    const onChange = vi.fn();
    render(<JourneyStageRail counts={none} active="product" onChange={onChange} />);
    await userEvent.click(screen.getByRole("tab", { name: /Battlecards/ }));
    expect(onChange).toHaveBeenCalledWith("battlecards");
  });
});
