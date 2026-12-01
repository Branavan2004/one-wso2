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
import type { IsacGeoMap } from "../api/isacTypes";
import LeadFilterBar from "./LeadFilterBar";
import { readLeadFilters } from "./leadFilters";

const REGIONS: IsacGeoMap = { "North America": ["United States", "Canada"], Europe: ["Germany"] };

function pickRegion(regionMap: IsacGeoMap | undefined, region: string) {
  const onChange = vi.fn();
  render(
    <LeadFilterBar
      filters={readLeadFilters(new URLSearchParams("country=Germany"))}
      facets={{ regions: ["North America", "Europe"], sources: [] }}
      regionMap={regionMap}
      subdivisions={{}}
      onChange={onChange}
      onClear={() => {}}
      canExport
      exporting={false}
      onExport={() => {}}
    />,
  );
  return { onChange, open: async () => {
    await userEvent.click(screen.getByRole("combobox", { name: "Region" }));
    await userEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: region }));
  } };
}

describe("LeadFilterBar's region change", () => {
  it("drops a country outside the picked region", async () => {
    const { onChange, open } = pickRegion(REGIONS, "North America");
    await open();
    expect(onChange).toHaveBeenCalledWith({ region: "North America", country: "", state: "" });
  });

  it("keeps a country inside the picked region", async () => {
    const { onChange, open } = pickRegion(REGIONS, "Europe");
    await open();
    expect(onChange).toHaveBeenCalledWith({ region: "Europe", country: "Germany", state: "" });
  });

  it("drops the country while the region map hasn't loaded, as membership is unknown", async () => {
    const { onChange, open } = pickRegion(undefined, "North America");
    await open();
    expect(onChange).toHaveBeenCalledWith({ region: "North America", country: "", state: "" });
  });
});
