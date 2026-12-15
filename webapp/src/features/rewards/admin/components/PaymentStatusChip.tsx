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
import { CheckIcon, CircleHelpIcon, ClockIcon, XIcon, type LucideIcon } from "@wso2/oxygen-ui-icons-react";
import type { RewardsPaymentStatus } from "@features/rewards/api/rewardsTypes";
import { PAYMENT_STATUS_LABELS } from "../util/paymentsView";

const ICON_SIZE = 14;

interface Look {
  readonly tone: "warning" | "error" | "success" | "default";
  readonly icon: LucideIcon;
}

/**
 * Each status's colour and mark (its word is `PAYMENT_STATUS_LABELS`, which the filter shares). The mark differs as
 * well as the colour, so colour is never the only signal.
 */
const LOOK: Readonly<Record<RewardsPaymentStatus, Look>> = {
  PENDING: { tone: "warning", icon: ClockIcon },
  FAILED: { tone: "error", icon: XIcon },
  PAID: { tone: "success", icon: CheckIcon },
};

/** What a status this screen has no look for gets: no colour of its own, and a question mark. */
const NEUTRAL: Look = { tone: "default", icon: CircleHelpIcon };

/**
 * A payment's state as a mark and a word: Pending, Failed or Paid. Outlined with a 10% tint of its own colour, as
 * the claim's status chip is: a filled accent would fail contrast. A status the backend sends that this screen does
 * not know yet (the type says the three, a newer backend may say more) is a neutral chip with its word as the
 * backend wrote it, as the employee side words a payment status added later, and never a failure of the page.
 */
export default function PaymentStatusChip({ status }: { readonly status: RewardsPaymentStatus }): JSX.Element {
  // Own members only: "toString" and "constructor" are not statuses.
  const { tone, icon: Icon } = Object.hasOwn(LOOK, status) ? LOOK[status] : NEUTRAL;
  return (
    <Chip
      size="small"
      variant="outlined"
      color={tone}
      icon={<Icon size={ICON_SIZE} aria-hidden="true" />}
      label={Object.hasOwn(PAYMENT_STATUS_LABELS, status) ? PAYMENT_STATUS_LABELS[status] : status}
      sx={tone === "default" ? undefined : (theme) => ({ bgcolor: alpha(theme.palette[tone].main, 0.1) })}
    />
  );
}
