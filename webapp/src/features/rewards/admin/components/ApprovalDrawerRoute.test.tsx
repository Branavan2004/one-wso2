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
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Link, MemoryRouter, Outlet, Route, Routes, useLocation, useNavigate, useNavigationType } from "react-router";
import { FROM_LIST_STATE } from "@features/rewards/util/claimView";
import { APPROVALS_TABS, rewardsAdminPaths, type ApprovalsTab } from "../rewardsAdminItems";

const drawers = vi.hoisted(() => ({ mounted: 0 }));

// The drawer has its own test: here it only has to say which claim it was given, and close.
vi.mock("./ApprovalDrawer", () => ({
  default: function ApprovalDrawer({ claimNo, onClose }: { claimNo: string; onClose: () => void }) {
    // The number of drawers started so far, kept for as long as this one lives.
    const [started] = useState(() => (drawers.mounted += 1));
    return (
      <aside aria-label="Approval drawer" data-started={started}>
        <p>Claim {claimNo}</p>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </aside>
    );
  },
}));

import ApprovalDrawerRoute from "./ApprovalDrawerRoute";

const WAITING = rewardsAdminPaths.approvalsTab("waiting");
const LIST_ENTRY = `${WAITING}?category=learning`;

function Where() {
  const { pathname, search } = useLocation();
  return (
    <>
      <div data-testid="where">{`${pathname}${search}`}</div>
      <div data-testid="how">{useNavigationType()}</div>
    </>
  );
}
const where = (): string => screen.getByTestId("where").textContent ?? "";

/** The browser's Back button. */
function BackButton() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate(-1)}>
      Browser back
    </button>
  );
}

/** A tab's list: a link to each claim it holds, as the table's, and the outlet the drawer opens in. */
function ListPage({ tab }: { tab: ApprovalsTab }) {
  const { search } = useLocation();
  return (
    <section aria-label="List page">
      <Link to={`${rewardsAdminPaths.approval("RW-0012", tab)}${search}`} state={FROM_LIST_STATE}>
        RW-0012
      </Link>
      <Link to={`${rewardsAdminPaths.approval("RW-0013", tab)}${search}`} state={FROM_LIST_STATE}>
        RW-0013
      </Link>
      <Outlet />
    </section>
  );
}

/** `path` is where the person is; `before` are the addresses they came from, so Back has somewhere to go. */
function renderAt(path: string, before: string[] = []) {
  render(
    <MemoryRouter initialEntries={[...before, path]} initialIndex={before.length}>
      <Where />
      <BackButton />
      <Routes>
        <Route path="/start" element={<h1>Where they came from</h1>} />
        {APPROVALS_TABS.map(({ tab }) => (
          <Route key={tab} path={rewardsAdminPaths.approvalsTab(tab)} element={<ListPage tab={tab} />}>
            <Route path=":claimNo" element={<ApprovalDrawerRoute tab={tab} />} />
          </Route>
        ))}
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

const drawer = () => screen.findByLabelText("Approval drawer");
const noDrawer = () => expect(screen.queryByLabelText("Approval drawer")).not.toBeInTheDocument();
const how = () => screen.getByTestId("how");
const close = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Close" }));
const back = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Browser back" }));

beforeEach(() => {
  drawers.mounted = 0;
});

describe("ApprovalDrawerRoute", () => {
  it("opens the claim the address names, over the list", async () => {
    renderAt(`${WAITING}/RW-0012?category=learning`);
    const open = await drawer();
    expect(open).toHaveTextContent("Claim RW-0012");
    expect(screen.getByRole("region", { name: "List page" })).toContainElement(open);
  });

  it("closes a claim opened from the list by stepping back, with the filter kept and no entry left over", async () => {
    const user = renderAt(LIST_ENTRY, ["/start"]);
    await user.click(screen.getByRole("link", { name: "RW-0012" }));
    await drawer();
    expect(where()).toBe(`${WAITING}/RW-0012?category=learning`);
    expect(how()).toHaveTextContent("PUSH");

    await close(user);
    expect(where()).toBe(LIST_ENTRY);
    expect(how()).toHaveTextContent("POP");
    noDrawer();

    // History is [start, list]: one Back from here leaves the approvals, rather than landing on the list again.
    await back(user);
    expect(where()).toBe("/start");
  });

  it("closes a claim opened by its address by replacing the entry, so Back leaves the approvals", async () => {
    const user = renderAt(`${WAITING}/RW-0012?category=learning`, ["/start"]);
    await drawer();
    await close(user);
    expect(where()).toBe(LIST_ENTRY);
    expect(how()).toHaveTextContent("REPLACE");
    noDrawer();

    await back(user);
    expect(where()).toBe("/start");
  });

  it("keeps both of the list's filters when it closes", async () => {
    const user = renderAt(`${WAITING}/RW-0012?category=learning&activity=external-certification`, ["/start"]);
    await drawer();
    await close(user);
    expect(where()).toBe(`${LIST_ENTRY}&activity=external-certification`);
    expect(how()).toHaveTextContent("REPLACE");
  });

  it("closes back to a bare list when there is no filter", async () => {
    const user = renderAt(`${WAITING}/RW-0012`);
    await drawer();
    await close(user);
    expect(where()).toBe(WAITING);
  });

  it("drops a filter that is not a slug when it closes", async () => {
    const user = renderAt(`${WAITING}/RW-0012?category=Bad_Slug`);
    await drawer();
    await close(user);
    expect(where()).toBe(WAITING);
  });

  it("keeps the good filter and drops the bad one, and whatever else the address held", async () => {
    const user = renderAt(`${WAITING}/RW-0012?category=learning&activity=Bad_Slug&utm=email`);
    await drawer();
    await close(user);
    expect(where()).toBe(LIST_ENTRY);
  });

  it("closes the email link's claim to My Approvals, which is the Approvals address itself", async () => {
    const user = renderAt(`${rewardsAdminPaths.approvals}/RW-0012`);
    await drawer();
    await close(user);
    expect(where()).toBe(rewardsAdminPaths.approvals);
    expect(how()).toHaveTextContent("REPLACE");
  });

  it("closes to Decided by Me, which has no filters to keep", async () => {
    const decided = rewardsAdminPaths.approvalsTab("decided");
    const user = renderAt(`${decided}/RW-0007?category=learning`);
    await drawer();
    await close(user);
    expect(where()).toBe(decided);
  });

  it("starts a drawer afresh when the address moves to another claim", async () => {
    const user = renderAt(LIST_ENTRY);
    await user.click(screen.getByRole("link", { name: "RW-0012" }));
    expect((await drawer()).getAttribute("data-started")).toBe("1");

    await user.click(screen.getByRole("link", { name: "RW-0013" }));
    expect(await screen.findByText("Claim RW-0013")).toBeInTheDocument();
    expect((await drawer()).getAttribute("data-started")).toBe("2");
  });

  it("opens nothing at the list's own address", () => {
    renderAt(LIST_ENTRY);
    noDrawer();
  });
});
