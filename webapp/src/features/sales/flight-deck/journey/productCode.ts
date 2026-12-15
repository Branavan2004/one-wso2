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


/**
 * The address for a product name: lowercased, "&" read as "and", every other run of characters outside a to z and 0 to 9
 * turned into one dash, dashes trimmed from the ends, cut to 40 characters. Returns "" when the result is not 2 to 40
 * lowercase letters, digits or dashes starting with a letter.
 */
export function productCodeFrom(name: string): string {
  const code = name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return /^[a-z][a-z0-9-]{1,39}$/.test(code) ? code : "";
}
