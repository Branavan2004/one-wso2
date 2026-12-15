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

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const user = vi.hoisted(() => ({ ready: true, givenName: "Alex" as string | undefined }));
vi.mock("../components/QuotesSection", () => ({
  default: ({ now }: { now: Date }) => <div>my quotes {now.getDate()}</div>,
}));
vi.mock("../components/ApprovalFlowSection", () => ({ default: () => <div>approval flow</div> }));
vi.mock("@hooks/useAsgardeoUser", () => ({
  useAsgardeoUser: () => ({ ready: user.ready, givenName: user.givenName, initials: "A" }),
}));

// Each section shows the day it was given, so a test can see that it follows the page's clock.
vi.mock("../components/MyDealsSection", () => ({
  default: ({ now }: { now: Date }) => <div>my deals {now.getDate()}</div>,
}));
vi.mock("../components/TeamDealsSection", () => ({
  RegionDealsSection: ({ now }: { now: Date }) => <div>region deals {now.getDate()}</div>,
  GlobalDealsSection: ({ now }: { now: Date }) => <div>global deals {now.getDate()}</div>,
}));
vi.mock("../components/MyCallsSection", () => ({
  default: ({ now }: { now: Date }) => <div>my calls {now.getDate()}</div>,
}));

import SalesOverviewPage from "./SalesOverviewPage";

afterEach(() => {
  vi.useRealTimers();
  user.givenName = "Alex";
  user.ready = true;
});

describe("SalesOverviewPage", () => {
  it("greets the signed-in person by name, with today's date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 9, 30));
    render(<SalesOverviewPage />);
    expect(screen.getByText("Good morning, Alex")).toBeInTheDocument();
    expect(screen.getByText("Monday 7 December 2026")).toBeInTheDocument();
  });

  it("greets without a name when the profile has none", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 18, 0));
    user.givenName = undefined;
    render(<SalesOverviewPage />);
    expect(screen.getByText("Good evening")).toBeInTheDocument();
  });

  it("leaves the name out until the profile is ready", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 9, 30));
    user.ready = false;
    render(<SalesOverviewPage />);
    expect(screen.getByText("Good morning")).toBeInTheDocument();
    expect(screen.queryByText(/Alex/)).not.toBeInTheDocument();
  });

  it("moves to the afternoon greeting and the next day's date without a reload", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 11, 59));
    render(<SalesOverviewPage />);
    expect(screen.getByText("Good morning, Alex")).toBeInTheDocument();
    expect(screen.getByText("my deals 7")).toBeInTheDocument();
    expect(screen.getByText("my calls 7")).toBeInTheDocument();
    act(() => {
      vi.setSystemTime(new Date(2026, 11, 7, 12, 1));
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText("Good afternoon, Alex")).toBeInTheDocument();
    act(() => {
      vi.setSystemTime(new Date(2026, 11, 8, 0, 5));
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText("Tuesday 8 December 2026")).toBeInTheDocument();
    // The sections move to the new day with the header.
    expect(screen.getByText("my deals 8")).toBeInTheDocument();
    expect(screen.getByText("my calls 8")).toBeInTheDocument();
  });

  it("refreshes when the tab becomes visible again", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 9, 0));
    render(<SalesOverviewPage />);
    act(() => {
      vi.setSystemTime(new Date(2026, 11, 7, 18, 0));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(screen.getByText("Good evening, Alex")).toBeInTheDocument();
  });

  it("shows the person's deals and calls under the greeting", () => {
    render(<SalesOverviewPage />);
    expect(screen.getByText(/^my deals \d+$/)).toBeInTheDocument();
    expect(screen.getByText(/^my calls \d+$/)).toBeInTheDocument();
  });

  it("switches between the person's deals, their region and everyone, keeping the calls to the first", () => {
    render(<SalesOverviewPage />);
    fireEvent.click(screen.getByRole("button", { name: "My region" }));
    expect(screen.getByText(/^region deals \d+$/)).toBeInTheDocument();
    expect(screen.queryByText(/^my deals \d+$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^my calls \d+$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^my quotes \d+$/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Global" }));
    expect(screen.getByText(/^global deals \d+$/)).toBeInTheDocument();
    expect(screen.getByText("approval flow")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "My deals" }));
    expect(screen.getByText(/^my calls \d+$/)).toBeInTheDocument();
    expect(screen.getByText(/^my quotes \d+$/)).toBeInTheDocument();
  });
});
