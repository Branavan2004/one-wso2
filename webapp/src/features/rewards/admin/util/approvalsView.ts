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

import type { UrlViewCodec } from "@hooks/useUrlViewState";
import type { RewardsApprovalEmployee, RewardsCatalog, RewardsClaimApprover } from "@features/rewards/api/rewardsTypes";
import { activitiesIn, claimableCategories, isCatalogSlug } from "@features/rewards/util/catalogView";
import type { ApprovalFilters } from "../api/useApprovals";

/**
 * The approval lists' filters, as their address holds them: `?category=learning&activity=external-certification`.
 * Anything that is not a slug is dropped. Whether a slug names something in the catalog is decided against the
 * catalog, by resolveApprovalFilters.
 */
export const approvalFiltersCodec: UrlViewCodec<ApprovalFilters> = {
  parse(search) {
    const params = new URLSearchParams(search);
    const category = params.get("category");
    const activity = params.get("activity");
    return {
      ...(isCatalogSlug(category) && { categoryId: category }),
      ...(isCatalogSlug(activity) && { activityId: activity }),
    };
  },
  serialize(filters) {
    const params = new URLSearchParams();
    if (filters.categoryId) params.set("category", filters.categoryId);
    if (filters.activityId) params.set("activity", filters.activityId);
    return params.toString();
  },
};

/**
 * The filters the catalog offers, out of what an address asked for. What the catalog does not offer reads as
 * "All", in the select and in the request alike, so the screen never filters by something it does not show:
 * with no catalog (loading or failed) nothing is asked for; a category with nothing claimable in it (retired, or
 * automatic only) drops with its activity; an activity outside the chosen category, or, with no category, outside
 * every claimable one, is dropped.
 *
 * @param catalog - M1's catalog, or undefined while it is not loaded
 * @param filters - The filters as the address parsed them
 */
export function resolveApprovalFilters(catalog: RewardsCatalog | undefined, filters: ApprovalFilters): ApprovalFilters {
  if (!catalog) return {};
  const categories = claimableCategories(catalog);
  const category = filters.categoryId ? categories.find((c) => c.id === filters.categoryId) : undefined;
  if (filters.categoryId && !category) return {};
  const inScope = category ? [category] : categories;
  const activityKnown = activitiesIn(inScope).some((a) => a.id === filters.activityId);
  return {
    ...(category && { categoryId: category.id }),
    ...(filters.activityId && activityKnown && { activityId: filters.activityId }),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How long a claim has waited since it was sent, in whole 24-hour periods: "Under a day", "1 day", "5 days".
 * A clock behind the server's reads as under a day, never as a negative one.
 *
 * @param sentAt - When the claim was sent to its approver (an instant)
 * @param now - The present moment
 */
export function waitingLabel(sentAt: string, now: Date): string {
  const days = Math.floor((now.getTime() - Date.parse(sentAt)) / DAY_MS);
  if (!(days >= 1)) return "Under a day";
  return days === 1 ? "1 day" : `${days} days`;
}

const PEOPLE_OPS = "People Operations";

/**
 * Who the claim was sent to, as a People Operations reader sees it. A lead or organizer is named when the claim
 * recorded the name; a House names its organizers when HR gave the House a name. Nothing here is an email.
 */
export function routedToLabel(approver: RewardsClaimApprover): string {
  switch (approver.kind) {
    case "LEAD":
      return approver.name ? `${approver.name} (lead)` : "The employee's lead";
    case "ORGANIZER":
      return approver.name ? `${approver.name} (organizer)` : "The organizer";
    case "HOUSE_OR_PEOPLE_OPS":
      return `${approver.house || "House"} organizers or ${PEOPLE_OPS}`;
    case "PEOPLE_OPS":
      return PEOPLE_OPS;
  }
}

/** The claimant as the list names them: their name, or their email when their token gave none. */
export function employeeLabel(employee: RewardsApprovalEmployee): string {
  return employee.name?.trim() || employee.email;
}
