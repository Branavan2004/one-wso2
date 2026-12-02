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

import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import type { IsacLeadRow } from "../api/isacTypes";
import IsacLeadsPage from "./LeadsPage";

vi.mock("../components/IsacShell", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));

const ROW: IsacLeadRow = {
  id: 1,
  email: "ada@example.com",
  first_name: "Ada",
  last_name: "Lovelace",
  job_title: "CTO",
  seniority: null,
  company_id: null,
  raw_company_name: "Acme",
  lead_stage: "mql",
  lead_type: null,
  enrichment_status: "enriched",
  country: "Germany",
  state: null,
  city: "BERLIN",
  region: "Europe",
};

function query<T>(data: T | undefined, extra: Record<string, unknown> = {}) {
  return { data, isPending: false, isError: false, isFetching: false, error: null, refetch: vi.fn(), ...extra };
}
function mutation() {
  return { mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false, error: null, data: undefined };
}

const state = vi.hoisted(() => ({ leads: {} as unknown, listParams: [] as string[] }));
vi.mock("../api/useIsac", () => ({
  useIsacLeads: (params: URLSearchParams) => {
    state.listParams.push(params.toString());
    return state.leads;
  },
  useIsacLeadFunnel: () => query([{ stage: "mql", label: "MQL", count: 4 }]),
  useIsacLeadFacets: () => query({ regions: ["Europe"], sources: [] }),
  useIsacRegionMap: () => query({ Europe: ["Germany"] }),
  useIsacSubdivisions: () => query({}),
  useIsacBulkRun: () => query(undefined),
  useStartIsacBulkEnrich: mutation,
  useIsacLeadPreview: mutation,
  useApplyIsacLeadEnrichment: mutation,
  fetchIsacLeadExport: vi.fn(),
}));

function UrlProbe() {
  const loc = useLocation();
  return <div data-testid="url">{loc.search}</div>;
}

function renderPage(url = "/marketing-ops/isac/leads") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <IsacLeadsPage />
      <UrlProbe />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  state.leads = query({ items: [ROW], total: 1 });
  state.listParams = [];
});

describe("ISAC Leads", () => {
  it("lists the leads with their stage and location", () => {
    renderPage();
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText("Berlin, Germany")).toBeInTheDocument();
    expect(screen.getAllByText("MQL").length).toBeGreaterThan(0);
  });

  it("links each lead to its page, carrying the list's filters back", () => {
    renderPage("/marketing-ops/isac/leads?stage=mql&page=2");
    expect(screen.getByRole("link", { name: "Ada Lovelace" })).toHaveAttribute(
      "href",
      "/marketing-ops/isac/leads/1?back=stage%3Dmql%26page%3D2",
    );
  });

  it("rebuilds the list from the URL", () => {
    renderPage("/marketing-ops/isac/leads?stage=mql&region=Europe&page=2");
    const last = new URLSearchParams(state.listParams.at(-1));
    expect(last.get("stage")).toBe("mql");
    expect(last.get("region")).toBe("Europe");
    expect(last.get("page")).toBe("2");
  });

  it("reports a failed request instead of showing an empty list", () => {
    state.leads = query(undefined, { isError: true, error: new Error("Failed to fetch") });
    renderPage();
    expect(screen.getByText(/Couldn't load leads/)).toBeInTheDocument();
    expect(screen.queryByText("No leads match.")).not.toBeInTheDocument();
  });

  it("filters by a funnel stage, back to page 1, and clears it on a second click", async () => {
    renderPage("/marketing-ops/isac/leads?page=3");
    const card = screen.getByRole("button", { name: "MQL: 4 leads" });
    await userEvent.click(card);
    expect(screen.getByTestId("url")).toHaveTextContent("?stage=mql");
    await userEvent.click(card);
    expect(screen.getByTestId("url")).toHaveTextContent(/^$/);
  });

  it("doesn't bring an old selection back when returning to an earlier filter", async () => {
    renderPage();
    const leadBox = () => screen.getByRole("checkbox", { name: "Select Ada Lovelace" });
    await userEvent.click(leadBox());
    expect(leadBox()).toBeChecked();
    const card = screen.getByRole("button", { name: "MQL: 4 leads" });
    await userEvent.click(card); // to stage=mql
    await userEvent.click(card); // and back
    expect(leadBox()).not.toBeChecked();
  });

  it("holds selection while the previous list's rows are shown as the next one loads", () => {
    state.leads = query({ items: [ROW], total: 1 }, { isPlaceholderData: true, isFetching: true });
    renderPage();
    expect(screen.getByRole("checkbox", { name: "Select Ada Lovelace" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Select every lead on this page" })).toBeDisabled();
  });

  it("moves a page past the end back to the last real page", async () => {
    state.leads = query({ items: [], total: 1 }, { isSuccess: true });
    renderPage("/marketing-ops/isac/leads?stage=mql&page=99");
    expect(await screen.findByTestId("url")).toHaveTextContent(/^\?stage=mql$/);
  });

  it("leaves a valid page alone", () => {
    state.leads = query({ items: [ROW], total: 120 }, { isSuccess: true });
    renderPage("/marketing-ops/isac/leads?page=2");
    expect(screen.getByTestId("url")).toHaveTextContent("?page=2");
  });

  it("asks before a bulk enrichment, which spends provider credits", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Ada Lovelace" }));
    await userEvent.click(screen.getByRole("button", { name: "Enrich selected" }));
    expect(screen.getByText("Enrich 1 lead?")).toBeInTheDocument();
  });
});
