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
import type { QuoteListItem } from "../../cado2/quotes/api/quoteTypes";
import { expiringQuotes, quotesNeedingAction, summariseQuotes } from "./quoteOverview";

const NOW = new Date(2026, 11, 7, 10, 0);
const quote = (id: number, extra: Partial<QuoteListItem> = {}): QuoteListItem =>
  ({ id, status: "DRAFT", expiryDate: null, tcv: "100.00", ...extra }) as QuoteListItem;

const quotes = [
  quote(1),
  quote(2, { status: "SUBMITTED", expiryDate: "2026-12-20" }),
  quote(3, { status: "RETURNED" }),
  quote(4, { status: "APPROVED", expiryDate: "2026-12-08" }),
  quote(5, { status: "CLOSED", expiryDate: "2026-12-10" }),
  quote(6, { status: "RETURNED", expiryDate: "2026-12-09" }),
  quote(7, { status: "APPROVED", expiryDate: "2027-02-01" }),
  quote(8, { status: "SUBMITTED", expiryDate: "2026-12-06" }),
];

describe("expiringQuotes", () => {
  it("keeps live quotes expiring from today to 30 days ahead, soonest first", () => {
    expect(expiringQuotes(quotes, NOW).map((q) => q.id)).toEqual([4, 6, 2]);
  });
});

describe("expiringQuotes across time zones", () => {
  it("counts days in UTC, as the quote lifecycle does", () => {
    // 02:00 on 8 December in Colombo is still 7 December in UTC, so a quote expiring on the 7th has not lapsed.
    const early = new Date("2026-12-07T20:30:00Z");
    expect(expiringQuotes([quote(1, { status: "APPROVED", expiryDate: "2026-12-07" })], early).map((q) => q.id)).toEqual([1]);
    const next = new Date("2026-12-08T00:30:00Z");
    expect(expiringQuotes([quote(1, { status: "APPROVED", expiryDate: "2026-12-07" })], next)).toEqual([]);
  });
});

describe("summariseQuotes", () => {
  it("counts drafts, quotes in approval, returned quotes and expiring quotes", () => {
    expect(summariseQuotes(quotes, NOW)).toEqual({ drafts: 1, inApproval: 2, returned: 2, expiringSoon: 3 });
  });
});

describe("quotesNeedingAction", () => {
  it("lists returned quotes first, then expiring ones, each once", () => {
    expect(quotesNeedingAction(quotes, NOW).map((q) => q.id)).toEqual([3, 6, 4, 2]);
  });
});
