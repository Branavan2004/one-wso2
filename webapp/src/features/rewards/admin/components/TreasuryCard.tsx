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

import { useId, type JSX } from "react";
import { Alert, Box, Card, Skeleton, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import type { RewardsTreasury } from "@features/rewards/api/rewardsTypes";
import { useAskedRead } from "@features/rewards/util/useAskedRead";
import { balanceLabel, shortAddress } from "@features/rewards/util/wallets";
import { PAYMENTS_REFRESH_MS, useTreasury } from "../api/usePayments";
import { TREASURY_MISMATCH_TEXT, TREASURY_PAUSED_TEXT, treasuryCardText, treasuryLevel } from "../util/treasuryView";

/**
 * The wallet Rewards pays from and what it holds, at the head of Payments. The wallet is named by its last four
 * characters and the balance as coins, with a line when the treasury is low, is not Rewards' own wallet, could not
 * be checked (payments are on hold) or cannot be read. A read that fails blanks this card and nothing else: it has
 * its own words (the coin service's own wording for the failure speaks of wallets, which are not what is wrong here)
 * and its own Retry.
 */
export default function TreasuryCard(): JSX.Element {
  // The card is Payments' own, so the balance is read again as the payments are, while the page is shown.
  const treasury = useTreasury(true, PAYMENTS_REFRESH_MS);
  const reread = useAskedRead();
  const headingId = useId();
  const { data } = treasury;

  let body: JSX.Element;
  if (!data && treasury.isPending) {
    body = <Skeleton role="status" aria-busy="true" aria-label="Loading the treasury" variant="rounded" height={56} />;
  } else if (!data) {
    body = (
      <ErrorNotice onRetry={() => reread.ask(() => treasury.refetch())} retrying={reread.asked}>
        Couldn&apos;t read the treasury. Try again in a minute.
      </ErrorNotice>
    );
  } else {
    // A refresh that failed keeps the treasury it has, and says so above it.
    body = (
      <>
        {treasury.isError ? (
          <ErrorNotice onRetry={() => reread.ask(() => treasury.refetch())} retrying={reread.asked}>
            Couldn&apos;t refresh the treasury. Try again in a minute.
          </ErrorNotice>
        ) : null}
        <TreasuryFacts treasury={data} />
      </>
    );
  }

  return (
    <Card
      variant="outlined"
      role="region"
      aria-labelledby={headingId}
      sx={{ borderRadius: 1.5, p: 2, display: "flex", flexDirection: "column", gap: 1.5 }}
    >
      <Typography id={headingId} component="h2" variant="subtitle1" sx={{ fontWeight: 600, m: 0 }}>
        Treasury
      </Typography>
      {body}
    </Card>
  );
}

/** The treasury's wallet and balance, and the one line its level calls for. */
function TreasuryFacts({ treasury }: { readonly treasury: RewardsTreasury }): JSX.Element {
  const level = treasuryLevel(treasury);
  return (
    <>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 4, rowGap: 0.5 }}>
        <Box>
          <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>
            Balance
          </Typography>
          <Typography variant="h6" component="p" sx={{ m: 0 }}>
            {treasury.balance === null ? "Unavailable" : balanceLabel(treasury.balance)}
          </Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" component="p" sx={{ m: 0 }}>
          Wallet {shortAddress(treasury.walletAddress)}
        </Typography>
      </Box>
      {level === "mismatch" ? <Alert severity="error">{TREASURY_MISMATCH_TEXT}</Alert> : null}
      {level === "low" ? (
        <Alert severity="warning" role="status">
          {treasuryCardText(treasury)}
        </Alert>
      ) : null}
      {level === "paused" ? (
        <Alert severity="warning" role="status">
          {TREASURY_PAUSED_TEXT}
        </Alert>
      ) : null}
      {level === "unreadable" ? (
        <Alert severity="info" role="status">
          Can&apos;t read the treasury balance right now.
        </Alert>
      ) : null}
    </>
  );
}
