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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Preview flags on BEFORE the app code loads, as config.js does in the real app:
// the Switch-app list (PERSPECTIVES) reads them once, when it loads, so Amplify,
// the Swag Store and Legal → NDA exist only if their flags were on at that point.
// appSearch.preview.test.ts covers the flags-off case.
vi.hoisted(() => {
  window.config = {
    ...(window.config ?? {}),
    ONE_WSO2_PREVIEW_FEATURES: { amplify: true, nda: true, swagStore: true, procurement: true, quickquote: true },
  } as Window["config"];
});
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import AskNoveraPalette from "@components/ask-novera/AskNoveraPalette";
import LegacyAskNoveraPalette from "@components/ask-novera/LegacyAskNoveraPalette";
import TopBar from "@components/top-bar/TopBar";
import { __resetForTests, togglePin } from "@features/pinned/pinnedStore";
import type { Capability } from "@constants/appMenu";


const mockNavigate = vi.fn();
vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@config/authConfig", () => ({
  authConfig: { myAccountUrl: "https://myaccount.example.test" },
}));

vi.mock("@config/apiConfig", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@config/apiConfig")>();
  return {
    ...actual,
    csmUrl: "https://csm.example.test",
    isacUrl: "https://isac.example.test",
    isCsmConfigured: () => true,
    isIsacConfigured: () => true,
  };
});

vi.mock("@features/pinned/components/PinThisPageButton", () => ({
  default: () => null,
}));

vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({
    state: { status: "ready", sub: "user-under-test" },
    retry: () => {},
  }),
}));

const mockUserInfo = vi.fn();
vi.mock("@api/useUserInfo", () => ({
  useUserInfo: () => mockUserInfo(),
}));

vi.mock("@components/top-bar/ThemeSelect", () => ({
  default: () => <div data-testid="theme-select" />,
}));

vi.mock("@components/top-bar/UserProfileMenu", () => ({
  default: () => <div data-testid="user-profile-menu" />,
}));

const onClose = vi.fn();
const originalConfig = window.config;

beforeEach(() => {
  localStorage.clear();
  __resetForTests();
  onClose.mockClear();
  mockNavigate.mockClear();
  mockUserInfo.mockReturnValue({
    data: { privileges: [987] },
    isLoading: false,
  });
  window.config = {
    ...(originalConfig ?? {}),
    ONE_WSO2_PREVIEW_FEATURES: {
      amplify: true,
      nda: true,
      swagStore: true,
      procurement: true,
      quickquote: true,
    },
  } as Window["config"];
});

afterEach(() => {
  window.config = originalConfig;
});

/** Renders the palette inside MemoryRouter. */
function renderPalette(initialQuery = "", userCaps?: Set<Capability>) {
  return render(
    <MemoryRouter>
      <AskNoveraPalette
        onClose={onClose}
        initialQuery={initialQuery}
        userCaps={userCaps}
      />
    </MemoryRouter>,
  );
}

/** Renders TopBar inside MemoryRouter. */
function renderTopBar({ strict = false }: { strict?: boolean } = {}) {
  const ui = (
    <MemoryRouter>
      <TopBar
        collapsed={false}
        onToggleSidebar={vi.fn()}
        onToggleWaffle={vi.fn()}
        waffleOpen={false}
      />
    </MemoryRouter>
  );
  // The app runs in StrictMode (main.tsx), which in development mounts every
  // effect twice; focus bugs that only show there need it here too.
  return render(strict ? <StrictMode>{ui}</StrictMode> : ui);
}

/** The Best Match card: the whole card is one button, named "Open <app>". */
const bestMatch = (app: string) => screen.getByRole("button", { name: `Open ${app}` });
/** The titles under "Related results", in order. */
function relatedTitles(): string[] {
  const list = screen.getByRole("list", { name: "Related apps" });
  return within(list)
    .getAllByRole("button")
    .map((b) => b.querySelector("p, span")?.textContent ?? b.textContent ?? "");
}

