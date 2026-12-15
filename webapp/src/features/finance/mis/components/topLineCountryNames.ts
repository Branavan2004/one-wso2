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


import { ATLAS_COUNTRY_NAMES } from "./topLineAtlasNames";

// Salesforce sends a country as free text; the atlas names countries the way
// Natural Earth does ("Dominican Rep.", "Bosnia and Herz.", "United States of
// America"). This resolves one to the other so a country can be placed on the map,
// and reports the ones it cannot: an unplaceable country is shown rather than
// dropped, since its ARR is real either way.

/** Lowercase, unaccented, punctuation-free, single-spaced, no leading "the". */
const normalize = (name: unknown): string =>
  String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[.,'’`]/g, "")
    .replace(/&/g, " and ")
    .replace(/[-_/()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^the\s+/, "");

/** Natural Earth's abbreviations, so its own names also match written-out ones. */
const ABBREVIATIONS: Record<string, string> = {
  rep: "republic",
  dem: "democratic",
  is: "islands",
  i: "island",
  ter: "territory",
  st: "saint",
  n: "north",
  s: "south",
  w: "west",
  e: "east",
  eq: "equatorial",
  fr: "french",
  br: "british",
  herz: "herzegovina",
  barb: "barbuda",
  gren: "grenadines",
  geo: "georgia",
  vin: "vincent",
};

const expand = (normalized: string): string =>
  normalized
    .split(" ")
    .map((word) => ABBREVIATIONS[word] || word)
    .join(" ");

/**
 * Names a CRM is likely to send that the atlas spells differently. Keys are
 * normalized; add a row here when the view reports a country it cannot place.
 */
const ALIASES: Record<string, string> = {
  "united states": "United States of America",
  usa: "United States of America",
  us: "United States of America",
  "united states of america usa": "United States of America",
  uk: "United Kingdom",
  "great britain": "United Kingdom",
  "united kingdom of great britain and northern ireland": "United Kingdom",
  england: "United Kingdom",
  scotland: "United Kingdom",
  wales: "United Kingdom",
  "northern ireland": "United Kingdom",
  uae: "United Arab Emirates",
  "russian federation": "Russia",
  "viet nam": "Vietnam",
  "czech republic": "Czechia",
  "slovak republic": "Slovakia",
  "korea republic of": "South Korea",
  "republic of korea": "South Korea",
  "korea south": "South Korea",
  "korea democratic peoples republic of": "North Korea",
  "ivory coast": "Côte d'Ivoire",
  "cote divoire": "Côte d'Ivoire",
  "cote d ivoire": "Côte d'Ivoire",
  "cape verde": "Cabo Verde",
  "east timor": "Timor-Leste",
  swaziland: "eSwatini",
  burma: "Myanmar",
  "north macedonia": "Macedonia",
  "republic of north macedonia": "Macedonia",
  turkiye: "Turkey",
  "lao peoples democratic republic": "Laos",
  "syrian arab republic": "Syria",
  "iran islamic republic of": "Iran",
  "republic of moldova": "Moldova",
  "moldova republic of": "Moldova",
  "tanzania united republic of": "Tanzania",
  "united republic of tanzania": "Tanzania",
  "bolivia plurinational state of": "Bolivia",
  "venezuela bolivarian republic of": "Venezuela",
  "state of palestine": "Palestine",
  "palestinian territory": "Palestine",
  "holy see": "Vatican",
  "vatican city": "Vatican",
  "congo democratic republic of the": "Dem. Rep. Congo",
  "democratic republic of the congo": "Dem. Rep. Congo",
  "congo kinshasa": "Dem. Rep. Congo",
  "congo brazzaville": "Congo",
  "republic of the congo": "Congo",
  "hong kong sar": "Hong Kong",
  "hong kong sar china": "Hong Kong",
  "macao": "Macao",
  "macau": "Macao",
  "brunei darussalam": "Brunei",
  "trinidad and tobago": "Trinidad and Tobago",
  "myanmar burma": "Myanmar",
  "netherlands the": "Netherlands",
  holland: "Netherlands",
  "republic of ireland": "Ireland",
  "south georgia and the south sandwich islands": "S. Geo. and the Is.",
  "saint vincent and the grenadines": "St. Vin. and Gren.",
  "united states minor outlying islands": "United States of America",
};

const ATLAS_NAMES: ReadonlySet<string> = new Set(ATLAS_COUNTRY_NAMES);

/** Every atlas name reachable by its own spelling and its expanded spelling. */
const INDEX = (() => {
  const index = new Map<string, string>();
  ATLAS_COUNTRY_NAMES.forEach((atlasName) => {
    const normalized = normalize(atlasName);
    index.set(normalized, atlasName);
    const expanded = expand(normalized);
    if (!index.has(expanded)) index.set(expanded, atlasName);
  });
  return index;
})();

/** The atlas name a country resolves to, or null when nothing matches. */
export const resolveCountryName = (country: unknown): string | null => {
  const normalized = normalize(country);
  if (!normalized) return null;

  const aliased = ALIASES[normalized];
  if (aliased && ATLAS_NAMES.has(aliased)) return aliased;

  return (
    INDEX.get(normalized) || INDEX.get(expand(normalized)) || null
  );
};
