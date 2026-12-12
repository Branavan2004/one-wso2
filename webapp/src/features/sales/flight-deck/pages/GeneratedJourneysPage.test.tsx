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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";

vi.setConfig({ testTimeout: 30_000 });

const mocks = vi.hoisted(() => ({
  gate: { isAdmin: false, isResolving: false } as { isAdmin: boolean; isResolving: boolean; isError?: boolean; retry?: () => void },
  basis: { configured: true, subState: { status: "ready" } as { status: string } },
  retryIdentity: vi.fn(),
  products: {} as Record<string, unknown>,
  tracked: [] as unknown[],
}));
vi.mock("../api/usePageTimeTracker", () => ({ usePageTimeTracker: (route: unknown) => mocks.tracked.push(route) }));
vi.mock("../admin/useFlightDeckAdminGate", () => ({ useFlightDeckAdminGate: () => mocks.gate }));
vi.mock("../api/useFlightDeckHome", () => ({ useFlightDeckBasis: () => ({ ...mocks.basis, retryIdentity: mocks.retryIdentity }) }));
vi.mock("../journeyGen/useJourney", () => ({ useJourneyProducts: () => mocks.products }));

import GeneratedJourneysPage from "./GeneratedJourneysPage";

const product = (routeId: number, name: string, publishedSections: number) => ({ routeId, name, path: `/products/${name.toLowerCase()}`, publishedSections });
const ok = (data: unknown) => ({ data, isPending: false, isError: false, refetch: vi.fn() });
const open = () => render(<MemoryRouter><GeneratedJourneysPage /></MemoryRouter>);

beforeEach(() => {
  mocks.gate = { isAdmin: false, isResolving: false };
  mocks.basis = { configured: true, subState: { status: "ready" } };
  mocks.retryIdentity.mockReset();
  mocks.tracked = [];
  mocks.products = ok([product(1, "Choreo", 5), product(2, "Asgardeo", 1), product(3, "Ballerina", 0)]);
});

describe("the list of products with a journey", () => {
  it("shows each product that has something published, with how many sections, and a link to its journey", () => {
    open();
    const items = within(screen.getByRole("list", { name: "Products" })).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Choreo" })).toHaveAttribute("href", "/sales/flight-deck/journeys/choreo");
    expect(screen.getByText("5 sections published")).toBeInTheDocument();
    expect(screen.getByText("1 section published")).toBeInTheDocument();
  });

  it("leaves out a product with nothing published, for everyone but an admin", () => {
    open();
    expect(screen.queryByText("Ballerina")).not.toBeInTheDocument();
  });

  it("shows an admin every product, so a journey can be started", () => {
    mocks.gate = { isAdmin: true, isResolving: false };
    open();
    expect(screen.getByRole("link", { name: "Ballerina" })).toHaveAttribute("href", "/sales/flight-deck/journeys/ballerina");
    expect(screen.getByText("Nothing published yet")).toBeInTheDocument();
  });

  it("says no journeys are published when none is, in words for a seller", () => {
    mocks.products = ok([product(3, "Ballerina", 0)]);
    open();
    expect(screen.getByText("No journeys yet")).toBeInTheDocument();
    expect(screen.getByText(/once an admin publishes one for a product/)).toBeInTheDocument();
  });

  it("says there are no product pages, in words for an admin", () => {
    mocks.gate = { isAdmin: true, isResolving: false };
    mocks.products = ok([]);
    open();
    expect(screen.getByText("There are no product pages to start a journey on.")).toBeInTheDocument();
  });

  it("has a way back to Home and counts time on the list", () => {
    open();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/sales/flight-deck");
    expect(mocks.tracked.at(-1)).toBe("/sales/flight-deck/journeys");
  });

  it("waits for the answer, and for knowing whether the person is an admin", () => {
    mocks.products = { data: undefined, isPending: true, isError: false, refetch: vi.fn() };
    const { unmount } = open();
    expect(screen.getByLabelText("Loading the journeys")).toBeInTheDocument();
    unmount();
    mocks.products = ok([product(1, "Choreo", 2)]);
    mocks.gate = { isAdmin: false, isResolving: true };
    open();
    expect(screen.getByLabelText("Loading the journeys")).toBeInTheDocument();
  });

  it("says so, with a retry, when the access check fails, instead of showing a list for a seller", async () => {
    const retry = vi.fn();
    mocks.products = ok([product(1, "Choreo", 2), product(2, "Ballerina", 0)]);
    mocks.gate = { isAdmin: false, isResolving: false, isError: true, retry };
    open();
    expect(screen.getByText("Couldn't check your access, so the journeys can't load yet.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Choreo" })).not.toBeInTheDocument();
    await userEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalled();
  });

  it("offers a retry when it can't load", async () => {
    const refetch = vi.fn();
    mocks.products = { data: undefined, isPending: false, isError: true, refetch };
    open();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalled();
    expect(screen.getByText("Couldn't load the journeys.")).toBeInTheDocument();
  });

  it("keeps showing the list it has when a refresh fails", () => {
    mocks.products = { data: [product(1, "Choreo", 2)], isPending: false, isError: true, refetch: vi.fn() };
    open();
    expect(screen.getByRole("link", { name: "Choreo" })).toBeInTheDocument();
  });

  it("says Flight Deck is not connected, and offers a retry when who the person is can't be worked out", async () => {
    mocks.basis = { configured: false, subState: { status: "ready" } };
    const { unmount } = open();
    expect(screen.getByText(/Flight Deck isn't connected yet/)).toBeInTheDocument();
    unmount();
    mocks.basis = { configured: true, subState: { status: "error" } };
    open();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.retryIdentity).toHaveBeenCalled();
  });
});
