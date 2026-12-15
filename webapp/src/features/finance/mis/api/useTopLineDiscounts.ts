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
import { arrayIn } from "./misResponseArray";
import { useColumnQueries } from "./useColumnQueries";
import { misArrServiceUrls } from "@config/apiConfig";
import {
  buildDiscountSummaryPayload,
  type DiscountFilters,
  type DiscountPeriod,
  type DiscountYearRow,
} from "../components/topLineDiscounts";

// The one `POST /opportunities/discount-summary` Discounts Provided reads. The service
// groups by placement year, so one request covers every period, and a change of filter
// is a new body and so a new cache entry. A 403 or a 404 is the service's answer (the
// tab is off, or the reader is outside its role list), so it is a failure with a
// retry, never an empty table: no figures would read as no discounts.

export interface TopLineDiscountsState {
  /** Absent while loading, and absent for good if the request failed. */
  rows?: DiscountYearRow[];
  isLoading: boolean;
  isError: boolean;
  errorMessage: string;
  retry: () => void;
}

/** `enabled` is false for a reader who may not see Discounts Provided, so its endpoint is never asked. */
export function useTopLineDiscounts(
  periods: readonly DiscountPeriod[],
  filters: DiscountFilters,
  enabled = true,
): TopLineDiscountsState {
  const { opportunityType, recurring, salesChannel, region } = filters;
  const bodies = useMemo(
    () => [buildDiscountSummaryPayload(periods, { opportunityType, recurring, salesChannel, region })],
    [periods, opportunityType, recurring, salesChannel, region],
  );

  const state = useColumnQueries({
    name: "top-line-discounts",
    url: misArrServiceUrls.discountSummary,
    bodies,
    parse: arrayIn<DiscountYearRow>,
    enabled,
  });

  return {
    rows: state.isError ? undefined : state.columns[0]?.data,
    isLoading: state.isLoading,
    isError: state.isError,
    errorMessage: state.errorMessage,
    retry: state.retry,
  };
}
