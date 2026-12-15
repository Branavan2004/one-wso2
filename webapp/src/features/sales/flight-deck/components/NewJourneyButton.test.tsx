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

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Stand-ins for the admin check and the create call: they pull Asgardeo in, which does not resolve under vitest's ESM loader.
const mocks = vi.hoisted(() => ({ gate: { isAdmin: false, isError: false, retry: vi.fn() } }));
vi.mock("../admin/useFlightDeckAdminGate", () => ({ useFlightDeckAdminGate: () => mocks.gate }));
vi.mock("../api/useJourney", () => ({ useCreateJourney: () => ({ mutate: vi.fn(), isPending: false, error: null }) }));

import NewJourneyButton from "./NewJourneyButton";

beforeEach(() => { mocks.gate.isAdmin = false; mocks.gate.isError = false; mocks.gate.retry.mockReset(); });

describe("the New journey button", () => {
  it("is not shown to people who are not Sales Admins", () => {
    render(<NewJourneyButton taken={[]} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("is shown to a Sales Admin", () => {
    mocks.gate.isAdmin = true;
    render(<NewJourneyButton taken={[]} />);
    expect(screen.getByRole("button", { name: "New journey" })).toBeInTheDocument();
  });
  it("says so and offers a retry when the access check failed, instead of hiding the action", async () => {
    mocks.gate.isError = true;
    render(<NewJourneyButton taken={[]} />);
    await userEvent.click(screen.getByRole("button", { name: /Couldn't check your access/ }));
    expect(mocks.gate.retry).toHaveBeenCalledTimes(1);
  });
  it("shows the permanent address, and offers no Create for a name that can't make one", async () => {
    mocks.gate.isAdmin = true;
    render(<NewJourneyButton taken={[]} />);
    await userEvent.click(screen.getByRole("button", { name: "New journey" }));
    await userEvent.type(screen.getByLabelText("Product name"), "Atlas Platform");
    expect(screen.getByText("atlas-platform")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create journey" })).toBeEnabled();
    await userEvent.clear(screen.getByLabelText("Product name"));
    await userEvent.type(screen.getByLabelText("Product name"), "365 Suite");
    expect(screen.getByText(/has to give an address that starts with a letter/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create journey" })).toBeDisabled();
  });
});
