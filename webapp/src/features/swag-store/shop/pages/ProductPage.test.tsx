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
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { hoodie, office, photo, powerbank, productCard, stockAlert } from "../../testing/fixtures";

const http = vi.hoisted(() => ({ authedGet: vi.fn(), authedPost: vi.fn(), authedDelete: vi.fn() }));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "shopper" }, retry: () => {} }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isSwagStoreBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedGet: http.authedGet,
  authedPost: http.authedPost,
  authedDelete: http.authedDelete,
}));

import { HttpError } from "@api/http";
import ProductPage from "./ProductPage";

const originalConfig = window.config;

type Answers = { product?: unknown; offices?: unknown; alerts?: unknown };

function backend(answers: Answers = {}) {
  http.authedGet.mockImplementation(async (url: string) => {
    const answer = url.startsWith("/products/")
      ? (answers.product ?? hoodie())
      : url === "/pickup-offices"
        ? (answers.offices ?? { items: [office()], defaultOfficeId: "office-colombo" })
        : url === "/stock-alerts"
          ? (answers.alerts ?? { items: [] })
          : new Error(`unexpected ${url}`);
    if (answer instanceof Error) throw answer;
    return answer;
  });
}

function Address() {
  const { search } = useLocation();
  return <output data-testid="address">{search}</output>;
}

