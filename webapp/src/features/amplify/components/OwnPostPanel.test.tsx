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
import { fireEvent, render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({ values: undefined as Record<string, number> | undefined }));
vi.mock("../api/useAmplifyData", () => ({ usePointValues: () => ({ data: h.values }) }));
vi.mock("./WriteOwnPostDialog", () => ({
  default: ({ open }: { open: boolean }) => (open ? <div>write dialog</div> : null),
}));

import OwnPostPanel from "./OwnPostPanel";

describe("OwnPostPanel", () => {
  it("prompts for an own post and opens the dialog", () => {
    render(<OwnPostPanel />);
    expect(screen.getByRole("heading", { name: "Write your own post about Choreo Labs" })).toBeTruthy();
    expect(screen.queryByText("write dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Write a post" }));
    expect(screen.getByText("write dialog")).toBeTruthy();
  });

  it("states the points at the default rule while the values load, earned once the post is on LinkedIn", () => {
    h.values = undefined;
    render(<OwnPostPanel />);
    expect(screen.getByRole("region", { name: "Your own post" }).textContent).toContain(
      "Amplify posts it on your LinkedIn, and it earns +10 once it's posted.",
    );
  });

  it("states the points in force", () => {
    h.values = { OWN_POST: 12, OWN_POST_AMPLIFIED: 30 };
    render(<OwnPostPanel />);
    expect(screen.getByRole("region", { name: "Your own post" }).textContent).toContain("earns +12 once it's posted");
  });

  it("lists no posts; those show on My points & Coins", () => {
    render(<OwnPostPanel />);
    expect(screen.queryByRole("list")).toBeNull();
  });
});
