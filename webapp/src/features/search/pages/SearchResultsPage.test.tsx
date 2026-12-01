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
import { MemoryRouter, Route, Routes, useLocation } from "react-router";

// Preview flags before the app code loads, as config.js does: the Switch-app
// list reads them once, when it loads.
vi.hoisted(() => {
  window.config = { ...(window.config ?? {}), ONE_WSO2_PREVIEW_FEATURES: { nda: true } } as Window["config"];
});
vi.mock("@api/useUserInfo", () => ({ useUserInfo: () => ({ data: { privileges: [] } }) }));

import SearchResultsPage from "./SearchResultsPage";
import { rankApps } from "@components/ask-novera/appSearch";
import { capabilitiesFromPrivileges } from "@constants/appMenu";

function Where() {
  const location = useLocation();
  return <span data-testid="where">{location.pathname + location.search}</span>;
}

function renderAt(url: string) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/search" element={<><SearchResultsPage /><Where /></>} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const sidebar = () => screen.getByRole("navigation", { name: "Search results" });

describe("SearchResultsPage", () => {
  it("lists Top Results, Apps with its count, then each matching app with its features count", () => {
    renderAt("/search?q=legal");
    expect(within(sidebar()).getByRole("button", { name: "Top Results" })).toHaveAttribute("aria-current", "page");
    expect(within(sidebar()).getByRole("button", { name: /^Apps\s*\d+$/ })).toBeInTheDocument();
    expect(within(sidebar()).getByRole("button", { name: /^Legal\s*\d+$/ })).toBeInTheDocument();
  });

  it("Top Results shows the Apps first, then one Features list whose rows name their app", () => {
    renderAt("/search?q=legal");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Top Results");
    const apps = screen.getByRole("list", { name: "Apps" });
    const features = screen.getByRole("list", { name: "Features" });
    expect(within(apps).getByRole("button", { name: "Open Legal" })).toBeInTheDocument();
    expect(apps.compareDocumentPosition(features) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // No per-app blocks under Top Results: one list, each row tagged with its app.
    expect(screen.queryByRole("list", { name: "Legal features" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2, name: "Legal" })).not.toBeInTheDocument();
    const nda = within(features).getByText("NDA").closest("button") as HTMLElement;
    expect(nda).toHaveTextContent(/NDA.*Legal$/);
    // Due Diligence is in both Legal and Finance: one row for each, each naming its app.
    const dueDiligence = within(features).getAllByText("Due Diligence").map((t) => t.closest("button")?.textContent ?? "");
    expect(dueDiligence.some((row) => row.endsWith("Legal"))).toBe(true);
  });

  it("an app in the Apps section opens the app", async () => {
    renderAt("/search?q=legal");
    await userEvent.setup().click(within(screen.getByRole("list", { name: "Apps" })).getByRole("button", { name: "Open Legal" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/legal");
  });

  it("choosing Apps lists the apps; choosing an app lists all of its features", async () => {
    renderAt("/search?q=nda");
    const user = userEvent.setup();
    await user.click(within(sidebar()).getByRole("button", { name: /^Apps/ }));
    expect(screen.getByTestId("where")).toHaveTextContent("/search?q=nda&view=apps");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Apps");

    await user.click(within(sidebar()).getByRole("button", { name: /^Legal/ }));
    expect(screen.getByTestId("where")).toHaveTextContent("/search?q=nda&view=legal");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Legal");
    expect(within(screen.getByRole("list", { name: "Legal features" })).getByText("Due Diligence")).toBeInTheDocument();
  });

  it("an unknown view falls back to Top Results", () => {
    renderAt("/search?q=legal&view=missing");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Top Results");
    expect(screen.getByRole("list", { name: "Apps" })).toBeInTheDocument();
  });

  it("an app's own view counts all of its features and the matching ones", async () => {
    renderAt("/search?q=nda");
    // The sidebar shows the matches: only NDA.
    expect(within(sidebar()).getByRole("button", { name: /^Legal\s*1$/ })).toBeInTheDocument();
    await userEvent.setup().click(within(sidebar()).getByRole("button", { name: /^Legal/ }));
    const listed = within(screen.getByRole("list", { name: "Legal features" })).getAllByRole("listitem").length;
    expect(listed).toBeGreaterThan(1);
    const legalHeader = screen.getByRole("heading", { level: 2, name: "Legal" }).parentElement as HTMLElement;
    expect(legalHeader).toHaveTextContent(`${listed} features · 1 match`);
  });

  it.each(["/search", "/search?q=%20%20"])("%s with nothing to search for says how to search", (url) => {
    renderAt(url);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Search");
    expect(screen.getByText("Type in the search bar to find apps.")).toBeInTheDocument();
    expect(screen.queryByText(/No results found/)).not.toBeInTheDocument();
  });

  it("a feature opens its screen", async () => {
    renderAt("/search?q=legal");
    await userEvent.setup().click(within(screen.getByRole("list", { name: "Features" })).getByText("NDA"));
    expect(screen.getByTestId("where")).toHaveTextContent("/legal/nda");
  });

  it("Top Results shows five apps and the five best features, with View all and View more for the rest", async () => {
    // "a" matches every app, and many of their features.
    renderAt("/search?q=a");
    const user = userEvent.setup();
    expect(within(screen.getByRole("list", { name: "Apps" })).getAllByRole("listitem")).toHaveLength(5);
    expect(within(screen.getByRole("list", { name: "Features" })).getAllByRole("listitem")).toHaveLength(5);

    await user.click(screen.getByRole("button", { name: "View more" }));
    const all = within(screen.getByRole("list", { name: "Features" })).getAllByRole("listitem").length;
    expect(all).toBeGreaterThan(5);
    const featuresHeader = screen.getByRole("heading", { level: 2, name: "Features" }).parentElement as HTMLElement;
    expect(featuresHeader).toHaveTextContent(`${all} results`);
    await user.click(screen.getByRole("button", { name: "View less" }));
    expect(within(screen.getByRole("list", { name: "Features" })).getAllByRole("listitem")).toHaveLength(5);

    // An app's own view lists all of its features.
    await user.click(within(sidebar()).getByRole("button", { name: /^Security/ }));
    expect(screen.getByTestId("where")).toHaveTextContent("/search?q=a&view=security");
    expect(within(screen.getByRole("list", { name: /^Security.* features$/ })).getAllByRole("listitem").length).toBeGreaterThan(5);

    await user.click(within(sidebar()).getByRole("button", { name: "Top Results" }));
    const appsHeader = screen.getByRole("heading", { level: 2, name: "Apps" }).parentElement as HTMLElement;
    await user.click(within(appsHeader).getByRole("button", { name: "View all" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/search?q=a&view=apps");
    expect(within(screen.getByRole("list", { name: "Apps" })).getAllByRole("listitem").length).toBeGreaterThan(5);
  });

  it("Features are ranked by their own score across apps, not grouped by app", async () => {
    // "zzqx" matches nothing: no Features list at all.
    for (const q of ["a", "pe", "expense", "zzqx"]) {
      // What the page should list: every app's matched features, by score, with
      // the same access the page works out from the (mocked, empty) privileges.
      const expected = rankApps(q, capabilitiesFromPrivileges([]))
        .apps.flatMap((m) => m.matched.map((f) => ({ key: `${f.title}|${m.app.title}`, score: m.scores.get(f.id) ?? 0 })))
        .sort((x, y) => y.score - x.score)
        .map((x) => x.key);
      const { unmount } = render(
        <MemoryRouter initialEntries={[`/search?q=${q}`]}>
          <Routes>
            <Route path="/search" element={<SearchResultsPage />} />
          </Routes>
        </MemoryRouter>,
      );
      if (expected.length === 0) {
        expect(screen.queryByRole("list", { name: "Features" })).not.toBeInTheDocument();
      } else {
        // The list must be there whenever any feature matched.
        const list = screen.getByRole("list", { name: "Features" });
        const more = screen.queryByRole("button", { name: "View more" });
        if (more) await userEvent.setup().click(more);
        const shown = within(list)
          .getAllByRole("button")
          .map((b) => {
            const title = b.querySelector("p")?.textContent ?? "";
            const app = (b.lastElementChild?.textContent ?? "").trim();
            return `${title}|${app}`;
          });
        expect(shown).toEqual(expected);
      }
      unmount();
    }
  });

  it("an app found by its name alone lists all of its features, with no match count", async () => {
    // "people" matches the Me app's name ("People") but none of its screens.
    renderAt("/search?q=people");
    await userEvent.setup().click(within(sidebar()).getByRole("button", { name: /^Me\s*\d+$/ }));
    const me = screen.getByRole("heading", { level: 2, name: "Me" }).parentElement as HTMLElement;
    expect(me).toHaveTextContent(/\d+ features/);
    expect(me).not.toHaveTextContent("match");
    const total = Number(/(\d+) features/.exec(me.textContent ?? "")![1]);
    expect(within(sidebar()).getByRole("button", { name: new RegExp(`^Me\\s*${total}$`) })).toBeInTheDocument();
  });

  it("one matching app reads 1 result", () => {
    renderAt("/search?q=leave");
    const appsHeader = screen.getByRole("heading", { level: 2, name: "Apps" }).parentElement as HTMLElement;
    expect(appsHeader).toHaveTextContent("1 result");
    expect(appsHeader).not.toHaveTextContent("1 results");
  });

  it("entries outside any app are under More results", async () => {
    renderAt("/search?q=preferences");
    const user = userEvent.setup();
    expect(within(sidebar()).queryByRole("button", { name: /^Apps/ })).not.toBeInTheDocument();
    await user.click(within(sidebar()).getByRole("button", { name: /^More results/ }));
    expect(screen.getByTestId("where")).toHaveTextContent("/search?q=preferences&view=other");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("More results");
    await user.click(within(screen.getByRole("list", { name: "More results" })).getByText("Settings & Preferences"));
    expect(screen.getByTestId("where")).not.toHaveTextContent("/search");
  });

  it("More results with nothing outside the apps falls back to Top Results", () => {
    renderAt("/search?q=legal&view=other");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Top Results");
  });

  it("says so when nothing matched", () => {
    renderAt("/search?q=quarterly%20offsite");
    expect(screen.getByText(/No results found for “quarterly offsite”/)).toBeInTheDocument();
  });
});