function renderPage(
  path = "/store/p/wso2-hoodie",
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } }),
) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/store/p/:slug"
            element={
              <>
                <ProductPage />
                <Address />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const addButton = () => screen.getByRole("button", { name: /Add to cart|Adding/ });

beforeEach(() => {
  window.config = { ...(originalConfig ?? {}), ONE_WSO2_PREVIEW_FEATURES: { swagStore: true } } as Window["config"];
  http.authedGet.mockReset();
  http.authedPost.mockReset();
  http.authedDelete.mockReset();
});

afterEach(() => {
  window.config = originalConfig;
});

describe("the product page", () => {
  it("labels gallery thumbnails by view and falls back to the product name for alt text", async () => {
    backend({ product: hoodie({ images: [photo("front"), photo("back", { alt: "Logo print" })] }) });
    renderPage();
    const front = await screen.findByRole("button", { name: "Show Front" });
    expect(screen.getByRole("button", { name: "Show Back" })).toBeInTheDocument();
    expect(front).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("img", { name: "WSO2 Hoodie, Front" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show Back" }));
    expect(screen.getByRole("img", { name: "Logo print" })).toBeInTheDocument();
  });

  it("opens the large photo in a viewer that steps through every photo by arrow key or button", async () => {
    backend({ product: hoodie({ images: [photo("front"), photo("back", { alt: "Logo print" }), photo("left")] }) });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Enlarge photo: Front" }));
    const viewer = within(await screen.findByRole("dialog", { name: "WSO2 Hoodie · Front, 1 of 3" }));
    expect(viewer.getByRole("img", { name: "WSO2 Hoodie, Front" })).toBeInTheDocument();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("dialog", { name: "WSO2 Hoodie · Back, 2 of 3" })).toBeInTheDocument();
    expect(viewer.getByRole("img", { name: "Logo print" })).toBeInTheDocument();
    await userEvent.click(viewer.getByRole("button", { name: "Next photo" }));
    expect(screen.getByRole("dialog", { name: "WSO2 Hoodie · Left side, 3 of 3" })).toBeInTheDocument();
    await userEvent.click(viewer.getByRole("button", { name: "Next photo" }));
    expect(screen.getByRole("dialog", { name: "WSO2 Hoodie · Front, 1 of 3" })).toBeInTheDocument();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("dialog", { name: "WSO2 Hoodie · Left side, 3 of 3" })).toBeInTheDocument();
    await userEvent.click(viewer.getByRole("button", { name: "Previous photo" }));
    expect(screen.getByRole("dialog", { name: "WSO2 Hoodie · Back, 2 of 3" })).toBeInTheDocument();
    await userEvent.click(viewer.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // The page keeps the photo the shopper stopped on.
    expect(screen.getByRole("button", { name: "Show Back" })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows a single photo in the viewer without the arrows", async () => {
    backend({ product: hoodie({ images: [photo("front")] }) });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Enlarge photo: Front" }));
    const viewer = within(await screen.findByRole("dialog", { name: "WSO2 Hoodie · Front" }));
    expect(viewer.queryByRole("button", { name: "Next photo" })).toBeNull();
    expect(viewer.queryByRole("button", { name: "Previous photo" })).toBeNull();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("has nothing to enlarge when the product has no photos", async () => {
    backend({ product: hoodie({ images: [] }) });
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "WSO2 Hoodie" });
    expect(screen.queryByRole("button", { name: /Enlarge photo/ })).toBeNull();
  });

  it("offers no zoom on a photo that fails to load, and remembers it when the shopper comes back to it", async () => {
    backend({ product: hoodie({ images: [photo("front"), photo("back")] }) });
    renderPage();
    expect(await screen.findByRole("button", { name: "Enlarge photo: Front" })).toBeInTheDocument();
    fireEvent.error(screen.getByRole("img", { name: "WSO2 Hoodie, Front" }));
    expect(screen.queryByRole("button", { name: /Enlarge photo/ })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Show Back" }));
    expect(screen.getByRole("button", { name: "Enlarge photo: Back" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show Front" }));
    expect(screen.queryByRole("button", { name: /Enlarge photo/ })).toBeNull();
  });

  it("offers no zoom on a photo that failed to load in the viewer, once the viewer closes", async () => {
    backend({ product: hoodie({ images: [photo("front")] }) });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Enlarge photo: Front" }));
    const viewer = within(await screen.findByRole("dialog", { name: "WSO2 Hoodie · Front" }));
    fireEvent.error(viewer.getByRole("img", { name: "WSO2 Hoodie, Front" }));
    // The viewer stays open on the failed photo.
    expect(screen.getByRole("dialog", { name: "WSO2 Hoodie · Front" })).toBeInTheDocument();
    await userEvent.click(viewer.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByRole("button", { name: /Enlarge photo/ })).toBeNull();
  });

  it("offers no zoom on a photo it won't load at all", async () => {
    backend({ product: hoodie({ images: [photo("front", { url: "http://wso2.cachefly.net/swag/hoodie.png" })] }) });
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "WSO2 Hoodie" });
    expect(screen.queryByRole("button", { name: /Enlarge photo/ })).toBeNull();
  });

  it("names the product in the h1 and the tab, with its price range and plain-text description", async () => {
    backend({ product: hoodie({ description: "<b>Warm</b> hoodie." }) });
    renderPage();
    expect(await screen.findByRole("heading", { level: 1, name: "WSO2 Hoodie" })).toBeInTheDocument();
    expect(document.title).toMatch(/^WSO2 Hoodie · Swag Store/);
    expect(screen.getByText("From 90 O2C")).toBeInTheDocument();
    expect(screen.getByText("<b>Warm</b> hoodie.")).toBeInTheDocument();
    expect(http.authedGet).toHaveBeenCalledWith("/products/wso2-hoodie", "token");
  });

  it("asks for every option before it can be added", async () => {
    backend();
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "WSO2 Hoodie" });
    expect(addButton()).toBeDisabled();
    expect(screen.getByText("Choose a colour and size.")).toBeInTheDocument();
  });

  it("keeps the choice in the address and shows the chosen variant's price and stock", async () => {
    backend();
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Black" }));
    await userEvent.click(screen.getByRole("button", { name: "S" }));
    expect(screen.getByTestId("address")).toHaveTextContent("?colour=Black&size=S");
    expect(screen.getByRole("button", { name: "Black" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Only 2 left")).toBeInTheDocument();
    expect(screen.getByText("90 O2C")).toBeInTheDocument();
    expect(addButton()).toBeEnabled();
  });

  it("reads a linked choice, and names options that can't be bought now without hiding them", async () => {
    backend();
    renderPage("/store/p/wso2-hoodie?colour=heather%20grey&size=S");
    expect(await screen.findByText(/Out of stock · back ~/)).toBeInTheDocument();
    expect(screen.getByText("95 O2C")).toBeInTheDocument();
    expect(addButton()).toBeDisabled();
    expect(screen.getByText(/It should be back around/)).toBeInTheDocument();
    const sizes = within(screen.getByRole("group", { name: /Size/ }));
    expect(sizes.getByRole("button", { name: "S, out of stock" })).toBeEnabled();
    expect(sizes.getByRole("button", { name: "M, not available in this combination" })).toBeEnabled();
  });

  it("puts the chosen variant and quantity in the cart, and says so", async () => {
    backend();
    http.authedPost.mockResolvedValue({ id: "line-1" });
    renderPage("/store/p/wso2-hoodie?colour=Black&size=M");
    await screen.findByRole("heading", { level: 1, name: "WSO2 Hoodie" });
    await userEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
    await userEvent.click(addButton());
    expect(http.authedPost).toHaveBeenCalledWith("/cart/lines", "token", { variantId: "v-black-m", quantity: 2 });
    expect(await screen.findByText("Added to your cart.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View cart" })).toHaveAttribute("href", "/store/cart");
  });

  it("stops the quantity at the per-person limit", async () => {
    backend();
    renderPage("/store/p/wso2-hoodie?colour=Black&size=M");
    await screen.findByText("Max 2 per person");
    const more = screen.getByRole("button", { name: "Increase quantity" });
    await userEvent.click(more);
    expect(more).toBeDisabled();
    expect(within(screen.getByRole("group", { name: "Quantity" })).getByText("2")).toBeInTheDocument();
  });

  it("explains a refused add, and lets the shopper try again", async () => {
    backend();
    http.authedPost.mockRejectedValue(
      new HttpError("/cart/lines", 409, JSON.stringify({ message: "This item is not available.", errorCode: "not_available" })),
    );
    renderPage("/store/p/wso2-hoodie?colour=Black&size=M");
    await screen.findByRole("heading", { level: 1, name: "WSO2 Hoodie" });
    await userEvent.click(addButton());
    expect(await screen.findByText("This item is not available.")).toBeInTheDocument();
    expect(addButton()).toBeEnabled();
  });

  it("can add a product that has no options straight away", async () => {
    backend({ product: powerbank() });
    renderPage("/store/p/wso2-powerbank");
    await screen.findByRole("heading", { level: 1, name: "WSO2 Powerbank" });
    expect(screen.getByText("70 O2C")).toBeInTheDocument();
    expect(addButton()).toBeEnabled();
  });

  it("says where and when the order can be picked up", async () => {
    backend();
    renderPage();
    expect(await screen.findByText("Pick up at Colombo, about 2 working days after you pay.")).toBeInTheDocument();
  });

  it("leaves the no-refunds rule to checkout", async () => {
    backend();
    renderPage();
    await screen.findByText("Pick up at Colombo, about 2 working days after you pay.");
    expect(screen.queryByText(/Paid orders are final/)).not.toBeInTheDocument();
  });

  it("drops the pickup note when the chosen option is out of stock", async () => {
    backend();
    renderPage("/store/p/wso2-hoodie?colour=Black&size=S");
    expect(await screen.findByText("Pick up at Colombo, about 2 working days after you pay.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Heather grey, out of stock" }));
    expect(await screen.findByText(/Out of stock\. It should be back around/)).toBeInTheDocument();
    expect(screen.queryByText(/Pick up at/)).not.toBeInTheDocument();
  });

  it("drops the pickup note for a sold-out product", async () => {
    const [only] = powerbank().variants;
    backend({ product: powerbank({ variants: [{ ...only, availability: "SOLD_OUT" }] }) });
    renderPage("/store/p/wso2-powerbank");
    expect(await screen.findByText(/Sold out\. It won't be restocked/)).toBeInTheDocument();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50))); // the offices would have loaded
    expect(screen.queryByText(/Pick up at/)).not.toBeInTheDocument();
  });

  it("drops the pickup note when nothing in a partial choice can be bought, and brings it back for one that can", async () => {
    backend();
    renderPage("/store/p/wso2-hoodie?colour=Heather%20grey");
    expect(await screen.findByText("Choose a size.")).toBeInTheDocument();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50))); // the offices would have loaded
    expect(screen.queryByText(/Pick up at/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Black" }));
    expect(await screen.findByText("Pick up at Colombo, about 2 working days after you pay.")).toBeInTheDocument();
  });

  it("drops the pickup note before a choice when every option is out of stock", async () => {
    const out = hoodie().variants.map((v) => ({ ...v, availability: "OUT_OF_STOCK" as const, stockLeft: null }));
    backend({ product: hoodie({ variants: out }) });
    renderPage();
    expect(await screen.findByText("Choose a colour and size.")).toBeInTheDocument();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50))); // the offices would have loaded
    expect(screen.queryByText(/Pick up at/)).not.toBeInTheDocument();
  });

  it("offers Notify me on an out-of-stock choice, and confirms the alert", async () => {
    backend();
    http.authedPost.mockImplementation(async () => {
      backend({ alerts: { items: [stockAlert()] } });
      return { id: "alert-1" };
    });
    renderPage("/store/p/wso2-hoodie?colour=Heather%20grey&size=S");
    await userEvent.click(await screen.findByRole("button", { name: "Notify me" }));
    expect(http.authedPost).toHaveBeenCalledWith("/stock-alerts", "token", { variantId: "v-grey-s" });
    expect(await screen.findByText("We'll email you when it's back in stock.")).toBeInTheDocument();
  });

  it("keeps confirming a new alert while the alert list can't be read again", async () => {
    backend();
    http.authedPost.mockImplementation(async () => {
      http.authedGet.mockImplementation(async (url: string) => {
        if (url === "/stock-alerts") throw new HttpError(url, 503, "");
        return url.startsWith("/products/") ? hoodie() : { items: [office()], defaultOfficeId: "office-colombo" };
      });
      return { id: "alert-1" };
    });
    renderPage("/store/p/wso2-hoodie?colour=Heather%20grey&size=S");
    await userEvent.click(await screen.findByRole("button", { name: "Notify me" }));
    expect(await screen.findByText("We'll email you when it's back in stock.")).toBeInTheDocument();
  });

  it("keeps a confirmed alert when only a list read from before the store answered is newer", async () => {
    backend();
    let answer: (v: unknown) => void = () => {};
    http.authedPost.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
    renderPage("/store/p/wso2-hoodie?colour=Heather%20grey&size=S", client);
    await userEvent.click(await screen.findByRole("button", { name: "Notify me" }));
    // A background read lands while the alert is still being made: it can't list it yet.
    await act(() => client.invalidateQueries({ predicate: (q) => q.queryKey.includes("alerts") }));
    // Then the read after the store answers fails.
    http.authedGet.mockImplementation(async (url: string) => {
      if (url === "/stock-alerts") throw new HttpError(url, 503, "");
      return url.startsWith("/products/") ? hoodie() : { items: [office()], defaultOfficeId: "office-colombo" };
    });
    await act(async () => answer({ id: "alert-1" }));
    expect(await screen.findByText("We'll email you when it's back in stock.")).toBeInTheDocument();
  });

  it("trusts a list read after the alert was made, so an alert stopped elsewhere offers Notify me again", async () => {
    backend();
    http.authedPost.mockResolvedValue({ id: "alert-1" });
    renderPage("/store/p/wso2-hoodie?colour=Heather%20grey&size=S");
    await userEvent.click(await screen.findByRole("button", { name: "Notify me" }));
    await waitFor(() => expect(http.authedGet.mock.calls.filter(([url]) => url === "/stock-alerts")).toHaveLength(2));
    expect(await screen.findByRole("button", { name: "Notify me" })).toBeEnabled();
    expect(screen.queryByText("We'll email you when it's back in stock.")).toBeNull();
  });

  it("says plainly when the store answers an alert without its id", async () => {
    backend();
    http.authedPost.mockResolvedValue({});
    renderPage("/store/p/wso2-hoodie?colour=Heather%20grey&size=S");
    await userEvent.click(await screen.findByRole("button", { name: "Notify me" }));
    expect(await screen.findByText("The store didn't confirm the alert. Try again.")).toBeInTheDocument();
    expect(screen.queryByText(/HTTP 201/)).toBeNull();
  });

  it("shows an alert the shopper already set, and lets them stop it", async () => {
    backend({ alerts: { items: [stockAlert()] } });
    http.authedDelete.mockResolvedValue(undefined);
    renderPage("/store/p/wso2-hoodie?colour=Heather%20grey&size=S");
    expect(await screen.findByText("We'll email you when it's back in stock.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Notify me" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Stop notifying me" }));
    expect(http.authedDelete).toHaveBeenCalledWith("/stock-alerts/alert-1", "token");
  });

  it("ignores alerts that already went out or were closed", async () => {
    backend({ alerts: { items: [stockAlert({ status: "NOTIFIED" }), stockAlert({ id: "a2", status: "CLOSED" })] } });
    renderPage("/store/p/wso2-hoodie?colour=Heather%20grey&size=S");
    expect(await screen.findByRole("button", { name: "Notify me" })).toBeInTheDocument();
  });

  it("explains a refused alert", async () => {
    backend();
    http.authedPost.mockRejectedValue(
      new HttpError(
        "/stock-alerts",
        409,
        JSON.stringify({ message: "Alerts are for items that are out of stock and will come back.", errorCode: "not_available" }),
      ),
    );
    renderPage("/store/p/wso2-hoodie?colour=Heather%20grey&size=S");
    await userEvent.click(await screen.findByRole("button", { name: "Notify me" }));
    expect(await screen.findByText("Alerts are for items that are out of stock and will come back.")).toBeInTheDocument();
  });

  it("offers no Notify me while a choice is in stock", async () => {
    backend();
    renderPage("/store/p/wso2-hoodie?colour=Black&size=M");
    await screen.findByRole("heading", { level: 1, name: "WSO2 Hoodie" });
    expect(screen.queryByRole("button", { name: "Notify me" })).toBeNull();
  });

  it("offers alternatives for a sold-out choice, with no waiting list", async () => {
    const limited = hoodie({
      restockPolicy: "LIMITED",
      variants: hoodie().variants.map((v) => ({ ...v, availability: "SOLD_OUT" as const, stockLeft: null })),
      alternatives: [productCard({ id: "p-tumbler", slug: "wso2-tumbler", name: "WSO2 Tumbler", price: 50 })],
    });
    backend({ product: limited });
    renderPage("/store/p/wso2-hoodie?colour=Black&size=M");
    expect(await screen.findByText(/Sold out. It won't be restocked/)).toBeInTheDocument();
    expect(addButton()).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Notify me" })).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "You might also like" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /WSO2 Tumbler/ })).toHaveAttribute("href", "/store/p/wso2-tumbler");
  });

  it("shows a removed product as no longer sold, with alternatives and no way to buy it", async () => {
    backend({
      product: hoodie({
        status: "REMOVED",
        options: [],
        variants: [],
        images: [],
        alternatives: [productCard({ id: "p-tumbler", slug: "wso2-tumbler", name: "WSO2 Tumbler" })],
      }),
    });
    renderPage();
    expect(await screen.findByRole("heading", { level: 1, name: "WSO2 Hoodie" })).toBeInTheDocument();
    expect(screen.getByText("No longer sold")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Add to cart/ })).toBeNull();
    expect(screen.getByRole("link", { name: /WSO2 Tumbler/ })).toBeInTheDocument();
  });

  it("says plainly when the item isn't in the store", async () => {
    backend({ product: new HttpError("/products/x", 404, JSON.stringify({ message: "Not found." })) });
    renderPage("/store/p/x");
    expect(await screen.findByText("This item isn't in the store.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the store" })).toHaveAttribute("href", "/store");
  });

  it("offers Retry when the product can't be read", async () => {
    backend({ product: new HttpError("/products/x", 503, JSON.stringify({ message: "Database is down." })) });
    renderPage();
    expect(await screen.findByText(/Couldn't load this item/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled());
  });
});
