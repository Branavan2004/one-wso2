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

import type { TrailDetails } from "@features/security/grc/modules/audit/api/useGetTrail";

/** Normalizes the trail `details` field, which may arrive as an object or a
 *  JSON string depending on how the store round-trips the JSON column. */
export function readDetails(d: TrailDetails | string | null | undefined): TrailDetails {
  if (!d) return {};
  if (typeof d === "string") {
    try {
      const parsed = JSON.parse(d) as unknown;
      return typeof parsed === "object" && parsed !== null ? (parsed as TrailDetails) : {};
    } catch {
      return {};
    }
  }
  return d;
}