describe("AskNoveraPalette", () => {
  it("presents as a modal dialog with search input", () => {
    renderPalette();
    const dialog = screen.getByRole("dialog", { name: "Ask Novera app search" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAttribute("aria-labelledby", "ask-novera-palette-title");
    expect(screen.getByPlaceholderText("Search apps by name, description, or keyword...")).toBeInTheDocument();
  });

  it("falls back to a catalog entry that belongs to no app when it matches best (settings)", () => {
    renderPalette("settings");
    expect(screen.getByText("Settings & Preferences")).toBeInTheDocument();
    expect(bestMatch("Settings")).toBeInTheDocument();
  });

  it("lists pinned entries when query is empty", () => {
    togglePin({ kind: "page", id: "/me/my-team", label: "My Team", href: "/me/my-team" });
    renderPalette();
    expect(screen.getByRole("button", { name: "My Team" })).toBeInTheDocument();
  });

  it("closes on Escape key press", async () => {
    renderPalette();
    await userEvent.setup().keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("closes when the back arrow button is clicked", async () => {
    renderPalette();
    const closeBtn = screen.getByRole("button", { name: "Close search" });
    await userEvent.setup().click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the Switch-app app as Best Match, labelled App, with the matching screen first in Related results", () => {
    renderPalette("leave");
    expect(screen.getByText("Best Match")).toBeInTheDocument();
    expect(within(bestMatch("Me")).getByText("App")).toBeInTheDocument();
    expect(screen.getByText("Related results")).toBeInTheDocument();
    expect(relatedTitles()[0]).toBe("Leave");
  });

  it("opens the app from the Best Match card, and a screen from Related results", async () => {
    renderPalette("leave");
    const user = userEvent.setup();
    await user.click(bestMatch("Me"));
    expect(mockNavigate).toHaveBeenCalledWith("/me");
    expect(onClose).toHaveBeenCalled();
    mockNavigate.mockClear();
    await user.click(within(screen.getByRole("list", { name: "Related apps" })).getAllByRole("button")[0]);
    expect(mockNavigate).toHaveBeenCalledWith("/me/leave");
  });

  it.each([
    ["finance", "Finance", "Overview"],
    ["amplify", "Amplify", "Celebrate"],
    ["amplidy", "Amplify", "Celebrate"], // typo tolerance (scoreEntry edit distance)
    ["til", "Knowledge", "Today I Learned"],
    // The matching screen inside the Repo Management group, not the group's first screen.
    ["repository requests", "Digital Operations", "Repo Management › My Requests"],
    ["github settings", "Digital Operations", "GitHub Settings"], // domain-gated: shown to everyone, as upstream
    ["claim approval", "Finance", "Claim Approval"],
    ["ad campaigns", "Marketing Ops", "Ad Campaigns"],
    ["corporate cards", "Finance", "Credit Card Expenses"],
    ["cafeteria", "Me", "Cafeteria"],
    ["promotions", "Me", "Promotion"],
    ["claims", "Me", "Claims"],
    ["swag", "Swag Store", "Shop"],
  ])('"%s" → Best Match %s, related results start with %s', (query, app, firstScreen) => {
    renderPalette(query);
    expect(bestMatch(app)).toBeInTheDocument();
    expect(relatedTitles()[0]).toBe(firstScreen);
  });

  it("finds Legal for nda and legal, with NDA and Due Diligence as related results", () => {
    renderPalette("nda");
    expect(bestMatch("Legal")).toBeInTheDocument();
    expect(relatedTitles()).toEqual(expect.arrayContaining(["NDA", "Due Diligence"]));
  });

  it("finds CSM and opens it in an external tab", async () => {
    const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    renderPalette("csm");
    await userEvent.setup().click(bestMatch("CSM"));
    expect(windowOpenSpy).toHaveBeenCalledWith(expect.stringContaining("csm"), "_blank", "noopener,noreferrer");
    windowOpenSpy.mockRestore();
  });

  it("prioritizes Partner Due Diligence for partner finance (admin)", () => {
    renderPalette("partner finance", new Set<Capability>(["employee", "admin"]));
    expect(bestMatch("Finance")).toBeInTheDocument();
    expect(relatedTitles()[0]).toBe("Due Diligence");
  });

  it("prioritizes Credit Card Expenses for credit card (lead)", () => {
    renderPalette("credit card", new Set<Capability>(["employee", "lead"]));
    expect(bestMatch("Finance")).toBeInTheDocument();
    expect(relatedTitles()[0]).toBe("Credit Card Expenses");
  });

  it("keeps People App admin reports hidden from standard employees", () => {
    renderPalette("resignations");
    expect(screen.queryByText("Resignations")).not.toBeInTheDocument();
    expect(screen.getByText(/No apps found matching/)).toBeInTheDocument();
  });

  it("suppresses admin-only apps for standard users lacking admin capability", () => {
    renderPalette("active employees", new Set<Capability>(["employee"]));
    expect(screen.queryByText("Active Employees")).not.toBeInTheDocument();
  });

  it("displays admin-only screens for users with admin capability", () => {
    renderPalette("active employees", new Set<Capability>(["employee", "admin"]));
    expect(bestMatch("People Ops")).toBeInTheDocument();
    expect(relatedTitles()[0]).toBe("Active Employees");
  });

  it("navigates to banking administration for admins", async () => {
    renderPalette("banking admin", new Set<Capability>(["employee", "admin"]));
    expect(relatedTitles()[0]).toBe("Banking");
    await userEvent.setup().click(within(screen.getByRole("list", { name: "Related apps" })).getAllByRole("button")[0]);
    expect(mockNavigate).toHaveBeenCalledWith("/banking/admin");
  });

  it("shows clean empty state with polite status announcement when query matches no apps", () => {
    renderPalette("nonexistentxyzquery");
    expect(screen.getByText(/No apps found matching/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/No apps found matching/);
  });
});

describe("LegacyAskNoveraPalette", () => {
  it("renders coming soon modal and lists pinned items", () => {
    togglePin({ kind: "page", id: "/me/profile", label: "My Profile", href: "/me/profile" });
    render(
      <MemoryRouter>
        <LegacyAskNoveraPalette onClose={onClose} />
      </MemoryRouter>,
    );
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "My Profile" })).toBeInTheDocument();
  });
});

describe("TopBar Search Integration", () => {
  it("renders centered search bar in TopBar", () => {
    renderTopBar();
    expect(screen.getByPlaceholderText("Search apps")).toBeInTheDocument();
  });

  it("opens the results with the Best Match app as you type in the TopBar search bar", async () => {
    renderTopBar();
    const user = userEvent.setup();
    const input = screen.getByPlaceholderText("Search apps");
    await user.type(input, "l");
    await user.type(screen.getByPlaceholderText(/Search apps by name/), "eave");
    expect(screen.getByRole("dialog", { name: "Ask Novera app search" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open Me" })).toBeInTheDocument();
  });

  it("opens the results as you type, and clearing them returns to the page with an empty search bar", async () => {
    renderTopBar();
    const user = userEvent.setup();
    const input = screen.getByPlaceholderText("Search apps");
    await user.type(input, "l");
    // Results open on the first character; typing carries on in the panel's field.
    const panelInput = screen.getByPlaceholderText(/Search apps by name/);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(panelInput).toHaveValue("l");
    await user.type(panelInput, "egal");
    expect(panelInput).toHaveValue("legal");
    expect(input).toHaveValue("legal");
    // The panel's clear button: the panel closes and the top bar is empty.
    await user.click(screen.getByRole("button", { name: "Clear query" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(input).toHaveValue("");
  });

  it("keeps typing after the first letter opens the results (focus lands in the panel's field)", async () => {
    renderTopBar({ strict: true });
    const user = userEvent.setup();
    await user.click(screen.getByPlaceholderText("Search apps"));
    // One continuous burst of keys, as a person types: none may be lost.
    await user.keyboard("legal");
    const panelInput = screen.getByPlaceholderText(/Search apps by name/);
    expect(panelInput).toHaveFocus();
    expect(panelInput).toHaveValue("legal");
  });

  it('labels an app Best Match as "App"', async () => {
    renderTopBar();
    const user = userEvent.setup();
    await user.click(screen.getByPlaceholderText("Search apps"));
    await user.keyboard("legal");
    const card = screen.getByRole("button", { name: "Open Legal" });
    expect(within(card).getByText("App")).toBeInTheDocument();
  });

  it("clicking the One WSO2 logo after a search empties the search bar", async () => {
    renderTopBar({ strict: true });
    const user = userEvent.setup();
    const input = screen.getByPlaceholderText("Search apps");
    await user.click(input);
    await user.keyboard("legal");
    await user.keyboard("{Escape}");
    expect(input).toHaveValue("legal");
    await user.click(screen.getByRole("link", { name: "One App home" }));
    expect(input).toHaveValue("");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("deleting the text in the panel also returns to the page", async () => {
    renderTopBar();
    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText("Search apps"), "x");
    await user.type(screen.getByPlaceholderText(/Search apps by name/), "{Backspace}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search apps")).toHaveValue("");
  });

  it("clears search input when clear button is clicked", async () => {
    renderTopBar();
    const user = userEvent.setup();
    const input = screen.getByPlaceholderText("Search apps");
    await user.type(input, "e");
    await user.type(screen.getByPlaceholderText(/Search apps by name/), "xpenses");
    // Esc closes the results; the top bar keeps the text, and its own clear button empties it.
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(input).toHaveValue("expenses");
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(input).toHaveValue("");
  });

  it("focuses search input when Cmd+K or Ctrl+K is pressed", async () => {
    renderTopBar();
    const user = userEvent.setup();
    const input = screen.getByPlaceholderText("Search apps");
    expect(input).not.toHaveFocus();

    // Verify Cmd+K modifier (macOS)
    await user.keyboard("{Meta>}k{/Meta}");
    expect(input).toHaveFocus();

    input.blur();
    expect(input).not.toHaveFocus();

    // Verify Ctrl+K modifier (Windows/Linux)
    await user.keyboard("{Control>}k{/Control}");
    expect(input).toHaveFocus();
  });

  it("opens the overlay canvas when Cmd+K is pressed in a narrow (xs) layout", async () => {
    const originalWidth = window.innerWidth;
    window.innerWidth = 500;
    try {
      renderTopBar();
      const user = userEvent.setup();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      await user.keyboard("{Meta>}k{/Meta}");
      expect(screen.getByRole("dialog", { name: "Ask Novera app search" })).toBeInTheDocument();
    } finally {
      window.innerWidth = originalWidth;
    }
  });
});

describe("AskNoveraPalette search: Enter", () => {
  it("opens the Best Match app", async () => {
    renderPalette("leave");
    await userEvent.setup().type(screen.getByPlaceholderText(/Search apps by name/), "{Enter}");
    expect(mockNavigate).toHaveBeenCalledWith("/me");
    expect(onClose).toHaveBeenCalled();
  });

  it("does nothing when nothing matched", async () => {
    renderPalette("quarterly offsite");
    expect(screen.getByText(/No apps found matching/)).toBeInTheDocument();
    await userEvent.setup().type(screen.getByPlaceholderText(/Search apps by name/), "{Enter}");
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("AskNoveraPalette panels: Best Match app, then related results", () => {
  it("panel 1 shows the app, then its screens as related results", () => {
    renderPalette("legal");
    expect(screen.getByText("Best Match")).toBeInTheDocument();
    const related = screen.getByRole("list", { name: "Related apps" });
    expect(screen.getByText("Related results")).toBeInTheDocument();
    const titles = within(related).getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(titles.length).toBeGreaterThan(0);
    // The Best Match app is not repeated in its own sub categories.
    const best = screen.getByRole("button", { name: /^Open / });
    expect(titles.some((t) => best.textContent && t.includes(best.textContent.replace(/^Open /, "")))).toBe(false);
  });

  it("panels come in order: Best Match, then related results", () => {
    renderPalette("legal");
    const order = [screen.getByText("Best Match"), screen.getByText("Related results")];
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});

