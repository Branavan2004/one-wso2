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

import type { QuoteView } from "@features/sales/cado2/quotes/api/quoteTypes";

/**
 * D189, D198 (temporary): whether a quote of this many years, starting on this day
 * (YYYY-MM-DD), is held from Salesforce. Only while the backend holds multi-year quotes
 * (multiYearSyncOff), and only a deal that starts before its cutoff (multiYearSyncFrom);
 * without a cutoff, or before the start date is chosen, every multi-year quote is held,
 * as the backend decides.
 */
export function multiYearSyncHeld(
  quote: Pick<QuoteView, "multiYearSyncOff" | "multiYearSyncFrom"> | null | undefined,
  yearCount: number | null | undefined,
  startDate: string | null | undefined,
): boolean {
  if (!quote?.multiYearSyncOff || (yearCount ?? 1) <= 1) return false;
  const from = quote.multiYearSyncFrom;
  if (!from || !startDate) return true;
  return startDate < from;
}
