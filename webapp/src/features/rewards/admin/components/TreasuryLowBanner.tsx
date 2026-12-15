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
import { Link as RouterLink } from "react-router";
import { Alert, Button } from "@wso2/oxygen-ui";
import { useRewardsUserInfo } from "@features/rewards/api/useRewardsUserInfo";
import { rewardsAdminAccess } from "../api/rewardsAdminAccess";
import { useTreasury } from "../api/usePayments";
import { rewardsAdminPaths } from "../rewardsAdminItems";
import { TREASURY_MISMATCH_TEXT, treasuryBannerText, treasuryLevel } from "../util/treasuryView";

/**
 * A warning at the top of Approvals for People Operations when the treasury is running low or is not Rewards' own
 * wallet, either of which leaves approved claims unpaid. It points to Payments, which has the balance and the Retry.
 * Only People Operations is asked for the treasury, so a named approver or a House organizer asks nothing, and sees
 * nothing. A treasury that cannot be read, that could not be checked (payments wait, and lift by themselves), or
 * that is fine, shows nothing: the balance, and what holds payments back, is on Payments.
 */
export default function TreasuryLowBanner(): JSX.Element | null {
  const me = useRewardsUserInfo();
  const isPeopleOps = rewardsAdminAccess(me.data).isPeopleOps;
  // An answer cached from an earlier read is still returned when it is not asked for, so the role gates it too.
  const { data } = useTreasury(isPeopleOps);
  if (!isPeopleOps || !data) return null;

  const level = treasuryLevel(data);
  if (level !== "low" && level !== "mismatch") return null;
  return (
    <Alert
      severity={level === "mismatch" ? "error" : "warning"}
      role="status"
      action={
        <Button component={RouterLink} to={rewardsAdminPaths.payments} color="inherit" size="small">
          See Payments
        </Button>
      }
    >
      {level === "mismatch" ? TREASURY_MISMATCH_TEXT : treasuryBannerText(data)}
    </Alert>
  );
}
