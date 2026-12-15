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

import { CheckIcon, ClockIcon, MinusIcon, XIcon, type LucideIcon } from "@wso2/oxygen-ui-icons-react";
import type { RewardsClaimStatus } from "../api/rewardsTypes";

/** A state's colour. "neutral" is the one with no accent: a withdrawn claim. */
export type StatusTone = "warning" | "success" | "error" | "neutral";

/** Each state's colour. The chip and the drawer's box take theirs from here, so the two cannot disagree. */
export const STATUS_TONE: Readonly<Record<RewardsClaimStatus, StatusTone>> = {
  WAITING: "warning",
  APPROVED: "success",
  REJECTED: "error",
  WITHDRAWN: "neutral",
};

/** Each state's mark. It differs as well as the colour, so colour is never the only signal. */
export const STATUS_ICON: Readonly<Record<RewardsClaimStatus, LucideIcon>> = {
  WAITING: ClockIcon,
  APPROVED: CheckIcon,
  REJECTED: XIcon,
  WITHDRAWN: MinusIcon,
};
