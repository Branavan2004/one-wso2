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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import userEvent from "@testing-library/user-event";

// Stand-ins for the data hooks: they pull Asgardeo in, which does not resolve under vitest's ESM loader.
const mocks = vi.hoisted(() => ({ basis: { configured: true } as Record<string, unknown>, gate: {} as Record<string, unknown> }));
vi.mock("../api/useFlightDeckHome", () => ({ useFlightDeckBasis: () => mocks.basis }));
vi.mock("../admin/useFlightDeckAdminGate", () => ({ useFlightDeckAdminGate: () => mocks.gate }));
vi.mock("../admin/UnindexedContentTab", () => ({ default: () => <div>The unindexed tab</div> }));
vi.mock("../admin/IndexExistingTab", () => ({ default: () => <div>The index tab</div> }));

import SmartSearchIndexPage from "./SmartSearchIndexPage";

beforeEach(() => {
  mocks.basis = { configured: true };
  mocks.gate = { isAdmin: true, isResolving: false, isError: false, retry: vi.fn() };
});

describe("the Smart Search Index page", () => {
  it("shows an admin its two tabs, on Unindexed Content first", () => {
    render(<MemoryRouter><SmartSearchIndexPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Smart Search Index");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Unindexed Content", "Index Existing Content"]);
    expect(screen.getByText("The unindexed tab")).toBeInTheDocument();
  });

  it("links an admin back to the Flight Deck Editor", () => {
    render(<MemoryRouter><SmartSearchIndexPage /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Flight Deck Editor" })).toHaveAttribute("href", "/sales/admin-panel/flight-deck-editor");
  });

  it("switches to Index Existing Content and back", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><SmartSearchIndexPage /></MemoryRouter>);
    await user.click(screen.getByRole("tab", { name: "Index Existing Content" }));
    expect(screen.getByText("The index tab")).toBeInTheDocument();
    expect(screen.queryByText("The unindexed tab")).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Unindexed Content" }));
    expect(screen.getByText("The unindexed tab")).toBeInTheDocument();
  });

  it("says it is for admins to anyone else, and shows neither tab", () => {
    mocks.gate = { ...mocks.gate, isAdmin: false };
    render(<MemoryRouter><SmartSearchIndexPage /></MemoryRouter>);
    expect(screen.getByText(/for flight deck admins/i)).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.queryByText("The unindexed tab")).not.toBeInTheDocument();
  });

  it("waits while the access check is on its way, and offers a retry when it fails", async () => {
    const user = userEvent.setup();
    mocks.gate = { ...mocks.gate, isAdmin: false, isResolving: true };
    const first = render(<MemoryRouter><SmartSearchIndexPage /></MemoryRouter>);
    expect(screen.getByLabelText("Checking your access")).toBeInTheDocument();
    first.unmount();
    mocks.gate = { ...mocks.gate, isResolving: false, isError: true };
    render(<MemoryRouter><SmartSearchIndexPage /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.gate.retry).toHaveBeenCalledTimes(1);
  });

  it("says Flight Deck isn't connected when there is no backend", () => {
    mocks.basis = { configured: false };
    render(<MemoryRouter><SmartSearchIndexPage /></MemoryRouter>);
    expect(screen.getByText(/isn't connected yet/i)).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });
});
