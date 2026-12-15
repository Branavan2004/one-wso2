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

// The caller as CadO2's backend sees them. Decides the rail and every CadO2
// route; hiding an entry is a convenience, since every endpoint re-checks.

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { authedGet } from "@api/http";
import { httpRetry } from "@api/errors";
import { cado2ServiceUrls } from "@config/apiConfig";
import { foldIdentityError } from "@hooks/useAsgardeoSub";
import { useCado2Basis } from "./cado2Basis";
import type { ApprovalRole } from "../approvals/api/approvalTypes";

/** CadO2 roles, as returned by the backend. */
export type Cado2Role = "SALES" | "ADMIN" | "INSIGHTS";

/** GET /me. */
export interface Cado2Me {
  readonly sub: string;
  readonly email: string;
  readonly roles: readonly Cado2Role[];
  /** Approval roles such as "DEAL_DESK"; an approver needs no CadO2 role. */
  readonly approverRoles: readonly string[];
  /** Sales regions the caller approves in, e.g. "NA" (D13). */
  readonly regions?: readonly string[];
  /** Deal Desk and the roles above it (D105), or the INSIGHTS role (D199), see Insights. */
  readonly canViewInsights?: boolean;
}

/**
 * `enabled` lets the rail ask only while Sales is the open perspective. Same
 * key, so the rail and the pages share one request.
 */
export function useCado2Me(enabled = true): UseQueryResult<Cado2Me, Error> {
  const { getToken, ready, key, subState, retryIdentity } = useCado2Basis();
  const query = useQuery<Cado2Me, Error>({
    queryKey: key("me"),
    queryFn: async () => authedGet<Cado2Me>(cado2ServiceUrls.me, await getToken()),
    enabled: ready && enabled,
    staleTime: 5 * 60 * 1000,
    retry: httpRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

/** What a person may open in CadO2. */
export interface Cado2Access {
  /** Starts quotes: SALES. */
  canQuote: boolean;
  /** Opens the Quotes page and works on existing quotes: SALES, or Deal Desk (D127). */
  canWorkOnQuotes: boolean;
  /** Holds the Deal Desk approval role: the Deal Desk board (D130). */
  isDealDesk: boolean;
  canApprove: boolean;
  isAdmin: boolean;
  canViewInsights: boolean;
  /**
   * Insights links to quotes' own pages (D199): SALES, Deal Desk, or a senior approver who sees
   * Insights by role (D105). Everyone else who sees Insights has it from the
   * INSIGHTS role (alone, or with Admin or a role like Legal that opens only quotes with its own
   * step), so Insights shows them the quote number and summary without a link that would fail.
   */
  canOpenQuotes: boolean;
}

/**
 * The approval roles that see Insights by role (D105), as the backend's insights.CanView. Typed
 * against ApprovalRole so a renamed role fails the type check instead of drifting silently.
 */
const INSIGHTS_APPROVER_ROLES: readonly string[] = [
  "DEAL_DESK", "REGIONAL_DIRECTOR", "AREA_GM", "CRO", "CHIEF_OF_STAFF", "CFO", "CEO",
] satisfies readonly ApprovalRole[];

export function cado2Access(me: Cado2Me | undefined): Cado2Access {
  const roles = me?.roles ?? [];
  const isAdmin = roles.includes("ADMIN");
  const canQuote = roles.includes("SALES");
  return {
    // Roles add up; ADMIN is the admin panel only and gives no quote access.
    canQuote,
    // D127: Deal Desk may change any quote, but only SALES starts one.
    canWorkOnQuotes: canQuote || (me?.approverRoles.includes("DEAL_DESK") ?? false),
    isDealDesk: me?.approverRoles.includes("DEAL_DESK") ?? false,
    canApprove: (me?.approverRoles.length ?? 0) > 0,
    isAdmin,
    canViewInsights: me?.canViewInsights === true,
    canOpenQuotes: canQuote || (me?.approverRoles.some((r) => INSIGHTS_APPROVER_ROLES.includes(r)) ?? false),
  };
}
