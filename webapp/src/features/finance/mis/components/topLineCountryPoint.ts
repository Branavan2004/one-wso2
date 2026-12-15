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


import { COUNTRY_CENTROIDS } from "./topLineCountryCentroids";
import { resolveCountryName } from "./topLineCountryNames";

/** The [longitude, latitude] a country plots at, or null when it cannot be placed: callers report the nulls rather than drop them. */
export const resolveCountryPoint = (country: unknown): readonly [number, number] | null => {
  const atlasName = resolveCountryName(country);
  return atlasName ? COUNTRY_CENTROIDS[atlasName] : null;
};
