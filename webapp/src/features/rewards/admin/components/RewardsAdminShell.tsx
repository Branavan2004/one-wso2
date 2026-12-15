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
import { Outlet } from "react-router";
import { Alert, Box } from "@wso2/oxygen-ui";
import { PageTitle } from "@components/perspective-landing/PerspectiveLanding";
import { useRewardsUserInfo } from "@features/rewards/api/useRewardsUserInfo";
import { rewardsAdminAccess } from "../api/rewardsAdminAccess";
import { rewardsAdminScreensFor } from "../api/useRewardsAdminGate";

const NAME = "Rewards";

/** What someone sees where there is no admin screen for them: who the screens are for, and who grants access. */
export function RewardsAdminNotice(): JSX.Element {
  return (
    <Box>
      <PageTitle label={NAME} />
      <Alert severity="info" sx={{ mt: 1.5, maxWidth: 620 }}>
        These screens are for people who approve Rewards claims and for People Operations. They open once a claim
        names you as its approver. For other access, ask People Operations.
      </Alert>
    </Box>
  );
}

/**
 * The frame every admin route renders in. It sits inside RewardsShell, which
 * has already resolved access (configured, checked, inside WSO2), so it adds
 * only the admin step:
 *
 *   no admin screen -> says who the screens are for, and who grants access.
 *   some screen     -> the page. Each leaf checks its own need (RewardsAdminRequires).
 */
export default function RewardsAdminShell(): JSX.Element {
  // Opening the section, and coming back to its window, ask again: someone a claim is routed to becomes a named
  // approver in the middle of a session, and would keep this notice (and no rail row) until a reload otherwise.
  const me = useRewardsUserInfo(true, { refresh: true });

  if (rewardsAdminScreensFor(rewardsAdminAccess(me.data)).length === 0) return <RewardsAdminNotice />;

  return <Outlet />;
}
