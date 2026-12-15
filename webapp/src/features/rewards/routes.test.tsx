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
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { Link, MemoryRouter, Outlet, Routes, useLocation, useOutlet } from "react-router";

const mounts = vi.hoisted(() => ({ claims: 0, approvals: 0 }));

// The shell resolves access with the backend; here it only has to hand over to the page.
vi.mock("./components/RewardsShell", () => ({ default: () => <Outlet /> }));
// The admin shell, landing and guard pull the rail into the graph; the admin routes have their own test.
vi.mock("./admin/components/RewardsAdminShell", () => ({ default: () => <Outlet /> }));
vi.mock("./admin/components/RewardsAdminLanding", () => ({ default: () => null }));
vi.mock("./admin/components/RewardsAdminRequires", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("./pages/ActivitiesPage", () => ({ default: () => <h1>Activities page</h1> }));
vi.mock("./pages/NewClaimPage", () => ({ default: () => <h1>New Claim page</h1> }));
vi.mock("./components/ClaimDrawerRoute", () => ({ default: () => <aside aria-label="Claim drawer" /> }));
// The approval drawer is not a page either; it says which tab's route opened it.
vi.mock("./admin/components/ApprovalDrawerRoute", () => ({
  default: ({ tab }: { tab: string }) => <aside aria-label="Approval drawer" data-tab={tab} />,
}));
vi.mock("./admin/pages/ApprovalsPage", async () => {
  const { useEffect } = await import("react");
  return {
    default: function ApprovalsPage({ tab }: { tab: string }) {
      const child = useOutlet();
      useEffect(() => {
        mounts.approvals += 1;
      }, []);
      return (
        <section aria-label="Approvals page" data-tab={tab} data-child-route={child === null ? "none" : "open"}>
          <h1>Approvals page: {tab}</h1>
          <Link to="/people-ops/rewards/approvals/RW-0012">Open RW-0012</Link>
          <Link to="/people-ops/rewards/approvals">Close</Link>
          <Outlet />
        </section>
      );
    },
  };
});
vi.mock("./admin/pages/CatalogPage", () => ({ default: () => <h1>Catalog page</h1> }));
vi.mock("./admin/pages/CatalogHistoryPage", () => ({ default: () => <h1>Catalog history page</h1> }));
vi.mock("./pages/MyClaimsPage", async () => {
  const { useEffect } = await import("react");
  return {
    default: function MyClaimsPage() {
      const child = useOutlet();
      useEffect(() => {
        mounts.claims += 1;
      }, []);
      return (
        <section aria-label="My Claims page" data-child-route={child === null ? "none" : "open"}>
          <h1>My Claims page</h1>
          <Link to="/rewards/claims/RW-0012">Open RW-0012</Link>
          <Link to="/rewards/claims/RW-0010?status=waiting">Open RW-0010</Link>
          <Link to="/rewards/claims">Close</Link>
          <Outlet />
        </section>
      );
    },
  };
});

import { rewardsAdminRoutes, rewardsRoutes } from "./routes";

/** The address the router is at, and the claim number the open child route reads from it. */
function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
}

function renderAt(path: string, routes = rewardsRoutes) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>{routes}</Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  mounts.claims = 0;
  mounts.approvals = 0;
});

