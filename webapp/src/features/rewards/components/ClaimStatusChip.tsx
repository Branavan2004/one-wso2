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
import { alpha, Chip } from "@wso2/oxygen-ui";
import type { RewardsClaimStatus } from "../api/rewardsTypes";
import { statusLabel } from "../util/claimView";
import { STATUS_ICON, STATUS_TONE } from "./claimStatusLook";

const ICON_SIZE = 14;

/**
 * A claim's state as a mark and a word: Waiting, Approved, Rejected or Withdrawn. Outlined with a 10% tint of its
 * own colour, as status labels are across One WSO2: a filled accent would fail contrast.
 */
export default function ClaimStatusChip({ status }: { readonly status: RewardsClaimStatus }): JSX.Element {
  const tone = STATUS_TONE[status];
  const Icon = STATUS_ICON[status];
  return (
    <Chip
      size="small"
      variant="outlined"
      color={tone === "neutral" ? "default" : tone}
      icon={<Icon size={ICON_SIZE} aria-hidden="true" />}
      label={statusLabel(status)}
      sx={(theme) => ({
        bgcolor: tone === "neutral" ? theme.palette.action.hover : alpha(theme.palette[tone].main, 0.1),
      })}
    />
  );
}
