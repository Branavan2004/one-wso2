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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import type { FlightDeckContent, FlightDeckRoute, FlightDeckTestimonial } from "../api/flightDeckTypes";
import { type HomeLayout } from "../layout/homeLayout";
import { SIX_CARD_LAYOUT } from "../layout/testLayouts";

// The first render of a page loads its fonts and photos, which is slow while other test files run alongside.
vi.setConfig({ testTimeout: 20_000 });

// Stand-ins for the data hooks: they pull Asgardeo in, which does not resolve under vitest's ESM loader.
const mocks = vi.hoisted(() => {
  const feedRefetch = vi.fn();
  return {
    feedRefetch,
    trackView: vi.fn(),
    pinMutate: vi.fn(),
    likeMutate: vi.fn(),
    retryIdentity: vi.fn(),
    basis: { userSub: "u1" as string | undefined, configured: true, subState: { status: "ready" } as { status: string } },
    feeds: {} as Record<string, unknown>,
    testimonials: {} as Record<string, unknown>,
    pinned: [] as number[],
    recent: {} as Record<string, unknown>,
    must: {} as Record<string, unknown>,
    related: {} as Record<string, unknown>,
    layout: {} as Record<string, unknown>,
    routes: {} as Record<string, unknown>,
  };
});

vi.mock("../api/usePageTimeTracker", () => ({ usePageTimeTracker: vi.fn() }));
vi.mock("../admin/useFlightDeckAdminGate", () => ({ useFlightDeckAdminGate: () => ({ isAdmin: false }) }));
vi.mock("../api/useContentButtons", () => ({ useContentButtons: () => ({ data: [] }) }));
vi.mock("../api/useLinkCheck", () => ({ useBlockedFrames: () => ({ data: [] }), useLinkCheck: () => ({ isPending: false, data: undefined }) }));
const viewer = vi.hoisted(() => ({ report: vi.fn() }));
vi.mock("../api/useViewEvents", () => ({ useReportView: () => viewer.report, useReportEngagement: () => vi.fn() }));

vi.mock("../api/useHomeLayout", () => ({ useHomeLayout: () => mocks.layout }));
vi.mock("../api/useFlightDeckPages", () => ({ useRoutes: () => mocks.routes }));
vi.mock("../api/useFlightDeckHome", () => ({
  useFlightDeckBasis: () => ({ ...mocks.basis, retryIdentity: mocks.retryIdentity }),
  useTrackView: () => mocks.trackView,
  useFeed: (tab: string) => mocks.feeds[tab],
  useTestimonials: () => mocks.testimonials,
  useRecentlyViewed: () => mocks.recent,
  useMustReadsCard: () => mocks.must,
  RELATED_LIMIT: 3,
  useRelatedContents: () => mocks.related,
  usePinnedIds: () => ({ data: mocks.pinned }),
  usePinToggle: () => ({ mutateAsync: mocks.pinMutate }),
  useLikeToggle: () => ({ mutateAsync: mocks.likeMutate }),
}));

import FlightDeckHomePage from "./FlightDeckHomePage";
import { aiJourneyOn, restoreFlags, setAiJourney } from "../testFlags";

beforeEach(aiJourneyOn);
afterEach(restoreFlags);

const content = (id: number, over: Partial<FlightDeckContent> = {}): FlightDeckContent => ({
  contentId: id,
  contentLink: `https://example.com/${id}`,
  contentType: "slides",
  contentSubtype: null,
  description: `Item ${id}`,
  likesCount: 4,
  commentCount: 2,
  createdOn: "2026-11-01 10:00:00.000000",
  ...over,
});
const testimonial = (id: number, over: Partial<FlightDeckTestimonial> = {}): FlightDeckTestimonial => ({
  id,
  logoUrl: `https://cdn.example.com/${id}.png`,
  name: `Customer ${id}`,
  subTitle: "Banking · APAC",
  websiteUrl: `https://customer${id}.example.com`,
  linkLabel: "Read the story",
  ...over,
});
const route = (routeId: number, path: string, menuItem: string, over: Partial<FlightDeckRoute> = {}): FlightDeckRoute => ({ routeId, path, menuItem, routeOrder: routeId, children: [], isRouteVisible: true, ...over });
const publishedLayout = (layout: HomeLayout) => ({ data: { layout, publishedBy: null, publishedAt: null }, isPending: false, isError: false });
const q = (over: Record<string, unknown>) => ({ data: undefined, isPending: false, isError: false, refetch: mocks.feedRefetch, ...over });
const ready = (data: unknown) => q({ data });