describe("rewardsRoutes", () => {
  it("sends /rewards to Activities", async () => {
    renderAt("/rewards");
    expect(await screen.findByRole("heading", { level: 1, name: "Activities page" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/rewards/activities");
  });

  it("renders Activities at /rewards/activities", async () => {
    renderAt("/rewards/activities");
    expect(await screen.findByRole("heading", { name: "Activities page" })).toBeInTheDocument();
  });

  it("renders My Claims at /rewards/claims", async () => {
    renderAt("/rewards/claims");
    expect(await screen.findByRole("heading", { name: "My Claims page" })).toBeInTheDocument();
  });

  it("renders My Claims at /rewards/claims/:claimNo, as the same page", async () => {
    renderAt("/rewards/claims/RW-0012");
    expect(await screen.findByRole("heading", { name: "My Claims page" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "New Claim page" })).not.toBeInTheDocument();
  });

  it("matches /rewards/claims/new before :claimNo, so New Claim is its own page", async () => {
    renderAt("/rewards/claims/new");
    expect(await screen.findByRole("heading", { name: "New Claim page" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "My Claims page" })).not.toBeInTheDocument();
  });

  it("matches /rewards/claims/new?activity=… the same way", async () => {
    renderAt("/rewards/claims/new?activity=hackathon-win");
    expect(await screen.findByRole("heading", { name: "New Claim page" })).toBeInTheDocument();
  });

  it("does not remount the list when a claim opens or closes", async () => {
    const user = renderAt("/rewards/claims");
    await screen.findByRole("heading", { name: "My Claims page" });
    expect(mounts.claims).toBe(1);

    await user.click(screen.getByRole("link", { name: "Open RW-0012" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/rewards/claims/RW-0012");
    await user.click(screen.getByRole("link", { name: "Open RW-0010" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/rewards/claims/RW-0010?status=waiting");
    await user.click(screen.getByRole("link", { name: "Close" }));
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/rewards\/claims$/);

    expect(mounts.claims).toBe(1);
  });

  it("gives the page a child route for the open claim, where the drawer plugs in, and none for the list", async () => {
    const user = renderAt("/rewards/claims");
    const page = await screen.findByRole("region", { name: "My Claims page" });
    expect(page).toHaveAttribute("data-child-route", "none");

    await user.click(screen.getByRole("link", { name: "Open RW-0012" }));
    expect(page).toHaveAttribute("data-child-route", "open");

    await user.click(screen.getByRole("link", { name: "Close" }));
    expect(page).toHaveAttribute("data-child-route", "none");
  });

  it("opens the claim drawer in the page's outlet at /rewards/claims/:claimNo, and only there", async () => {
    renderAt("/rewards/claims/RW-0012");
    const page = await screen.findByRole("region", { name: "My Claims page" });
    expect(await within(page).findByLabelText("Claim drawer")).toBeInTheDocument();

    cleanup();
    renderAt("/rewards/claims");
    const list = await screen.findByRole("region", { name: "My Claims page" });
    expect(within(list).queryByLabelText("Claim drawer")).not.toBeInTheDocument();
  });

  it("gives /rewards/claims/new no child route, because it is not a claim", async () => {
    renderAt("/rewards/claims/new");
    await screen.findByRole("heading", { name: "New Claim page" });
    expect(screen.queryByRole("region", { name: "My Claims page" })).not.toBeInTheDocument();
  });
});

describe("rewardsAdminRoutes", () => {
  const renderAdmin = (path: string) => renderAt(path, rewardsAdminRoutes);

  it("renders My Approvals at the Approvals address, with no drawer", async () => {
    renderAdmin("/people-ops/rewards/approvals");
    const page = await screen.findByRole("region", { name: "Approvals page" });
    expect(page).toHaveAttribute("data-tab", "mine");
    expect(within(page).queryByLabelText("Approval drawer")).not.toBeInTheDocument();
  });

  it("opens a claim over My Approvals from the address the email link carries", async () => {
    renderAdmin("/people-ops/rewards/approvals/RW-0012");
    const page = await screen.findByRole("region", { name: "Approvals page" });
    expect(page).toHaveAttribute("data-tab", "mine");
    expect(await within(page).findByLabelText("Approval drawer")).toHaveAttribute("data-tab", "mine");
  });

  it("renders All Waiting with the drawer at a claim under it", async () => {
    renderAdmin("/people-ops/rewards/approvals/waiting/RW-0012");
    const page = await screen.findByRole("region", { name: "Approvals page" });
    expect(page).toHaveAttribute("data-tab", "waiting");
    expect(await within(page).findByLabelText("Approval drawer")).toHaveAttribute("data-tab", "waiting");
  });

  it("renders All Waiting without a drawer, not 'waiting' as a claim number under My Approvals", async () => {
    renderAdmin("/people-ops/rewards/approvals/waiting");
    const page = await screen.findByRole("region", { name: "Approvals page" });
    expect(page).toHaveAttribute("data-tab", "waiting");
    expect(within(page).queryByLabelText("Approval drawer")).not.toBeInTheDocument();
  });

  it("renders Decided by Me without a drawer, and with one at a claim under it", async () => {
    renderAdmin("/people-ops/rewards/approvals/decided");
    const list = await screen.findByRole("region", { name: "Approvals page" });
    expect(list).toHaveAttribute("data-tab", "decided");
    expect(within(list).queryByLabelText("Approval drawer")).not.toBeInTheDocument();

    cleanup();
    renderAdmin("/people-ops/rewards/approvals/decided/RW-0007");
    const open = await screen.findByRole("region", { name: "Approvals page" });
    expect(open).toHaveAttribute("data-tab", "decided");
    expect(await within(open).findByLabelText("Approval drawer")).toHaveAttribute("data-tab", "decided");
  });

  it("renders the catalog at its address, and its History beneath it", async () => {
    renderAdmin("/people-ops/rewards/catalog");
    expect(await screen.findByRole("heading", { name: "Catalog page" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Catalog history page" })).not.toBeInTheDocument();

    cleanup();
    renderAdmin("/people-ops/rewards/catalog/history");
    expect(await screen.findByRole("heading", { name: "Catalog history page" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Catalog page" })).not.toBeInTheDocument();
  });

  it("renders the History of one item, which the address names", async () => {
    renderAdmin("/people-ops/rewards/catalog/history?entityType=ACTIVITY&entityId=fire-marshal");
    expect(await screen.findByRole("heading", { name: "Catalog history page" })).toBeInTheDocument();
  });

  it("does not remount the page when a claim opens or closes", async () => {
    const user = renderAdmin("/people-ops/rewards/approvals");
    const page = await screen.findByRole("region", { name: "Approvals page" });
    expect(mounts.approvals).toBe(1);
    expect(page).toHaveAttribute("data-child-route", "none");

    await user.click(screen.getByRole("link", { name: "Open RW-0012" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/people-ops/rewards/approvals/RW-0012");
    expect(page).toHaveAttribute("data-child-route", "open");
    expect(await within(page).findByLabelText("Approval drawer")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Close" }));
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/approvals$/);
    expect(page).toHaveAttribute("data-child-route", "none");
    expect(within(page).queryByLabelText("Approval drawer")).not.toBeInTheDocument();

    expect(mounts.approvals).toBe(1);
  });
});
