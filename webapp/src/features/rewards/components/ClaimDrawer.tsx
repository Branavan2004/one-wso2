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

import { useEffect, useRef, useState, type JSX, type ReactNode, type RefObject } from "react";
import { Alert, Box, Button, Typography } from "@wso2/oxygen-ui";
import { HttpError } from "@api/http";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import { useClaim } from "../api/useClaims";
import type { RewardsClaim } from "../api/rewardsTypes";
import { formatDate } from "../util/civilDate";
import {
  activityPath,
  approverLabel,
  asSentence,
  coinsGoTo,
  dayOf,
  decidedLine,
  isClaimNumber,
  notClaimNumberCopy,
  paymentLine,
  whereItStands,
} from "../util/claimView";
import { messageFor } from "../util/rewardsError";
import { shortAddress } from "../util/wallets";
import ClaimEvidenceList from "./ClaimEvidenceList";
import ClaimFacts from "./ClaimFacts";
import ClaimHistoryList from "./ClaimHistoryList";
import DrawerFrame, { DrawerLoading } from "./DrawerFrame";
import DrawerSection from "./DrawerSection";
import ReasonBox from "./ReasonBox";
import StandingBox from "./StandingBox";
import WithdrawDialog from "./WithdrawDialog";

interface ClaimDrawerProps {
  /** The claim number from the address. Anything that is not "RW-" and four or more digits is told so, unasked. */
  readonly claimNo: string;
  readonly onClose: () => void;
}

/**
 * One claim over My Claims, in a right-hand drawer: where it stands, its details, its evidence, the note and the
 * history. A waiting claim can be withdrawn, after a question. The drawer is a labelled dialog named by the
 * activity; the page's own state (its filter, its scroll) stays under it. Everything in it is text from the
 * backend, shown as text.
 */
export default function ClaimDrawer({ claimNo, onClose }: ClaimDrawerProps): JSX.Element {
  const valid = isClaimNumber(claimNo);
  // A claim number that is not one is not put in the tab: the tab says only that a claim is open.
  useDocumentTitle(valid ? `${claimNo} · Rewards` : "Claim · Rewards");
  // Asks nothing for a claim number that is not one.
  const query = useClaim(claimNo);
  const claim = query.data;
  const [confirming, setConfirming] = useState(false);
  // What the backend said when a withdrawal reached it after the claim was decided. It stays until the drawer goes.
  const [conflict, setConflict] = useState<string | null>(null);
  // Where it stands, which takes focus once a withdrawal has settled: the Withdraw button it was on is gone.
  const standingRef = useRef<HTMLDivElement>(null);
  const [focusStanding, askFocusStanding] = useState(0);
  useEffect(() => {
    if (focusStanding > 0) standingRef.current?.focus();
  }, [focusStanding]);
  const settled = () => askFocusStanding((n) => n + 1);

  let body: JSX.Element;
  if (!valid) {
    body = <Alert severity="warning">{notClaimNumberCopy(claimNo)}</Alert>;
  } else if (claim) {
    body = (
      <>
        {conflict ? (
          <Alert severity="info" onClose={() => setConflict(null)} closeText="Dismiss">
            {conflict}
          </Alert>
        ) : null}
        {query.isError ? (
          <ErrorNotice onRetry={() => void query.refetch()} retrying={query.isFetching}>
            Couldn&apos;t refresh this claim. {messageFor(query.error)}
          </ErrorNotice>
        ) : null}
        <ClaimDetails claim={claim} standingRef={standingRef} onWithdraw={() => setConfirming(true)} />
      </>
    );
  } else if (query.isPending) {
    body = <DrawerLoading />;
  } else if (query.error instanceof HttpError && query.error.status === 404) {
    // An unknown number and another person's claim are the same 404, so neither is told apart.
    body = <Alert severity="info">We couldn&apos;t find that claim.</Alert>;
  } else {
    body = (
      <ErrorNotice onRetry={() => void query.refetch()} retrying={query.isFetching}>
        Couldn&apos;t load this claim. {messageFor(query.error)}
      </ErrorNotice>
    );
  }

  return (
    <DrawerFrame
      claimNo={valid ? claimNo : null}
      status={claim?.status}
      title={claim ? claim.activity.name : "Claim details"}
      subtitle={claim ? activityPath(claim.activity) : null}
      onClose={onClose}
    >
      {body}
      {confirming ? (
        <WithdrawDialog
          claimNo={claimNo}
          onClose={() => setConfirming(false)}
          onWithdrawn={settled}
          onConflict={(message) => {
            setConflict(message);
            settled();
          }}
        />
      ) : null}
    </DrawerFrame>
  );
}

/** The claim as the drawer lays it out, once it is in. */
function ClaimDetails({
  claim,
  standingRef,
  onWithdraw,
}: {
  readonly claim: RewardsClaim;
  readonly standingRef: RefObject<HTMLDivElement | null>;
  readonly onWithdraw: () => void;
}): JSX.Element {
  return (
    <>
      <StandingBox status={claim.status} boxRef={standingRef} lines={standingLines(claim)} />
      {claim.status === "WAITING" ? (
        <Box>
          <Button variant="outlined" color="error" onClick={onWithdraw}>
            Withdraw claim
          </Button>
        </Box>
      ) : null}
      <ClaimFacts rows={factRows(claim)} />
      <ClaimEvidenceList files={claim.evidence} links={claim.links} />
      <DrawerSection title="Your note">
        <Typography variant="body2" sx={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
          {claim.note}
        </Typography>
      </DrawerSection>
      <ClaimHistoryList events={claim.history} />
    </>
  );
}

/**
 * What the box says of where the claim stands: who a waiting claim waits for; who approved a claim, when, and where
 * its coins are (on the way, or paid to which wallet and when); who rejected it, when, and why; or when the caller
 * withdrew it.
 */
function standingLines(claim: RewardsClaim): ReactNode[] {
  const { decision } = claim;
  const lines: ReactNode[] = [];
  switch (claim.status) {
    case "WAITING":
      lines.push(`${whereItStands(claim)}.`);
      break;
    case "APPROVED": {
      lines.push(decidedLine("Approved", decision));
      const paymentText = paymentLine(claim.payment, claim.coins, { wallet: claim.walletAddress, paidOn: true });
      // A claim with no payment to report names the wallet its coins go to.
      lines.push(
        paymentText
          ? asSentence(paymentText)
          : `${coinsGoTo(claim.coins)} wallet ${shortAddress(claim.walletAddress)}.`,
      );
      break;
    }
    case "REJECTED":
      lines.push(decidedLine("Rejected", decision));
      if (decision?.reason) lines.push(<ReasonBox reason={decision.reason} />);
      lines.push("You can send a new claim with different evidence.");
      break;
    case "WITHDRAWN":
      lines.push(`You withdrew this claim on ${dayOf(claim.updatedAt)}.`);
      break;
  }
  return lines;
}

/** The coins, the dates, who reviews it and where the coins go. */
function factRows(claim: RewardsClaim): readonly (readonly [string, ReactNode])[] {
  return [
    ["Coins", <strong key="coins">{claim.coins}</strong>],
    ["Date completed", formatDate(claim.dateCompleted)],
    ["Sent", dayOf(claim.createdAt)],
    ...(claim.eventName ? ([["Event", claim.eventName]] as const) : []),
    ["Approver", approverLabel(claim.approver)],
    ["Pay to", `Wallet ${shortAddress(claim.walletAddress)}`],
  ];
}
