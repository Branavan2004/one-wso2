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

import { useMemo } from "react";
import { misArrServiceUrls } from "@config/apiConfig";
import type { MisCivilDate } from "../util/misPacificTime";
import type { DealSizeAccount } from "../components/topLineDealSize";
import type { GeoAccount } from "../components/topLineGeoAccount";
import type { TopLineRegionAccount } from "../components/topLineRegions";
import { topLineSnapshotRequest, type TopLineCut } from "./misTopLineSnapshotRequest";
import { arrayIn } from "./misResponseArray";
import { useColumnQueries } from "./useColumnQueries";

// The books of accounts Top Line Analysis reads: one `POST /accounts` per day and
// cut, kept five minutes and shared by every tab that asks for the same book.
//
// `useColumnQueries` already is that cache. Its key is the user plus the body, so
// two tabs on one book make one request, a book is never served to another
// signed-in user, and each day settles on its own: a failed day blanks only
// itself. The body spells "no filter" one way, so "all" and "" share a book.

/**
 * What a Top Line tab reads off an account: the union of the fields every tab uses, declared
 * beside the helper that reads them. `employeeCount` is a string on the wire.
 */
export type TopLineAccount = TopLineRegionAccount &
  DealSizeAccount &
  GeoAccount & {
    naicsIndustry?: string | null;
    subRegion?: string | null;
  };

export interface TopLineSnapshotPeriod {
  label: string;
  asOf: MisCivilDate;
}

export interface TopLineSnapshot {
  label: string;
  /** Absent while loading, and absent for good if this day failed. */
  accounts?: TopLineAccount[];
  isError: boolean;
}

export interface TopLineSnapshotsState {
  snapshots: TopLineSnapshot[];
  isLoading: boolean;
  /** Every day failed, or the signed-in user could not be identified. */
  isError: boolean;
  errorMessage: string;
  /** Asks again for the days that failed, and only those. */
  retry: () => void;
}

export function useTopLineSnapshots(
  periods: readonly TopLineSnapshotPeriod[],
  cut: TopLineCut = {},
): TopLineSnapshotsState {
  const { partnerType, region, subRegion } = cut;
  const bodies = useMemo(
    () => periods.map((period) => topLineSnapshotRequest(period.asOf, { partnerType, region, subRegion })),
    [periods, partnerType, region, subRegion],
  );
  const labels = useMemo(() => periods.map((period) => period.label), [periods]);

  const state = useColumnQueries({
    name: "top-line-accounts",
    url: misArrServiceUrls.accounts,
    bodies,
    labels,
    parse: arrayIn<TopLineAccount>,
  });

  const snapshots = useMemo(() => {
    // An unidentified user has no columns at all. Every day is then reported failed,
    // so a tab shows its unavailable notice rather than empty tables that read as
    // "no ARR".
    if (state.isError && state.columns.length === 0) return labels.map((label) => ({ label, isError: true }));
    // A day that failed after an earlier success keeps its stale data in the query
    // cache; the contract is that a failed day carries no accounts.
    return state.columns.map(({ label, data, isError }) => ({ label, accounts: isError ? undefined : data, isError }));
  }, [state.columns, state.isError, labels]);

  return {
    snapshots,
    isLoading: state.isLoading,
    isError: state.isError,
    errorMessage: state.errorMessage,
    retry: state.retry,
  };
}
