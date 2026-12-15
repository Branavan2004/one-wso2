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

import type { QuoteListItem } from "../../cado2/quotes/api/quoteTypes";
import { expiryFor } from "../../cado2/quotes/form/draftForm";

/** How far ahead an expiry date counts as "expiring soon". */
export const QUOTE_EXPIRY_DAYS = 30;

export interface QuotesOverview {
  drafts: number;
  /** Submitted and waiting for approvers. */
  inApproval: number;
  /** Sent back for changes. */
  returned: number;
  expiringSoon: number;
}

const live = (quote: QuoteListItem) => quote.status !== "CLOSED" && quote.status !== "RECALLED";
const expiryDay = (quote: QuoteListItem) => quote.expiryDate?.slice(0, 10) ?? null;

/** Quotes (not closed or recalled) that expire from today to `QUOTE_EXPIRY_DAYS` ahead, soonest first. */
export function expiringQuotes(quotes: readonly QuoteListItem[], now: Date): QuoteListItem[] {
  // Quote expiry dates are UTC days, as the quote lifecycle counts them.
  const today = expiryFor(now, 0);
  const last = expiryFor(now, QUOTE_EXPIRY_DAYS);
  return quotes
    .filter((quote) => {
      const day = expiryDay(quote);
      return live(quote) && day !== null && day >= today && day <= last;
    })
    .sort((a, b) => (expiryDay(a) as string).localeCompare(expiryDay(b) as string) || a.id - b.id);
}

export function summariseQuotes(quotes: readonly QuoteListItem[], now: Date): QuotesOverview {
  const count = (status: QuoteListItem["status"]) => quotes.filter((quote) => quote.status === status).length;
  return {
    drafts: count("DRAFT"),
    inApproval: count("SUBMITTED"),
    returned: count("RETURNED"),
    expiringSoon: expiringQuotes(quotes, now).length,
  };
}

/** Quotes that wait on the owner: returned ones first, then those about to expire. */
export function quotesNeedingAction(quotes: readonly QuoteListItem[], now: Date): QuoteListItem[] {
  const returned = quotes.filter((quote) => quote.status === "RETURNED");
  const ids = new Set(returned.map((quote) => quote.id));
  return [...returned, ...expiringQuotes(quotes, now).filter((quote) => !ids.has(quote.id))];
}
