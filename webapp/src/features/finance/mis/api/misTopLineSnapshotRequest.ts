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

// The body of the `POST /accounts` call that reads one book of accounts as at one
// day, for Top Line Analysis. The body is the query key, so "no filter" is
// written one way however it was spelled: two tabs asking for the same book then
// share one request.

import { formatCivilDate, type MisCivilDate } from "../util/misPacificTime";

/** The cut a Top Line tab narrows a book by. Absent or "all" means not narrowed. */
export interface TopLineCut {
  partnerType?: string;
  region?: string;
  subRegion?: string;
}

export interface TopLineSnapshotRequest {
  arrType: "Total ARR";
  endDate: string;
  partnerType?: string;
  salesRegions?: string[];
  subRegions?: string[];
}

const UNFILTERED = new Set(["all", "global"]);

const chosen = (value: string | undefined): string | undefined =>
  !value || UNFILTERED.has(value.toLowerCase()) ? undefined : value;

export function topLineSnapshotRequest(asOf: MisCivilDate, cut: TopLineCut = {}): TopLineSnapshotRequest {
  const partnerType = chosen(cut.partnerType);
  const region = chosen(cut.region);
  const subRegion = chosen(cut.subRegion);
  return {
    arrType: "Total ARR",
    endDate: formatCivilDate(asOf).replace(/\//g, "-"),
    ...(partnerType ? { partnerType } : {}),
    ...(region ? { salesRegions: [region] } : {}),
    ...(subRegion ? { subRegions: [subRegion] } : {}),
  };
}
