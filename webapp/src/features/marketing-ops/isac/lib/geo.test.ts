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
import { allCountries, countryInRegion, countryOptions, stateOptions } from "./geo";

const REGIONS = {
  "North America": ["United States", "Canada"],
  Europe: ["Germany", "France"],
};
const STATES = {
  "United States": ["California", "Texas"],
  Canada: ["Ontario"],
};

describe("countryOptions", () => {
  it("offers every country, sorted, when no region is picked", () => {
    expect(countryOptions(REGIONS, "")).toEqual(["Canada", "France", "Germany", "United States"]);
  });

  it("narrows to the picked region, whatever its case", () => {
    expect(countryOptions(REGIONS, "north america")).toEqual(["Canada", "United States"]);
  });

  it("falls back to every country for an unknown region instead of emptying the list", () => {
    expect(countryOptions(REGIONS, "EMEA")).toEqual(allCountries(REGIONS));
  });

  it("is empty until the map has loaded", () => {
    expect(countryOptions(undefined, "Europe")).toEqual([]);
  });
});

describe("countryInRegion", () => {
  it("accepts any country when no region is picked", () => {
    expect(countryInRegion(REGIONS, "", "Germany")).toBe(true);
  });

  it("rejects a country outside the picked region", () => {
    expect(countryInRegion(REGIONS, "Europe", "Canada")).toBe(false);
    expect(countryInRegion(REGIONS, "Europe", "germany")).toBe(true);
  });
});

describe("stateOptions", () => {
  it("offers the picked country's states", () => {
    expect(stateOptions(STATES, REGIONS, "", "Canada")).toEqual(["Ontario"]);
  });

  it("offers the states of every country in the picked region", () => {
    expect(stateOptions(STATES, REGIONS, "North America", "")).toEqual(["California", "Ontario", "Texas"]);
  });

  it("offers none for a country without a state list, or with nothing picked", () => {
    expect(stateOptions(STATES, REGIONS, "", "Germany")).toEqual([]);
    expect(stateOptions(STATES, REGIONS, "", "")).toEqual([]);
  });
});
