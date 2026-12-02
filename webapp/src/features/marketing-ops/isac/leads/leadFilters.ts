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

// The Leads screen's filters live in the URL, so a shared link, a refresh or the
// back button rebuilds the same list (docs/conventions.md, "Deep links rebuild the
// whole screen from the URL"). The URL names are ISAC's own, so a link copied from
// ISAC's Leads page means the same thing here.

export const LEADS_PAGE_SIZE = 50;

export const LEADS_PATH = "/marketing-ops/isac/leads";

/** A lead's page. `listSearch` is the Leads list's query string it was opened
 * from, carried as `?back=` so the page's back link returns to the same list. */
export function leadPath(leadId: number, listSearch = ""): string {
  const base = `${LEADS_PATH}/${leadId}`;
  return listSearch ? `${base}?${new URLSearchParams({ back: listSearch })}` : base;
}

/** The Leads list to go back to from a lead page, given its `back` parameter.
 * The value is read as Leads filters and written again, so only real filters
 * survive; anything else in it is dropped rather than followed. */
export function backToLeads(back: string | null): string {
  if (!back) return LEADS_PATH;
  const qs = writeLeadFilters(readLeadFilters(new URLSearchParams(back))).toString();
  return qs ? `${LEADS_PATH}?${qs}` : LEADS_PATH;
}

export interface LeadFilters {
  search: string;
  stage: string;
  enrichment: string;
  region: string;
  country: string;
  state: string;
  source: string;
  createdFrom: string;
  createdTo: string;
  page: number;
}

// Filter field → its name in the URL.
const URL_KEY: Record<Exclude<keyof LeadFilters, "page">, string> = {
  search: "q",
  stage: "stage",
  enrichment: "enrichment",
  region: "region",
  country: "country",
  state: "state",
  source: "source",
  createdFrom: "from",
  createdTo: "to",
};

export type LeadFilterKey = keyof typeof URL_KEY;

export function readLeadFilters(sp: URLSearchParams): LeadFilters {
  const page = Number(sp.get("page"));
  const read = (k: LeadFilterKey) => (sp.get(URL_KEY[k]) ?? "").trim();
  return {
    search: read("search"),
    stage: read("stage"),
    enrichment: read("enrichment"),
    region: read("region"),
    country: read("country"),
    state: read("state"),
    source: read("source"),
    createdFrom: read("createdFrom"),
    createdTo: read("createdTo"),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** The URL for a set of filters: empty values and page 1 are left out. */
export function writeLeadFilters(f: LeadFilters): URLSearchParams {
  const sp = new URLSearchParams();
  for (const k of Object.keys(URL_KEY) as LeadFilterKey[]) {
    if (f[k]) sp.set(URL_KEY[k], f[k]);
  }
  if (f.page > 1) sp.set("page", String(f.page));
  return sp;
}

export function hasAnyLeadFilter(f: LeadFilters): boolean {
  return (Object.keys(URL_KEY) as LeadFilterKey[]).some((k) => Boolean(f[k]));
}

// The segment filters every lead endpoint shares, in ISAC's API names.
function segmentParams(f: LeadFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.enrichment) p.set("enrichment_filter", f.enrichment);
  if (f.region) p.set("region", f.region);
  if (f.country) p.set("country", f.country);
  if (f.state) p.set("state", f.state);
  if (f.source) p.set("source", f.source);
  if (f.createdFrom) p.set("created_from", f.createdFrom);
  if (f.createdTo) p.set("created_to", f.createdTo);
  return p;
}

/** GET /lead-enrichment/status: one page, with every filter. */
export function leadListParams(f: LeadFilters): URLSearchParams {
  const p = segmentParams(f);
  if (f.search) p.set("search", f.search);
  if (f.stage) p.set("stage", f.stage);
  p.set("page", String(f.page));
  p.set("page_size", String(LEADS_PAGE_SIZE));
  return p;
}

/** GET /lead-enrichment/funnel: without stage (the funnel IS the per-stage split)
 * and without search (a name lookup must not rescale the funnel). */
export function leadFunnelParams(f: LeadFilters): URLSearchParams {
  return segmentParams(f);
}

/** GET /lead-enrichment/export: every filter, no paging. */
export function leadExportParams(f: LeadFilters, format: "isac" | "linkedin"): URLSearchParams {
  const p = segmentParams(f);
  if (f.search) p.set("search", f.search);
  if (f.stage) p.set("stage", f.stage);
  p.set("format", format);
  return p;
}
