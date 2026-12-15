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

import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import TopLineSummaryChart from "./TopLineSummaryChart";
import type { SummaryChart } from "./topLineSummary";

// A row that fell below zero is drawn as nothing and still prints its real figure, so a
// bad row cannot produce an invalid SVG dash or a negative bar width.

const bars: SummaryChart = {
  type: "bar",
  title: "Share of ARR",
  rows: [
    { label: "Up", value: 60 },
    { label: "Down", value: -20 },
  ],
};

const donut: SummaryChart = {
  type: "donut",
  title: "Where bookings went",
  rows: [
    { label: "Net", value: 80 },
    { label: "Refunded", value: -10 },
  ],
};

describe("TopLineSummaryChart with a negative row", () => {
  it("draws a negative bar as zero width and prints its figure", () => {
    const { container } = render(<TopLineSummaryChart chart={bars} accent="#2a78d6" />);
    const widths = [...container.querySelectorAll<HTMLElement>("div[class] > div[class]")]
      .map((element) => element.style.width || getComputedStyle(element).width)
      .filter((width) => width.endsWith("%"));
    expect(widths.every((width) => parseFloat(width) >= 0)).toBe(true);
    expect(screen.getByText("-20.0%")).toBeInTheDocument();
  });

  it("draws a negative slice with no length and prints its figure", () => {
    const { container } = render(<TopLineSummaryChart chart={donut} accent="#2a78d6" />);
    const dashes = [...container.querySelectorAll("circle")].map((circle) => circle.getAttribute("stroke-dasharray") ?? "");
    expect(dashes).toHaveLength(2);
    for (const dash of dashes) expect(dash.split(" ").every((part) => parseFloat(part) >= 0)).toBe(true);
    expect(screen.getByText("-10.0%")).toBeInTheDocument();
  });

  it("draws nothing when no row is above zero", () => {
    const { container } = render(<TopLineSummaryChart chart={{ ...bars, rows: [{ label: "Down", value: -5 }] }} accent="#2a78d6" />);
    expect(container).toBeEmptyDOMElement();
  });
});
