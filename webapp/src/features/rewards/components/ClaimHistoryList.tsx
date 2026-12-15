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
import { Box, Typography } from "@wso2/oxygen-ui";
import type { RewardsClaimEvent } from "../api/rewardsTypes";
import { formatInstant } from "../util/civilDate";
import { eventLabel } from "../util/claimView";
import DrawerSection from "./DrawerSection";

interface ClaimHistoryListProps {
  readonly events: readonly RewardsClaimEvent[];
}

/** What happened to the claim, in the order it happened, as an ordered list. Nothing is shown when nothing did. */
export default function ClaimHistoryList({ events }: ClaimHistoryListProps): JSX.Element | null {
  if (events.length === 0) return null;
  return (
    <DrawerSection title="History">
      <Box
        component="ol"
        // `listStyle: none` makes Safari drop the list role, so it is given.
        role="list"
        sx={{ m: 0, p: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 1.5 }}
      >
        {events.map((event, i) => (
          <Box component="li" key={`${event.at}-${i}`} sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
            <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>
              {eventLabel(event)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {formatInstant(event.at)}
            </Typography>
          </Box>
        ))}
      </Box>
    </DrawerSection>
  );
}
