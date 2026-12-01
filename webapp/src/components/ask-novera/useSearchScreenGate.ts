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
import { isEngagementAppBackendConfigured } from "@config/apiConfig";
import { ENGAGEMENT_ITEM_IDS } from "@constants/engagementApps";
import { useEngagementUserInfo } from "@features/finance/engagement-app/api/useEngagementUserInfo";
import { engagementCanSee } from "@features/finance/engagement-app/api/useEngagementRailGate";
import { engagementAccess } from "@features/finance/engagement-app/model/engagementAccess";
import type { ScreenGate } from "./appSearch";

/**
 * The search's view of the screens whose app decides access in its own backend, as the rail does: the Engagement
 * App's rows follow its /user-info (legacy Allocations and Travel privileges), not `requires`. Asked only while
 * there is something to search (`enabled`); until it answers, those rows stay out, as in the rail.
 */
export function useSearchScreenGate(enabled: boolean): ScreenGate {
  const configured = isEngagementAppBackendConfigured();
  const active = enabled && configured;
  const info = useEngagementUserInfo(active);
  const data = active && !info.isError ? info.data : undefined;
  return useMemo<ScreenGate>(() => {
    const access = engagementAccess(data);
    return (id) => (configured && ENGAGEMENT_ITEM_IDS.has(id) ? Boolean(data) && engagementCanSee(id, access) : undefined);
  }, [configured, data]);
}
