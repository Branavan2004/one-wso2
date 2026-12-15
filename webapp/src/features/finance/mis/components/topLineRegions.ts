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

import { safeNumber } from "../util/misTopLineFigures";

// ARR and customer count by sales region for one book of accounts, for the
// Treemaps tab.
//
// Both measures come from ONE list of accounts, so a treemap's cells partition
// its header total exactly and the two columns describe the same accounts.

export interface TopLineRegionAccount {
  salesRegions?: string | null;
  arrGrandTotal?: number | null;
}

export interface RegionCell {
  region: string;
  value: number;
  /** Percent of the measure's total. */
  share: number;
}

export interface RegionMeasure {
  total: number;
  /** Largest first, with nothing in it that contributes zero. */
  regions: RegionCell[];
}

export interface RegionSummary {
  arr: RegionMeasure;
  customers: RegionMeasure;
}

export const UNSPECIFIED_REGION = "Unspecified";

// The accounts query COALESCEs a missing region to "N/A".
const regionOf = (account: TopLineRegionAccount): string => {
  const raw = String(account.salesRegions ?? "").trim();
  return !raw || raw.toUpperCase() === "N/A" ? UNSPECIFIED_REGION : raw;
};

function measureOf(entries: { region: string; value: number }[]): RegionMeasure {
  const regions = entries.filter((entry) => entry.value > 0).sort((a, b) => b.value - a.value);
  const total = regions.reduce((sum, entry) => sum + entry.value, 0);
  return {
    total,
    regions: regions.map((entry) => ({ ...entry, share: total > 0 ? (entry.value / total) * 100 : 0 })),
  };
}

/**
 * Whatever regions the data holds are what render: the taxonomy is not
 * hard-coded, so a period that predates a region split shows the regions it
 * used. A region-less account lands in "Unspecified" instead of being dropped.
 */
export function summarizeRegions(accounts: readonly TopLineRegionAccount[]): RegionSummary {
  const byRegion = new Map<string, { arr: number; customers: number }>();
  for (const account of accounts) {
    const region = regionOf(account);
    const entry = byRegion.get(region) ?? { arr: 0, customers: 0 };
    entry.arr += safeNumber(account.arrGrandTotal);
    entry.customers += 1;
    byRegion.set(region, entry);
  }
  const entries = [...byRegion].map(([region, figures]) => ({ region, ...figures }));
  return {
    arr: measureOf(entries.map(({ region, arr }) => ({ region, value: arr }))),
    customers: measureOf(entries.map(({ region, customers }) => ({ region, value: customers }))),
  };
}
