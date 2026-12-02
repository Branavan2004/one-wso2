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

// Region → country → state drill-down for the ISAC filter bars, ported from ISAC's
// own frontend (utils/geo.ts) with only the helpers the hosted screens use.
//
// The maps come from ISAC (GET /countries/region-map and /countries/subdivisions),
// so the options narrow by exactly the lists the server filters by. The rule is
// "narrow, don't block": with no region picked every country is offered; once one
// is picked, only its countries are.

import type { IsacGeoMap } from "../api/isacTypes";

function keyOf(map: IsacGeoMap, name: string): string | undefined {
  const wanted = name.trim().toLowerCase();
  return Object.keys(map).find((k) => k.toLowerCase() === wanted);
}

/** Every member of the given keys (regions or countries), deduped and sorted. */
function membersOf(map: IsacGeoMap | undefined, keys: string[]): string[] {
  if (!map) return [];
  const out = new Set<string>();
  for (const k of keys) {
    const key = keyOf(map, k);
    for (const v of key ? map[key] : []) out.add(v);
  }
  return Array.from(out).sort();
}

/** Every country in the region map. */
export function allCountries(regionMap: IsacGeoMap | undefined): string[] {
  return membersOf(regionMap, Object.keys(regionMap ?? {}));
}

/** Countries to offer for a picked region: its members, or every country when none is picked
 * or the region is unknown (a legacy value like "EMEA" must not empty the dropdown). */
export function countryOptions(regionMap: IsacGeoMap | undefined, region: string): string[] {
  const inRegion = region ? membersOf(regionMap, [region]) : [];
  return inRegion.length ? inRegion : allCountries(regionMap);
}

/** True when the country belongs to the region, or no (known) region is picked. */
export function countryInRegion(
  regionMap: IsacGeoMap | undefined,
  region: string,
  country: string,
): boolean {
  const members = region ? membersOf(regionMap, [region]) : [];
  if (!members.length) return true;
  const wanted = country.trim().toLowerCase();
  return members.some((c) => c.toLowerCase() === wanted);
}

/** State options: the picked country's states, else those of every country in the
 * picked region (North America → US states and Canadian provinces), else none. */
export function stateOptions(
  subdivisions: IsacGeoMap | undefined,
  regionMap: IsacGeoMap | undefined,
  region: string,
  country: string,
): string[] {
  const countries = country ? [country] : region ? membersOf(regionMap, [region]) : [];
  return membersOf(subdivisions, countries);
}