function Where() {
  const location = useLocation();
  return <div data-testid="where">{location.pathname + location.search}</div>;
}
const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/sales/flight-deck"]}>
      <FlightDeckHomePage />
      <Where />
    </MemoryRouter>,
  );

let openSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  // Reduced motion, so the Ask bar goes straight on rather than after its jet streaks across.
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
  openSpy = vi.spyOn(window, "open").mockReturnValue(null);
  mocks.basis = { userSub: "u1", configured: true, subState: { status: "ready" } };
  mocks.layout = publishedLayout(SIX_CARD_LAYOUT);
  mocks.routes = ready([route(3, "/products", "Products"), route(2, "/essential", "Essential")]);
  mocks.feeds = { new: ready([content(1), content(2)]), trending: ready([content(3)]), you: ready([]) };
  mocks.testimonials = ready([testimonial(1), testimonial(2)]);
  mocks.pinned = [];
  mocks.recent = ready([]);
  mocks.must = ready([]);
  mocks.related = q({ data: undefined });
  Object.values({ a: mocks.feedRefetch, b: mocks.trackView, c: mocks.pinMutate, d: mocks.likeMutate, e: mocks.retryIdentity }).forEach((m) => m.mockReset());
  mocks.pinMutate.mockResolvedValue(undefined);
  mocks.likeMutate.mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("Flight Deck Home", () => {
  it("shows the hero, the quick links, the feed and the customers", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/what’s your\s*mission today\?/i);
    expect(screen.getByRole("search")).toBeInTheDocument();
    for (const name of ["My Board", "Products", "Sales journeys"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "What's new" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "View Item 1" })).toBeInTheDocument();
    expect(screen.getByText("Customer 1")).toBeInTheDocument();
  });

  it("shows Today's briefing with six cards, in order, and placeholders for the ones not set up or built yet", () => {
    renderPage();
    expect(screen.getByText("Today's briefing")).toBeInTheDocument();
    expect(screen.getAllByText("Coming soon")).toHaveLength(3);
    for (const label of ["Launch", "Event hub", "Must-reads", "Deal win", "Sales journey"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    const cards = document.querySelectorAll(".mission");
    expect(cards).toHaveLength(6);
    expect(within(cards[1] as HTMLElement).getByText("Recently viewed")).toBeInTheDocument();
  });

  it("asks Smart Search with what was typed, trimmed", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByRole("textbox", { name: "Ask your Wingman anything" }), "  beat competitor a  ");
    await user.click(screen.getByRole("button", { name: "Ask" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/sales/flight-deck/search?q=beat%20competitor%20a");
  });

  it("does nothing for a blank question", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByRole("textbox", { name: "Ask your Wingman anything" }), "   ");
    await user.click(screen.getByRole("button", { name: "Ask" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/sales/flight-deck");
  });

  it("shows no suggestion chips under the Ask bar", () => {
    renderPage();
    expect(screen.queryByText("Banking stories")).not.toBeInTheDocument();
  });

  it("doesn't list the products on Home: the Products tile leads to them", () => {
    renderPage();
    expect(screen.getAllByText("Products")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Products" })).toHaveAttribute("href", "/sales/flight-deck/library/page?path=%2Fproducts");
  });

  it("sends Products to the Products page", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "Products" })).toHaveAttribute("href", "/sales/flight-deck/library/page?path=%2Fproducts");
  });

  it("sends My Board to My Board", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "My Board" })).toHaveAttribute("href", "/sales/flight-deck/board");
  });

  it("opens the Sales journeys list from the Sales journeys tile", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "Sales journeys" })).toHaveAttribute("href", "/sales/flight-deck/journeys");
  });

  it("keeps the Sales journeys tile and the Sales journey card while the AI Sales Journey is switched off, as the coming-soon versions they were", () => {
    setAiJourney(false);
    renderPage();
    expect(screen.getByRole("link", { name: "Sales journeys" })).toHaveAttribute("href", "/sales/flight-deck/soon?page=Sales%20journeys");
    expect(screen.getByText("Sales journey")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open the journeys" })).not.toBeInTheDocument();
    expect(screen.queryByText("Learn the pitch")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My Board" })).toBeInTheDocument();
  });

  it("opens the Sales journeys list from the Sales journey card on the briefing", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "Open the journeys" })).toHaveAttribute("href", "/sales/flight-deck/journeys");
  });

  it("shows an item's details when its card is clicked, and opens the link from there", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "View Item 2" }));
    const panel = screen.getByRole("dialog");
    expect(within(panel).getByRole("heading", { name: "Item 2" })).toBeInTheDocument();
    expect(openSpy).not.toHaveBeenCalled();
    await user.click(within(panel).getByRole("button", { name: "Open" }));
    // It opens in the viewer first; "Open in New Window" is what goes to a new tab, and counts the view.
    await user.click(screen.getAllByRole("button", { name: "Open in New Window" })[0]);
    expect(openSpy).toHaveBeenCalledWith("https://example.com/2", "_blank", "noopener,noreferrer");
    expect(viewer.report).toHaveBeenCalledWith(expect.objectContaining({ contentId: 2 }), expect.objectContaining({ verified: true }), "home");
  });

  it("shows what this person last viewed under Recently viewed, and opens it", async () => {
    const user = userEvent.setup();
    mocks.recent = ready([content(21, { description: "Last viewed deck" }), content(22)]);
    renderPage();
    expect(screen.getByText("Last: Last viewed deck")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View Last viewed deck" }));
    expect(within(screen.getByRole("dialog")).getByRole("heading", { name: "Last viewed deck" })).toBeInTheDocument();
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Open" }));
    await user.click(screen.getAllByRole("button", { name: "Open in New Window" })[0]);
    expect(openSpy).toHaveBeenCalledWith("https://example.com/21", "_blank", "noopener,noreferrer");
    expect(viewer.report).toHaveBeenCalledWith(expect.objectContaining({ contentId: 21 }), expect.objectContaining({ verified: true }), "home");
  });

  it("says so when nothing has been viewed yet", () => {
    renderPage();
    expect(screen.getByText("Open something and it will show up here.")).toBeInTheDocument();
  });

  it("shows a loading state for Recently viewed, and a retry when it can't load", async () => {
    const user = userEvent.setup();
    mocks.recent = q({ isPending: true });
    const { unmount } = renderPage();
    expect(screen.getByLabelText("Loading recently viewed")).toBeInTheDocument();
    unmount();
    mocks.recent = q({ isError: true });
    renderPage();
    expect(screen.getByText(/couldn't load your recent views/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.feedRefetch).toHaveBeenCalledTimes(1);
  });

  it("shows the details but opens nothing for an item whose link isn't https", async () => {
    const user = userEvent.setup();
    mocks.feeds = { new: ready([content(1, { contentLink: "javascript:alert(1)" })]), trending: ready([]), you: ready([]) };
    renderPage();
    await user.click(screen.getByRole("button", { name: "View Item 1" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Open" })).toBeDisabled();
    expect(openSpy).not.toHaveBeenCalled();
    expect(mocks.trackView).not.toHaveBeenCalled();
  });

  it("switches tabs", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Trending" }));
    expect(screen.getByRole("button", { name: "View Item 3" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View Item 1" })).not.toBeInTheDocument();
  });

  it("says what to do when For you is empty", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "For you" }));
    expect(screen.getByText(/open a few items and suggestions will appear/i)).toBeInTheDocument();
  });

  it("shows a loading state, then nothing wrong", () => {
    mocks.feeds = { new: q({ isPending: true }), trending: ready([]), you: ready([]) };
    renderPage();
    expect(screen.getByLabelText("Loading What's new")).toBeInTheDocument();
  });

  it("offers a retry when a tab can't load", async () => {
    const user = userEvent.setup();
    mocks.feeds = { new: q({ isError: true }), trending: ready([]), you: ready([]) };
    renderPage();
    expect(screen.getByText(/couldn't load what's new/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.feedRefetch).toHaveBeenCalledTimes(1);
  });

  it("pins and unpins from a card", async () => {
    const user = userEvent.setup();
    mocks.pinned = [2];
    renderPage();
    await user.click(screen.getByRole("button", { name: "Pin Item 1" }));
    expect(mocks.pinMutate).toHaveBeenCalledWith({ contentId: 1, pin: true });
    await user.click(screen.getByRole("button", { name: "Unpin Item 2" }));
    expect(mocks.pinMutate).toHaveBeenCalledWith({ contentId: 2, pin: false });
    expect(mocks.trackView).not.toHaveBeenCalled();
  });

  it("likes from a card without opening it", async () => {
    const user = userEvent.setup();
    mocks.feeds = { new: ready([content(1, { status: true })]), trending: ready([]), you: ready([]) };
    renderPage();
    await user.click(screen.getByRole("button", { name: "Unlike Item 1" }));
    expect(mocks.likeMutate).toHaveBeenCalledWith({ contentId: 1, liked: false });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(openSpy).not.toHaveBeenCalled();
  });

  it("says so when a pin can't be saved", async () => {
    const user = userEvent.setup();
    mocks.pinMutate.mockRejectedValue(new Error("nope"));
    renderPage();
    await user.click(screen.getByRole("button", { name: "Pin Item 1" }));
    expect(await screen.findByText(/couldn't update my board/i)).toBeInTheDocument();
  });

  it("lets a pin be tried again after it failed", async () => {
    const user = userEvent.setup();
    mocks.pinMutate.mockRejectedValueOnce(new Error("nope")).mockResolvedValue(undefined);
    renderPage();
    await user.click(screen.getByRole("button", { name: "Pin Item 1" }));
    await screen.findByText(/couldn't update my board/i);
    await user.click(screen.getByRole("button", { name: "Pin Item 1" }));
    expect(mocks.pinMutate).toHaveBeenCalledTimes(2);
  });

  it("leaves the customer spotlight out when there are no customers or they can't load", () => {
    mocks.testimonials = ready([]);
    const { unmount } = renderPage();
    expect(screen.queryByRole("heading", { name: "Customer Spotlight" })).not.toBeInTheDocument();
    unmount();
    mocks.testimonials = q({ isError: true });
    renderPage();
    expect(screen.queryByRole("heading", { name: "Customer Spotlight" })).not.toBeInTheDocument();
  });

  it("opens a customer's story in a new tab, only when the address is https", () => {
    mocks.testimonials = ready([testimonial(1), testimonial(2, { websiteUrl: "javascript:alert(1)" })]);
    renderPage();
    const safe = screen.getByRole("link", { name: /Customer 1: Read the story/ });
    expect(safe).toHaveAttribute("href", "https://customer1.example.com/");
    expect(safe).toHaveAttribute("target", "_blank");
    expect(safe).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.queryByRole("link", { name: /Customer 2/ })).not.toBeInTheDocument();
    expect(screen.getByText("Customer 2")).toBeInTheDocument();
  });

  it("labels a customer by what it allows: can share externally or internal only", () => {
    mocks.testimonials = ready([testimonial(1, { isShareable: true }), testimonial(2, { isShareable: false }), testimonial(3)]);
    renderPage();
    expect(screen.getAllByText("Can share externally")).toHaveLength(1);
    expect(screen.getAllByText("Internal only")).toHaveLength(2);
  });

  it("uses a default link text when a customer has none", () => {
    mocks.testimonials = ready([testimonial(1, { linkLabel: "  " })]);
    renderPage();
    expect(screen.getByRole("link", { name: /Customer 1: Visit Website/ })).toBeInTheDocument();
  });

  it("shows a customer's initials when it has no logo", () => {
    mocks.testimonials = ready([testimonial(1, { logoUrl: "", name: "Harbourline Bank" })]);
    renderPage();
    expect(screen.getByText("HB")).toBeInTheDocument();
  });

  it("says Flight Deck isn't connected, and loads nothing, when there is no backend", () => {
    mocks.basis = { ...mocks.basis, configured: false };
    renderPage();
    expect(screen.getByText(/isn't connected yet/i)).toBeInTheDocument();
    expect(screen.queryByRole("search")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Customer Spotlight" })).not.toBeInTheDocument();
  });

  it("offers a retry when the account can't be confirmed", async () => {
    const user = userEvent.setup();
    mocks.basis = { ...mocks.basis, userSub: undefined, subState: { status: "error" } };
    renderPage();
    await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
    expect(mocks.retryIdentity).toHaveBeenCalledTimes(1);
  });
});

describe("Home follows the published layout", () => {
  const withLayout = (change: (l: HomeLayout) => HomeLayout) => {
    mocks.layout = publishedLayout(change(SIX_CARD_LAYOUT));
  };
  const card = (over: Partial<HomeLayout["today"][number]> & { id: string }): HomeLayout["today"][number] => ({ type: "featured", visible: true, size: "small", ...over });

  it("shows the sections in the order set, leaving out hidden ones", () => {
    withLayout((l) => ({ ...l, sections: [{ id: "spotlight", visible: true }, { id: "quick", visible: true }, { id: "today", visible: false }, { id: "feed", visible: false }] }));
    renderPage();
    expect(screen.queryByText("Today's briefing")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "What's new" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Customer Spotlight" })).toBeInTheDocument();
    const spotlight = screen.getByText("Customer Spotlight");
    const quick = screen.getByRole("link", { name: "My Board" });
    expect(spotlight.compareDocumentPosition(quick) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("waits for the layout instead of flashing the standard Home", () => {
    mocks.layout = { data: undefined, isPending: true, isError: false };
    renderPage();
    expect(screen.getByLabelText("Loading the page")).toBeInTheDocument();
    expect(screen.queryByText("Today's briefing")).not.toBeInTheDocument();
  });

  it("shows the standard Home when the layout can't be read", () => {
    mocks.layout = { data: undefined, isPending: false, isError: true };
    renderPage();
    expect(screen.getByText("Today's briefing")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Products" })).toBeInTheDocument();
  });

  it("shows the quick links an admin chose, between My Board and Sales journeys", () => {
    withLayout((l) => ({ ...l, quick: { extra: ["/essential", "/products"] } }));
    renderPage();
    const labels = screen.getAllByRole("link").map((a) => a.textContent).filter((t) => ["My Board", "Essential", "Products", "Sales journeys"].includes(t ?? ""));
    expect(labels).toEqual(["My Board", "Essential", "Products", "Sales journeys"]);
  });

  it("leaves out a chosen page that is hidden or gone from the navigation", () => {
    withLayout((l) => ({ ...l, quick: { extra: ["/gone", "/essential"] } }));
    renderPage();
    expect(screen.queryByRole("link", { name: "Products" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Essential" })).toBeInTheDocument();
  });

  it("holds places for the chosen quick links while the navigation loads", () => {
    withLayout((l) => ({ ...l, quick: { extra: ["/essential", "/products"] } }));
    mocks.routes = q({ isPending: true });
    renderPage();
    expect(screen.getByRole("link", { name: "My Board" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Essential" })).not.toBeInTheDocument();
  });

  it("shows only the quick links that are fixed when none are chosen", () => {
    withLayout((l) => ({ ...l, quick: { extra: [] } }));
    renderPage();
    expect(screen.getByRole("link", { name: "My Board" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sales journeys" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Products" })).not.toBeInTheDocument();
  });

  it("leaves out hidden cards, and the whole briefing when none are shown", () => {
    withLayout((l) => ({ ...l, today: l.today.map((c) => (c.id === "recent" ? { ...c, visible: false } : c)) }));
    const first = renderPage();
    expect(screen.queryByText("Pick up where you left off")).not.toBeInTheDocument();
    expect(document.querySelectorAll(".mission")).toHaveLength(5);
    first.unmount();
    withLayout((l) => ({ ...l, today: [] }));
    renderPage();
    expect(screen.queryByText("Today's briefing")).not.toBeInTheDocument();
  });

  it("shows each live card once, however many there are", () => {
    withLayout((l) => ({ ...l, today: [card({ id: "a", eyebrow: "A" }), { ...SIX_CARD_LAYOUT.today[1] }] }));
    renderPage();
    expect(document.querySelectorAll(".mission")).toHaveLength(2);
  });

  it("shows a page card that opens the page an admin chose, with its own words", () => {
    withLayout((l) => ({ ...l, today: [card({ id: "launch", eyebrow: "Launch", title: "Integration 5.1 is out", pagePath: "/products", linkLabel: "Get the kit", size: "wide", text: "What's new" })] }));
    renderPage();
    const link = screen.getByRole("link", { name: "Launch: Integration 5.1 is out" });
    expect(link).toHaveAttribute("href", "/sales/flight-deck/library/page?path=%2Fproducts");
    expect(within(link).getByText("Get the kit")).toBeInTheDocument();
    expect(within(link).getByText("What's new")).toBeInTheDocument();
  });

  it("uses the page's own name when the card has no title, and 'Open' when it has no link words", () => {
    withLayout((l) => ({ ...l, today: [card({ id: "event", eyebrow: "Event hub", pagePath: "/essential" })] }));
    renderPage();
    const link = screen.getByRole("link", { name: "Event hub: Essential" });
    expect(within(link).getByText("Open")).toBeInTheDocument();
  });

  it("shows a tall page card as a poster, with a link under its words", () => {
    withLayout((l) => ({ ...l, today: [card({ id: "t", eyebrow: "Launch", title: "Big news", pagePath: "/products", size: "tall", linkLabel: "Read it" })] }));
    renderPage();
    expect(screen.getByRole("link", { name: "Read it" })).toHaveAttribute("href", "/sales/flight-deck/library/page?path=%2Fproducts");
  });

  it("says Coming soon for a page card with no page, and for one whose page is hidden or gone", () => {
    withLayout((l) => ({ ...l, today: [card({ id: "a", eyebrow: "Launch" }), card({ id: "b", eyebrow: "Event hub", pagePath: "/gone" }), card({ id: "c", eyebrow: "Secret", pagePath: "/secret" })] }));
    mocks.routes = ready([route(5, "/secret", "Secret", { isRouteVisible: false })]);
    renderPage();
    expect(screen.getAllByText("Coming soon")).toHaveLength(3);
    expect(screen.queryByRole("link", { name: /Launch:|Event hub:|Secret:/ })).not.toBeInTheDocument();
  });

  it("doesn't point a page card at a page it can't check when the navigation fails to load", () => {
    withLayout((l) => ({ ...l, today: [card({ id: "a", eyebrow: "Launch", pagePath: "/products" })] }));
    mocks.routes = { data: undefined, isPending: false, isError: true, refetch: vi.fn() };
    renderPage();
    expect(screen.getAllByText("Coming soon")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: /Launch:/ })).not.toBeInTheDocument();
  });

  it("opens the material an admin chose for a material card in the side panel, not a new tab", async () => {
    const user = userEvent.setup();
    withLayout((l) => ({ ...l, today: [card({ id: "win", type: "material", eyebrow: "Deal win", size: "wide", material: { contentId: 77, title: "Win story deck", link: "https://example.com/win", type: "slides" } })] }));
    renderPage();
    await user.click(screen.getByRole("button", { name: "Deal win: Win story deck" }));
    expect(within(screen.getByRole("dialog")).getByRole("heading", { name: "Win story deck" })).toBeInTheDocument();
    expect(openSpy).not.toHaveBeenCalled();
  });

  it("says Coming soon for a material card with nothing chosen", () => {
    withLayout((l) => ({ ...l, today: [card({ id: "win", type: "material", eyebrow: "Deal win", size: "wide" })] }));
    renderPage();
    expect(screen.getByText("Deal win")).toBeInTheDocument();
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
  });

  it("keeps the self-filling cards small, whatever size was stored", () => {
    withLayout((l) => ({ ...l, today: [{ id: "r", type: "recent", visible: true, size: "tall" }] }));
    renderPage();
    expect(screen.getByText("Recently viewed")).toBeInTheDocument();
  });

  describe("a card's dates", () => {
    afterEach(() => vi.useRealTimers());
    const dated = (dates: { showFrom?: string; showUntil?: string }) => withLayout((l) => ({ ...l, today: [card({ id: "a", eyebrow: "News", title: "Dated", pagePath: "/products", ...dates })] }));
    const onDay = (y: number, m: number, d: number) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(y, m - 1, d, 12) });

    it("shows a card within its dates, on both its first and its last day", () => {
      dated({ showFrom: "2026-11-10", showUntil: "2026-11-20" });
      onDay(2026, 11, 10);
      const first = renderPage();
      expect(screen.getByRole("link", { name: "News: Dated" })).toBeInTheDocument();
      first.unmount();
      onDay(2026, 11, 20);
      renderPage();
      expect(screen.getByRole("link", { name: "News: Dated" })).toBeInTheDocument();
    });

    it("leaves out a card before it starts and after it ends, and the briefing with it", () => {
      dated({ showFrom: "2026-11-10", showUntil: "2026-11-20" });
      onDay(2026, 11, 9);
      const before = renderPage();
      expect(screen.queryByRole("link", { name: "News: Dated" })).not.toBeInTheDocument();
      expect(screen.queryByText("Today's briefing")).not.toBeInTheDocument();
      before.unmount();
      onDay(2026, 11, 21);
      renderPage();
      expect(screen.queryByRole("link", { name: "News: Dated" })).not.toBeInTheDocument();
    });

    it("keeps the other cards when one is out of its dates", () => {
      withLayout((l) => ({ ...l, today: [card({ id: "a", eyebrow: "Old", title: "Past", pagePath: "/products", showUntil: "2026-01-01" }), card({ id: "b", eyebrow: "News", title: "Now", pagePath: "/products" })] }));
      onDay(2026, 11, 15);
      renderPage();
      expect(document.querySelectorAll(".mission")).toHaveLength(1);
      expect(screen.getByRole("link", { name: "News: Now" })).toBeInTheDocument();
    });
  });

  it("adds a card an admin added, with Recently viewed removed", () => {
    withLayout((l) => ({ ...l, today: [card({ id: "x", eyebrow: "News", title: "Hello", pagePath: "/products" })] }));
    renderPage();
    expect(screen.queryByText("Recently viewed")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "News: Hello" })).toBeInTheDocument();
  });
});

describe("the Must-reads card", () => {
  it("lists the must-reads with a View all link to their page", () => {
    mocks.must = ready([content(21, { description: "Pricing guide" }), content(22, { description: "Battlecard", contentType: "youtube" })]);
    renderPage();
    expect(screen.getByRole("button", { name: "View Pricing guide" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View Battlecard" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute("href", "/sales/flight-deck/must-reads");
  });

  it("says nothing is marked yet, with no View all", () => {
    renderPage();
    expect(screen.getByText("Nothing is marked as a must-read yet.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View all" })).not.toBeInTheDocument();
  });

  it("opens a must-read's details when it is clicked", async () => {
    const user = userEvent.setup();
    mocks.must = ready([content(21, { description: "Pricing guide" })]);
    renderPage();
    await user.click(screen.getByRole("button", { name: "View Pricing guide" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("offers a retry when the must-reads can't load, and shows a loading state first", async () => {
    const user = userEvent.setup();
    mocks.must = q({ isPending: true });
    const first = renderPage();
    expect(screen.getByLabelText("Loading must-reads")).toBeInTheDocument();
    first.unmount();
    mocks.must = q({ isError: true });
    renderPage();
    await user.click(within(screen.getByText("Couldn't load the must-reads.").parentElement as HTMLElement).getByRole("button", { name: "Retry" }));
    expect(mocks.feedRefetch).toHaveBeenCalledTimes(1);
  });
});
