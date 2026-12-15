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
import { render, screen } from "@testing-library/react";
import TopLineRegionTreemap from "./TopLineRegionTreemap";

// Recharts sizes itself from its parent and jsdom gives every element a zero box,
// so a real `ResponsiveContainer` draws nothing and every assertion about a cell
// would pass against an empty SVG. A fixed box lets the real Treemap draw.
vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <actual.ResponsiveContainer width={560} height={300}>
        {children as never}
      </actual.ResponsiveContainer>
    ),
  };
});

const usd = (value: number) => `$${value}`;

const regions = [
  { region: "EU", value: 500, share: 50 },
  { region: "NA", value: 400, share: 40 },
  { region: "APAC", value: 100, share: 10 },
];

describe("TopLineRegionTreemap", () => {
  it("heads the treemap with the group total it was given", () => {
    render(<TopLineRegionTreemap title="WSO2 Group ARR $1000 (2025 FY)" regions={regions} formatValue={usd} />);
    expect(screen.getByText("WSO2 Group ARR $1000 (2025 FY)")).toBeInTheDocument();
  });

  it("gives every region a cell with its share and value in a tooltip", () => {
    const { container } = render(
      <TopLineRegionTreemap title="t" regions={regions} formatValue={usd} />,
    );
    // Recharts adds a title of its own to the chart; only the cells' carry a " · ".
    const tooltips = [...container.querySelectorAll("title")]
      .map((node) => node.textContent)
      .filter((text) => text?.includes(" · "));
    expect(tooltips).toEqual(["EU · 50% · $500", "NA · 40% · $400", "APAC · 10% · $100"]);
  });

  it("labels a cell only where the label fits, and leaves a narrow one to its tooltip", () => {
    const skewed = [
      { region: "EU", value: 990, share: 99 },
      { region: "Unspecified", value: 10, share: 1 },
    ];
    const { container } = render(<TopLineRegionTreemap title="t" regions={skewed} formatValue={usd} />);
    const labels = [...container.querySelectorAll("text")].map((node) => node.textContent);
    expect(labels.some((text) => text?.includes("EU (99%)"))).toBe(true);
    expect(labels.some((text) => text?.includes("Unspecified"))).toBe(false);
    const tooltips = [...container.querySelectorAll("title")].map((node) => node.textContent);
    expect(tooltips).toContain("Unspecified · 1% · $10");
  });

  it("describes the whole treemap to assistive technology", () => {
    render(<TopLineRegionTreemap title="Group ARR" regions={regions} formatValue={usd} />);
    expect(
      screen.getByRole("img", { name: "Group ARR. EU 50 percent, $500. NA 40 percent, $400. APAC 10 percent, $100" }),
    ).toBeInTheDocument();
  });

  it("says so, rather than drawing nothing, when a period has nothing to break down", () => {
    render(<TopLineRegionTreemap title="t" regions={[]} formatValue={usd} />);
    expect(screen.getByText("Nothing to break down for this period.")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
