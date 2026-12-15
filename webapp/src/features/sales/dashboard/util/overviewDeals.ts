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

import type { DealSummary } from "../../meddpicc/types";

/** How far ahead a close date counts as "closing soon". */
export const CLOSING_SOON_DAYS = 30;
/** How many deals a list on the Overview shows before pointing to Opportunities. */
export const OVERVIEW_LIST_LIMIT = 5;

export interface DealsOverview {
  /** Deals not closed. */
  open: number;
  /** Open deals with at least one flag. */
  needingAttention: number;
  /** Open deals with MEDDPICC proposals waiting for a decision. */
  withProposals: number;
  /** Open deals whose close date falls from today to `CLOSING_SOON_DAYS` days ahead. */
  closingSoon: number;
}

/** A local date as `YYYY-MM-DD`, the form Salesforce close dates are in. */
export function isoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** `YYYY-MM-DD` for the day `days` after `from`, in local time. */
export function isoDateAfter(from: Date, days: number): string {
  return isoDate(new Date(from.getFullYear(), from.getMonth(), from.getDate() + days));
}

const isOpen = (deal: DealSummary) => !deal.isClosed;
const flagCount = (deal: DealSummary) => deal.flags?.length ?? 0;
const closeDay = (deal: DealSummary) => deal.closeDate?.slice(0, 10) ?? null;

/** Open deals closing from today to `CLOSING_SOON_DAYS` ahead, soonest first. */
export function closingSoonDeals(deals: DealSummary[], now: Date): DealSummary[] {
  const today = isoDate(now);
  const last = isoDateAfter(now, CLOSING_SOON_DAYS);
  return deals
    .filter((deal) => {
      const day = closeDay(deal);
      return isOpen(deal) && day !== null && day >= today && day <= last;
    })
    .sort((a, b) => (closeDay(a) as string).localeCompare(closeDay(b) as string) || a.name.localeCompare(b.name));
}

/** Open deals with a flag: most flags first, then the soonest close date, deals without one last. */
export function dealsNeedingAttention(deals: DealSummary[]): DealSummary[] {
  return deals
    .filter((deal) => isOpen(deal) && flagCount(deal) > 0)
    .sort(
      (a, b) =>
        flagCount(b) - flagCount(a) ||
        (closeDay(a) ?? "9999-12-31").localeCompare(closeDay(b) ?? "9999-12-31") ||
        a.name.localeCompare(b.name),
    );
}

/** The slices of a deal list the Overview's numbers stand for, and Opportunities can show. */
export const DEAL_SHOWS = ["attention", "proposals", "closing"] as const;
export type DealShow = (typeof DEAL_SHOWS)[number];

export function parseDealShow(value: string | null): DealShow | null {
  return DEAL_SHOWS.find((show) => show === value) ?? null;
}

/** The open deals in one slice, counted the same way as the Overview's numbers. */
export function filterDealsBy(deals: DealSummary[], show: DealShow | null, now: Date): DealSummary[] {
  switch (show) {
    case "attention":
      return dealsNeedingAttention(deals);
    case "proposals":
      return deals.filter((deal) => isOpen(deal) && deal.pendingCount > 0);
    case "closing":
      return closingSoonDeals(deals, now);
    default:
      return deals;
  }
}

/** The headline numbers for a list of deals. */
export function summariseDeals(deals: DealSummary[], now: Date): DealsOverview {
  const open = deals.filter(isOpen);
  return {
    open: open.length,
    needingAttention: dealsNeedingAttention(deals).length,
    withProposals: open.filter((deal) => deal.pendingCount > 0).length,
    closingSoon: closingSoonDeals(deals, now).length,
  };
}

/** The Sales Region most of these open deals are in (ties: first alphabetically), or null for none. */
export function mostCommonRegion(deals: DealSummary[]): string | null {
  const counts = new Map<string, number>();
  for (const deal of deals) {
    if (isOpen(deal) && deal.salesRegion) counts.set(deal.salesRegion, (counts.get(deal.salesRegion) ?? 0) + 1);
  }
  let best: string | null = null;
  for (const [region, count] of counts) {
    if (best === null || count > (counts.get(best) as number) || (count === counts.get(best) && region < best)) best = region;
  }
  return best;
}

/** One line of a breakdown table: a group of open deals (an owner, a region) and its numbers. */
export interface DealGroupRow {
  key: string;
  label: string;
  /** The owner's email or the region to filter Opportunities by; null when the group has none. */
  owner: string | null;
  region: string | null;
  open: number;
  flagged: number;
  withProposals: number;
  closingSoon: number;
  /** Open deal value per currency; currencies are never added together. */
  value: Record<string, number>;
  /** The latest call on any of the group's deals (ISO timestamp), or null. */
  lastCallAt: string | null;
}

function groupDeals(
  deals: DealSummary[],
  now: Date,
  keyOf: (deal: DealSummary) => { key: string; label: string; owner: string | null; region: string | null },
): DealGroupRow[] {
  const closing = new Set(closingSoonDeals(deals, now).map((deal) => deal.opportunityId));
  const rows = new Map<string, DealGroupRow>();
  for (const deal of deals.filter(isOpen)) {
    const { key, label, owner, region } = keyOf(deal);
    const row = rows.get(key) ?? { key, label, owner, region, open: 0, flagged: 0, withProposals: 0, closingSoon: 0, value: {}, lastCallAt: null };
    row.open += 1;
    if (flagCount(deal) > 0) row.flagged += 1;
    if (deal.pendingCount > 0) row.withProposals += 1;
    if (closing.has(deal.opportunityId)) row.closingSoon += 1;
    if (deal.amount !== null) {
      const currency = deal.currencyIsoCode ?? "";
      row.value[currency] = (row.value[currency] ?? 0) + deal.amount;
    }
    if (deal.lastCallAt && (row.lastCallAt === null || deal.lastCallAt > row.lastCallAt)) row.lastCallAt = deal.lastCallAt;
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => b.open - a.open || a.label.localeCompare(b.label));
}

/** Open deals per owner, most deals first. Deals with no owner are grouped as "No owner". */
export function dealsByOwner(deals: DealSummary[], now: Date): DealGroupRow[] {
  return groupDeals(deals, now, (deal) => ({
    // Owners without an email are told apart by name, so they do not merge into one row.
    key: deal.ownerEmail ? `email:${deal.ownerEmail.toLowerCase()}` : `name:${deal.ownerName ?? ""}`,
    label: deal.ownerName ?? deal.ownerEmail ?? "No owner",
    owner: deal.ownerEmail,
    region: null,
  }));
}

/** Open deals per Sales Region, most deals first. Deals with no region are grouped as "No region". */
export function dealsByRegion(deals: DealSummary[], now: Date): DealGroupRow[] {
  return groupDeals(deals, now, (deal) => ({
    key: deal.salesRegion ?? "",
    label: deal.salesRegion ?? "No region",
    owner: null,
    region: deal.salesRegion ?? null,
  }));
}
