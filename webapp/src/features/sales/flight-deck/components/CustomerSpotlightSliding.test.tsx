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
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { MutableRefObject } from "react";
import type { FlightDeckTestimonial } from "../api/flightDeckTypes";

const mocks = vi.hoisted(() => ({ list: [] as unknown[] }));
vi.mock("../api/useFlightDeckHome", () => ({ useTestimonials: () => ({ data: mocks.list, isPending: false }) }));

import CustomerSpotlight, { SpotlightRow } from "./CustomerSpotlight";

const person = (id: number): FlightDeckTestimonial => ({ id, name: `Customer ${id}`, logoUrl: "", websiteUrl: "https://example.com", linkLabel: "Visit", isShareable: true }) as unknown as FlightDeckTestimonial;
const people = (n: number) => Array.from({ length: n }, (_, i) => person(i + 1));

// jsdom has no layout, so the widths the row measures are given here: the row is `outer` wide and one set of cards `set` wide.
const measure = (outer: number, set: number) => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(outer);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(set);
};
const copies = (container: HTMLElement) => container.querySelectorAll('.spot-track > [aria-hidden="true"]');
const track = (container: HTMLElement) => container.querySelector(".spot-track") as HTMLElement;
const state = (container: HTMLElement) => getComputedStyle(track(container)).animationPlayState;

beforeEach(() => {
  HTMLElement.prototype.scrollBy = vi.fn();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("when the customers slide", () => {
  it("slides, with a second copy for the loop, only when the customers are wider than the row", () => {
    measure(600, 1200);
    const wide = render(<SpotlightRow list={people(4)} />);
    expect(copies(wide.container)).toHaveLength(1);
    wide.unmount();
    vi.restoreAllMocks();
    measure(600, 300);
    const narrow = render(<SpotlightRow list={people(2)} />);
    expect(copies(narrow.container)).toHaveLength(0);
  });

  it("stays still for a single customer, however wide", () => {
    measure(100, 1200);
    const { container } = render(<SpotlightRow list={people(1)} />);
    expect(copies(container)).toHaveLength(0);
  });

  it("keeps every customer's link a keyboard stop once, while the loop's copy still works with the pointer", () => {
    measure(600, 1200);
    const { container } = render(<SpotlightRow list={people(3)} />);
    const links = [...container.querySelectorAll("a")];
    expect(links).toHaveLength(6);
    expect(links.filter((a) => a.getAttribute("tabindex") === "-1")).toHaveLength(3);
    expect(container.querySelector("[inert]")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("stops while the tab is hidden and goes on when it is shown again", () => {
    measure(600, 1200);
    const { container } = render(<SpotlightRow list={people(3)} />);
    expect(state(container)).toBe("running");
    const visibility = vi.spyOn(document, "visibilityState", "get");
    visibility.mockReturnValue("hidden");
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(state(container)).toBe("paused");
    visibility.mockReturnValue("visible");
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(state(container)).toBe("running");
  });
});

describe("the arrows", () => {
  it("are there for two customers, and scroll the row by hand when it does not slide", () => {
    measure(600, 300);
    mocks.list = people(2);
    render(<CustomerSpotlight />);
    fireEvent.click(screen.getByRole("button", { name: "Scroll customers on" }));
    fireEvent.click(screen.getByRole("button", { name: "Scroll customers back" }));
    expect(HTMLElement.prototype.scrollBy).toHaveBeenNthCalledWith(1, { left: 520, behavior: "smooth" });
    expect(HTMLElement.prototype.scrollBy).toHaveBeenNthCalledWith(2, { left: -520, behavior: "smooth" });
  });

  it("move a sliding row on and rest it for a few seconds, then let it go on", () => {
    vi.useFakeTimers();
    measure(600, 1200);
    mocks.list = people(4);
    const { container } = render(<CustomerSpotlight />);
    expect(state(container)).toBe("running");
    fireEvent.click(screen.getByRole("button", { name: "Scroll customers on" }));
    expect(state(container)).toBe("paused");
    expect(HTMLElement.prototype.scrollBy).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(3900); });
    expect(state(container)).toBe("paused");
    act(() => { vi.advanceTimersByTime(200); });
    expect(state(container)).toBe("running");
  });

  it("move a sliding row of two customers by half a loop, not by a whole loop that would look like nothing moved", () => {
    measure(300, 500);
    mocks.list = people(2);
    const { container } = render(<CustomerSpotlight />);
    const before = getComputedStyle(track(container)).animationDelay;
    fireEvent.click(screen.getByRole("button", { name: "Scroll customers on" }));
    const after = getComputedStyle(track(container)).animationDelay;
    expect(before).not.toBe(after);
    expect(after).toBe("-6.5s");
  });

  it("stands the row still at its start while the keyboard is on a card, and lets it go on after", () => {
    measure(600, 1200);
    const { container } = render(<SpotlightRow list={people(3)} />);
    expect(track(container)).not.toHaveAttribute("data-resting");
    const link = screen.getAllByRole("link")[0];
    // jsdom does not tell keyboard focus from the pointer's, so the keyboard is stated here.
    vi.spyOn(HTMLElement.prototype, "matches").mockImplementation((selector: string) => selector === ":focus-visible");
    act(() => link.focus());
    expect(track(container)).toHaveAttribute("data-resting", "true");
    act(() => link.blur());
    expect(track(container)).not.toHaveAttribute("data-resting");
  });

  it("let go of the row when it goes away", () => {
    vi.useFakeTimers();
    measure(600, 1200);
    const control: MutableRefObject<((direction: number) => void) | null> = { current: null };
    const { unmount } = render(<SpotlightRow list={people(3)} controlRef={control} />);
    expect(control.current).toBeInstanceOf(Function);
    act(() => control.current?.(1));
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    unmount();
    expect(control.current).toBeNull();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(error).not.toHaveBeenCalled();
  });
});
