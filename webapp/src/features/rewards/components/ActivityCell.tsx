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
import { Typography } from "@wso2/oxygen-ui";
import type { RewardsClaimActivity } from "../api/rewardsTypes";
import { activityPath } from "../util/claimView";

interface ActivityCellProps {
  readonly activity: RewardsClaimActivity;
  /** The hackathon name as typed; null for other activities. */
  readonly eventName: string | null;
}

/**
 * What an Activity cell holds in a claims list: the activity's name, under it where it sits ("Learning ›
 * Certifications"), and under that the hackathon's name when the claim has one. Text from the backend, shown as text.
 */
export default function ActivityCell({ activity, eventName }: ActivityCellProps): JSX.Element {
  return (
    <>
      <Typography variant="body2" sx={{ fontWeight: 500 }}>
        {activity.name}
      </Typography>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
        {activityPath(activity)}
      </Typography>
      {eventName ? (
        <Typography variant="caption" color="text.secondary" component="div">
          {eventName}
        </Typography>
      ) : null}
    </>
  );
}
