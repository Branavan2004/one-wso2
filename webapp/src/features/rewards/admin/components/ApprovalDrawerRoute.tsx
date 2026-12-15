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

import type { JSX } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { openedFromList } from "@features/rewards/util/claimView";
import { rewardsAdminPaths, type ApprovalsTab } from "../rewardsAdminItems";
import { approvalFiltersCodec } from "../util/approvalsView";
import ApprovalDrawer from "./ApprovalDrawer";

interface ApprovalDrawerRouteProps {
  /** The Approvals tab whose route this is, which is the list the drawer closes back to. */
  readonly tab: ApprovalsTab;
}

/**
 * The `:claimNo` route under each Approvals tab: the approval drawer, opened by the address and closed back to the
 * tab's list. The address the backend's email links to (`/people-ops/rewards/approvals/{claimNo}`) is this route
 * under My Approvals.
 *
 * Closing must leave Back going out of Approvals, as in My Claims. A claim opened from the list (its link carries
 * `fromList` in the router state) was pushed on top of the list's own entry, so closing steps back onto that
 * entry, which already holds the list's filters. A claim opened by its address (an email link, a link pasted into
 * a new tab) has no list entry under it, and neither has one whose filters were changed while it was open (that
 * replaces the entry and drops the state), so closing replaces its entry with the tab's list. That keeps only the
 * filters the list knows, written out again by their codec: what is not a slug is dropped. Decided by Me has no
 * filters, so it keeps none.
 *
 * Keyed by the claim number, so going from one claim to another (Back, Forward) starts a drawer with nothing left
 * over from the last.
 */
export default function ApprovalDrawerRoute({ tab }: ApprovalDrawerRouteProps): JSX.Element {
  const { claimNo = "" } = useParams();
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const close = () => {
    if (openedFromList(state)) {
      void navigate(-1);
      return;
    }
    const filters = tab === "decided" ? "" : approvalFiltersCodec.serialize(approvalFiltersCodec.parse(search));
    void navigate(`${rewardsAdminPaths.approvalsTab(tab)}${filters ? `?${filters}` : ""}`, { replace: true });
  };
  return <ApprovalDrawer key={claimNo} claimNo={claimNo} onClose={close} />;
}
