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


import type { MisCivilDate } from "../util/misPacificTime";
import { safeNumber } from "../util/misTopLineFigures";
import { topLinePeriods, type TopLinePeriod } from "../util/misTopLinePeriods";
import { resolveCountryName } from "./topLineCountryNames";
import type { GeoAccount } from "./topLineGeoAccount";

// Customer Geo Spread: how many countries earn ARR, split by whether a country
// sells direct, through partners, or both. Ported from the MIS app's
// `customerGeoSpreadApi.js`. Every field it needs is already on an account, so a
// country's ARR and the channels it sells through come from one book per period.

export const SALES_MODEL = {
  DIRECT_ONLY: "directOnly",
  MIXED: "mixed",
  PARTNER_ONLY: "partnerOnly",
} as const;

export type SalesModel = (typeof SALES_MODEL)[keyof typeof SALES_MODEL];

/** Column order and headings, as the source sheet lays them out. */
export const SALES_MODEL_COLUMNS: readonly { key: SalesModel; label: string }[] = [
  { key: SALES_MODEL.DIRECT_ONLY, label: "100% Direct sales" },
  { key: SALES_MODEL.MIXED, label: "Direct Sales + Partner sales" },
  { key: SALES_MODEL.PARTNER_ONLY, label: "100% Partner sales" },
];

export type { GeoAccount };

export interface GeoCountry {
  country: string;
  arr: number;
  directArr: number;
  partnerArr: number;
  directAccounts: number;
  partnerAccounts: number;
  accounts: number;
  model: SalesModel;
}

export interface GeoModelFigure {
  countries: number;
  arr: number;
  /** Percent of global ARR. */
  share: number;
}

export interface GeoSpreadSummary {
  /** Largest ARR first. */
  countries: GeoCountry[];
  byModel: Record<SalesModel, GeoModelFigure>;
  total: { countries: number; arr: number };
  /** ARR of accounts with no billing country: in none of the countries above, nor in the total. */
  noCountryArr: number;
}

/** The two periods this view compares, newest first. */
export const geoSpreadPeriods = (today?: MisCivilDate): TopLinePeriod[] => topLinePeriods(1, today);

// The accounts query fills a missing billing country with this, so it arrives as a value rather than as empty.
const MISSING_COUNTRY = "N/A";

const compactUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatCompactUsd = (value: number): string => compactUsd.format(value);

const shortCompactUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

/** `$900`, `$2M`, `$2.5M`: the digits are pinned, so the figure reads the same on every JS engine. */
export const formatShortCompactUsd = (value: number): string => shortCompactUsd.format(value);

/**
 * Rolls accounts up into countries, classifies each by the channels it earns
 * through, and totals the classes.
 *
 * A country sells direct (or through partners) when it earns ARR that way. An
 * account with no ARR would otherwise decide a country's class on its own, so it is
 * only consulted for a country that earns nothing at all. The three classes are
 * exhaustive by construction: anything not exclusively one channel falls in the
 * middle, so the country counts always add up to the total.
 */
export function summarizeGeoSpread(accounts: readonly GeoAccount[]): GeoSpreadSummary {
  const byCountry = new Map<string, Omit<GeoCountry, "model">>();
  let noCountryArr = 0;

  for (const account of accounts) {
    const rawCountry = String(account.billingCountry ?? "").trim();
    if (!rawCountry || rawCountry.toUpperCase() === MISSING_COUNTRY) {
      noCountryArr += safeNumber(account.arrGrandTotal);
      continue;
    }
    // Salesforce sends free text ("USA", "United States"); grouping by the atlas name makes spelling variants one country.
    const country = resolveCountryName(rawCountry) ?? rawCountry;

    let entry = byCountry.get(country);
    if (!entry) {
      entry = { country, arr: 0, directArr: 0, partnerArr: 0, directAccounts: 0, partnerAccounts: 0, accounts: 0 };
      byCountry.set(country, entry);
    }
    const arr = safeNumber(account.arrGrandTotal);
    entry.arr += arr;
    entry.accounts += 1;
    if (String(account.partnerType ?? "").trim().toLowerCase() === "channel") {
      entry.partnerArr += arr;
      entry.partnerAccounts += 1;
    } else {
      entry.directArr += arr;
      entry.directAccounts += 1;
    }
  }

  const countries = [...byCountry.values()]
    .map((entry): GeoCountry => {
      const earnsNothing = entry.arr <= 0;
      const sellsDirect = earnsNothing ? entry.directAccounts > 0 : entry.directArr > 0;
      const sellsPartner = earnsNothing ? entry.partnerAccounts > 0 : entry.partnerArr > 0;
      let model: SalesModel = SALES_MODEL.MIXED;
      if (sellsDirect && !sellsPartner) model = SALES_MODEL.DIRECT_ONLY;
      else if (sellsPartner && !sellsDirect) model = SALES_MODEL.PARTNER_ONLY;
      return { ...entry, model };
    })
    .sort((a, b) => b.arr - a.arr);

  const total = { countries: countries.length, arr: countries.reduce((sum, entry) => sum + entry.arr, 0) };

  const byModel = {} as Record<SalesModel, GeoModelFigure>;
  for (const { key } of SALES_MODEL_COLUMNS) {
    const inModel = countries.filter((entry) => entry.model === key);
    const arr = inModel.reduce((sum, entry) => sum + entry.arr, 0);
    byModel[key] = { countries: inModel.length, arr, share: total.arr > 0 ? (arr / total.arr) * 100 : 0 };
  }

  return { countries, byModel, total, noCountryArr };
}
