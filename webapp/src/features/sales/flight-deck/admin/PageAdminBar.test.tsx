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
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";

vi.setConfig({ testTimeout: 20_000 });

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), update: vi.fn(), remove: vi.fn(), routes: {} as Record<string, unknown>, onNotice: vi.fn() }));
vi.mock("react-router", async (orig) => ({ ...(await orig<typeof import("react-router")>()), useNavigate: () => mocks.navigate }));
vi.mock("../api/useFlightDeckPages", () => ({ useRoutes: () => mocks.routes }));
vi.mock("./useStructureAdmin", () => ({
  useUpdatePage: () => ({ mutateAsync: mocks.update, isPending: false }),
  useDeletePage: () => ({ mutateAsync: mocks.remove, isPending: false }),
}));
vi.mock("./useHomeUsage", () => ({ useHomeUsage: () => ({ isPending: false, isError: false, data: [] }) }));
vi.mock("./PageDialog", () => ({
  default: (p: { mode: string; parentId?: number; row?: { route: { menuItem: string } }; onDone: (m: string) => void }) => (
    <div>{p.mode === "add" ? `Add page dialog under ${p.parentId}` : `Edit page dialog for ${p.row?.route.menuItem}`}<button type="button" onClick={() => p.onDone("Page saved.")}>finish page dialog</button></div>
  ),
}));
vi.mock("./SectionDialog", () => ({ default: (p: { routeId: number; pageName: string }) => <div>{`Add section dialog for ${p.pageName} (${p.routeId})`}</div> }));
vi.mock("./ContentEditorDialog", () => ({ default: (p: { fixedPage?: { path: string; label: string } }) => <div>{`Add tile dialog for ${p.fixedPage?.label} at ${p.fixedPage?.path}`}</div> }));
vi.mock("./MovePagesDialog", () => ({ default: (p: { onDone: (m: string) => void }) => <div>Move dialog<button type="button" onClick={() => p.onDone("Page moved.")}>finish move</button></div> }));

import PageAdminBar from "./PageAdminBar";
import type { FlightDeckRoute } from "../api/flightDeckTypes";

const route = (over: Partial<FlightDeckRoute> = {}): FlightDeckRoute => ({ routeId: 3, path: "/products", menuItem: "Products", routeOrder: 1, children: [], isRouteVisible: true, ...over });
const tree = (r: FlightDeckRoute) => ({ data: [r], isPending: false, isError: false });
const renderBar = (r = route()) => render(<MemoryRouter><PageAdminBar route={r} onNotice={mocks.onNotice} /></MemoryRouter>);

beforeEach(() => {
  [mocks.navigate, mocks.update, mocks.remove, mocks.onNotice].forEach((m) => m.mockReset());
  mocks.update.mockResolvedValue(undefined);
  mocks.remove.mockResolvedValue(undefined);
  mocks.routes = tree(route());
});

describe("the admin bar of a page", () => {
  it("offers to add a page, a section and a tile, to edit, hide, move and delete the page", () => {
    renderBar();
    for (const name of ["Add page", "Add section", "Add link", "Edit page", "Hide page", "Move page", "Delete page"]) expect(screen.getByRole("button", { name })).toBeInTheDocument();
  });

  it("adds a page under this page", async () => {
    renderBar();
    await userEvent.click(screen.getByRole("button", { name: "Add page" }));
    expect(screen.getByText("Add page dialog under 3")).toBeInTheDocument();
  });

  it("adds a section to this page", async () => {
    renderBar();
    await userEvent.click(screen.getByRole("button", { name: "Add section" }));
    expect(screen.getByText("Add section dialog for Products (3)")).toBeInTheDocument();
  });

  it("adds a link tile to this page, with the page already chosen", async () => {
    renderBar();
    await userEvent.click(screen.getByRole("button", { name: "Add link" }));
    expect(screen.getByText("Add tile dialog for Products at /products")).toBeInTheDocument();
  });

  it("hides a shown page and says so", async () => {
    renderBar();
    await userEvent.click(screen.getByRole("button", { name: "Hide page" }));
    expect(mocks.update).toHaveBeenCalledWith({ routeId: 3, payload: { isRouteVisible: false } });
    await waitFor(() => expect(mocks.onNotice).toHaveBeenCalledWith(expect.stringContaining("Page hidden"), "success"));
  });

  it("shows a hidden page again", async () => {
    renderBar(route({ isRouteVisible: false }));
    await userEvent.click(screen.getByRole("button", { name: "Show page" }));
    expect(mocks.update).toHaveBeenCalledWith({ routeId: 3, payload: { isRouteVisible: true } });
  });

  it("says why when it can't be hidden", async () => {
    mocks.update.mockRejectedValueOnce(new Error("nope"));
    renderBar();
    await userEvent.click(screen.getByRole("button", { name: "Hide page" }));
    await waitFor(() => expect(mocks.onNotice).toHaveBeenCalledWith("Couldn't change it. Try again.", "error"));
  });

  it("asks before deleting, counting the pages under it, then deletes and goes back to the Library", async () => {
    mocks.routes = tree(route({ children: [route({ routeId: 31, path: "/products/api", menuItem: "API" })] }));
    renderBar(route({ children: [route({ routeId: 31, path: "/products/api", menuItem: "API" })] }));
    await userEvent.click(screen.getByRole("button", { name: "Delete page" }));
    expect(screen.getByText(/“Products” will be deleted, with the 1 page under it, and every section and content on them\./)).toBeInTheDocument();
    expect(mocks.remove).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(mocks.remove).toHaveBeenCalledWith({ routeId: 3 });
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith("/sales/flight-deck/library", { replace: true }));
  });

  it("backs out of deleting without deleting", async () => {
    renderBar();
    await userEvent.click(screen.getByRole("button", { name: "Delete page" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(screen.queryByText("Delete this page?")).not.toBeInTheDocument();
  });

  it("stays and says why when the delete is refused", async () => {
    mocks.remove.mockRejectedValueOnce(new Error("nope"));
    renderBar();
    await userEvent.click(screen.getByRole("button", { name: "Delete page" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Couldn't delete it. Try again.")).toBeInTheDocument();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("stays where it is when an edit leaves the address as it was", async () => {
    renderBar();
    await userEvent.click(screen.getByRole("button", { name: "Edit page" }));
    await userEvent.click(screen.getByRole("button", { name: "finish page dialog" }));
    expect(mocks.onNotice).toHaveBeenCalledWith("Page saved.", "success");
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});
