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


import { useMemo, useState } from "react";
import { useMisAppConfigs } from "../api/useMisAppConfigs";
import type { TopLineSnapshot } from "../api/useTopLineSnapshots";
import { subRegionsByRegion } from "./topLineBucketsTable";

// The Region and Sub Region menus the Deal Size and Customer Buckets tabs share.

export const GLOBAL_REGION = "Global";
export const ALL_SUB_REGIONS = "All";

export const plainOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

/**
 * A book narrowed to one sub region holds only that one, so which sub regions a
 * region has is learned from books fetched without a Sub Region, and kept while a
 * narrowed one is showing. Until one lands the menu falls back to the app-wide list.
 */
export function useRegionMenus(input: {
  snapshots: readonly TopLineSnapshot[];
  isLoading: boolean;
  region: string;
  subRegion: string;
}): { regionOptions: string[]; subRegionOptions: string[] } {
  const { snapshots, isLoading, region, subRegion } = input;
  const { options } = useMisAppConfigs();

  const learned = useMemo(
    () =>
      isLoading || subRegion !== ALL_SUB_REGIONS
        ? null
        : subRegionsByRegion(snapshots.flatMap((snapshot) => (snapshot.accounts ? [snapshot.accounts] : []))),
    [isLoading, snapshots, subRegion],
  );
  const learnedKey = learned ? JSON.stringify([...learned]) : null;
  const [seen, setSeen] = useState<{ key: string | null; byRegion: Map<string, string[]> }>({
    key: null,
    byRegion: new Map(),
  });
  if (learned && learnedKey !== seen.key) setSeen({ key: learnedKey, byRegion: learned });

  const regionOptions = useMemo(() => [GLOBAL_REGION, ...options.salesRegions], [options.salesRegions]);
  const subRegionOptions = useMemo(() => {
    const forRegion = region === GLOBAL_REGION ? options.subRegions : (seen.byRegion.get(region) ?? options.subRegions);
    return [ALL_SUB_REGIONS, ...forRegion];
  }, [options.subRegions, region, seen.byRegion]);

  return { regionOptions, subRegionOptions };
}
