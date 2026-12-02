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
import {
  backToLeads,
  hasAnyLeadFilter,
  leadExportParams,
  leadFunnelParams,
  leadListParams,
  leadPath,
  readLeadFilters,
  writeLeadFilters,
} from "./leadFilters";

const URL = "q=acme&stage=mql&enrichment=none&region=Europe&country=Germany&source=Web&from=2026-01-01&to=2026-02-01&page=3";

describe("the Leads URL", () => {
  it("rebuilds the filters from a shared link, using ISAC's own names", () => {
    const f = readLeadFilters(new URLSearchParams(URL));
    expect(f).toEqual({
      search: "acme",
      stage: "mql",
      enrichment: "none",
      region: "Europe",
      country: "Germany",
      state: "",
      source: "Web",
      createdFrom: "2026-01-01",
      createdTo: "2026-02-01",
      page: 3,
    });
    expect(writeLeadFilters(f).toString()).toBe(URL);
  });

  it("leaves empty filters and page 1 out of the URL", () => {
    const f = readLeadFilters(new URLSearchParams("stage=sql&page=1"));
    expect(writeLeadFilters(f).toString()).toBe("stage=sql");
  });

  it("treats a missing or nonsense page as page 1", () => {
    expect(readLeadFilters(new URLSearchParams("page=abc")).page).toBe(1);
    expect(readLeadFilters(new URLSearchParams("page=-2")).page).toBe(1);
  });

  it("knows when any filter is set", () => {
    expect(hasAnyLeadFilter(readLeadFilters(new URLSearchParams("page=2")))).toBe(false);
    expect(hasAnyLeadFilter(readLeadFilters(new URLSearchParams("source=Web")))).toBe(true);
  });
});

describe("the ISAC API parameters", () => {
  const f = readLeadFilters(new URLSearchParams(URL));

  it("sends every filter and the page to the list", () => {
    const p = leadListParams(f);
    expect(p.get("search")).toBe("acme");
    expect(p.get("stage")).toBe("mql");
    expect(p.get("enrichment_filter")).toBe("none");
    expect(p.get("created_from")).toBe("2026-01-01");
    expect(p.get("page")).toBe("3");
    expect(p.get("page_size")).toBe("50");
  });

  it("leaves stage and search out of the funnel, so they don't rescale it", () => {
    const p = leadFunnelParams(f);
    expect(p.has("stage")).toBe(false);
    expect(p.has("search")).toBe(false);
    expect(p.get("region")).toBe("Europe");
  });

  it("exports every match, not one page", () => {
    const p = leadExportParams(f, "linkedin");
    expect(p.get("format")).toBe("linkedin");
    expect(p.has("page")).toBe(false);
    expect(p.get("stage")).toBe("mql");
  });
});

describe("the link between the list and a lead page", () => {
  it("carries the list's filters to the lead page", () => {
    expect(leadPath(7)).toBe("/marketing-ops/isac/leads/7");
    expect(leadPath(7, "stage=sql&page=2")).toBe("/marketing-ops/isac/leads/7?back=stage%3Dsql%26page%3D2");
  });

  it("goes back to the same list, keeping only real filters", () => {
    expect(backToLeads("stage=sql&page=2")).toBe("/marketing-ops/isac/leads?stage=sql&page=2");
    expect(backToLeads("stage=sql&evil=1")).toBe("/marketing-ops/isac/leads?stage=sql");
    expect(backToLeads(null)).toBe("/marketing-ops/isac/leads");
    expect(backToLeads("//evil.example")).toBe("/marketing-ops/isac/leads");
  });
});
