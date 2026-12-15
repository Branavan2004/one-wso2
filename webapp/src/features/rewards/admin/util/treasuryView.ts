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

import type { RewardsTreasury } from "@features/rewards/api/rewardsTypes";
import { balanceLabel } from "@features/rewards/util/wallets";

/**
 * What the treasury needs from People Operations, most pressing first: `mismatch` (the wallet reported is not the
 * one Rewards pays from, so no payment goes out), `low` (it can't cover much more), `paused` (the guard could not
 * check the wallet, which holds payments back too, and no balance is reported), `unreadable` (no balance is
 * reported, and nothing is known to be wrong) or `ok`.
 */
export type TreasuryLevel = "mismatch" | "low" | "paused" | "unreadable" | "ok";

/**
 * The level of a treasury answer. The mismatch is first because it says no balance is to be trusted; a balance that
 * is reported is the news whatever the guard last found (the backend reports one only while the wallet is the
 * pinned one), so the guard's `error` and `unknown` matter only when there is no balance to show. Then `error`
 * pauses payments until the guard can check again, which it does by itself, so it is said, while `unknown` is only
 * not yet known.
 */
export function treasuryLevel(treasury: RewardsTreasury): TreasuryLevel {
  if (treasury.pinState === "mismatch") return "mismatch";
  if (treasury.low) return "low";
  if (treasury.balance !== null) return "ok";
  return treasury.pinState === "error" ? "paused" : "unreadable";
}

/** What to tell People Operations when the wallet is not the one Rewards pays from. One wording, in two places. */
export const TREASURY_MISMATCH_TEXT =
  "The treasury wallet doesn't match Rewards' setup, so payments are on hold. Ask the Rewards team to check it.";

/** What to tell People Operations when the guard could not check the wallet: payments wait, and nobody need act. */
export const TREASURY_PAUSED_TEXT =
  "Couldn't check the treasury wallet, so payments are on hold. They're tried again by themselves.";

/** The Payments page's warning for a low treasury: the balance, the level it fell below, and what follows. */
export function treasuryCardText({ balance, lowBalanceThreshold }: RewardsTreasury): string {
  if (balance === null) return "The treasury is running low.";
  return (
    `The treasury is running low: ${balanceLabel(balance)} left, below the warning level of ` +
    `${balanceLabel(String(lowBalanceThreshold))}. Payments fail once it can't cover them.`
  );
}

/** The warning on Approvals for a low treasury: shorter, since the Payments page it points to says the rest. */
export function treasuryBannerText({ balance }: RewardsTreasury): string {
  return balance === null
    ? "The Rewards treasury is running low."
    : `The Rewards treasury is running low: ${balanceLabel(balance)} left.`;
}
