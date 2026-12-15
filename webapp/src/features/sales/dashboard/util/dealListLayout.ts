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

import type { DealShow } from "./overviewDeals";

/** Where the Overview links to the full deal list. */
export const OPPORTUNITIES_PATH = "/sales/deals";

/** What Opportunities is opened with: whose deals, which region or owner, and which slice. */
export interface OpportunitiesFilter {
  scope?: "mine" | "all";
  region?: string | null;
  owner?: string | null;
  show?: DealShow | null;
}

/** The deal list, filtered as the Overview number or row that links to it was counted. */
export function opportunitiesPath({ scope, region, owner, show }: OpportunitiesFilter = {}): string {
  const params = new URLSearchParams();
  if (scope) params.set("scope", scope);
  if (region) params.set("region", region);
  if (owner) params.set("owner", owner);
  if (show) params.set("show", show);
  const query = params.toString();
  return query ? `${OPPORTUNITIES_PATH}?${query}` : OPPORTUNITIES_PATH;
}

/** Layout of a list of deals on the Overview. */
export const dealListSx = { listStyle: "none", p: 0, m: 0, display: "flex", flexDirection: "column", gap: 1.5 } as const;
