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

import { isNetworkFailure } from "@api/errors";
import { HttpError } from "@api/http";
import { claimFieldOf, type ClaimFormErrors } from "./claimForm";
import { errorCodeOf, messageFor, type RewardsMessageValues } from "./rewardsError";

/** What the New Claim form does about a claim that was not sent. */
export interface SendFailure {
  /** What to tell the claimant, in Rewards' words, else the server's own. Never a raw body. */
  readonly message: string;
  /** The form field the message belongs under. Absent for a message that sits above the button. */
  readonly field?: keyof ClaimFormErrors;
  /**
   * Whether sending the same claim again may work: the connection was lost, the server failed, or the rate limit
   * turned it away for now (429). A refusal (any other 4xx) would only be repeated, so it has no retry.
   */
  readonly retryable: boolean;
  /** What to ask the backend for again, because its answer shows the form's copy of it is out of date. */
  readonly refetch?: "wallets" | "limits";
  /** The backend's `errorCode`, when it sent one. */
  readonly code?: string;
}

// The browser's own words for a lost connection ("Failed to fetch") are nothing a person can use. Retrying is
// safe whether or not the first send arrived: the claim carries its clientRequestId, so the backend answers a
// repeat with the claim the first send made.
const NETWORK =
  "We couldn't reach Rewards. Check your connection and try again. Retry sends the same claim, never a second one.";

/** "RW-" and at least four digits, the shape of a claim number. */
const CLAIM_NUMBER = /RW-\d{4,}/;

/** The claim number a message names, such as the earlier claim of `event_already_claimed`; undefined when none. */
export function earlierClaimNo(message: string): string | undefined {
  return CLAIM_NUMBER.exec(message)?.[0];
}

/**
 * Whether a failed send may still have stored the claim: no answer came (a lost connection, a timeout, a 2xx
 * without a claim), or the server failed (a 5xx, which a gateway can send after the backend stored it). A 4xx is a
 * refusal, and a refused claim stores nothing.
 */
export function mayHaveBeenStored(err: unknown): boolean {
  return !(err instanceof HttpError) || err.status >= 500;
}

/**
 * What the form says when a send is answered with the claim of an earlier send, which went through after all
 * though its answer was lost: the changes made since were not sent.
 *
 * @param claimNo - The number of the claim the earlier send made
 */
export function earlierSendMessage(claimNo: string): string {
  return (
    `Your earlier send went through as ${claimNo}, so the changes you made since weren't sent. ` +
    "To send this form as another claim, press Submit claim."
  );
}

/**
 * What the form says when a send is answered with a claim that matches the form, but another send under the same id
 * that the claim matches too named another organizer (or none). The claim does not name its approver's email, so the
 * form cannot tell which of the sends was stored, and whether the organizer is the one the claimant wants. It does
 * not say the changes were left out, as they may not have been, nor ask for another claim, which could be a second
 * one.
 *
 * @param claimNo - The number of the claim the backend answered with
 */
export function uncertainOrganizerMessage(claimNo: string): string {
  return (
    `Your claim was sent as ${claimNo}, but we can't tell which organizer it went to. ` +
    "Check it in My Claims before you send anything else."
  );
}

/**
 * Sort a failed POST /claims into what the form shows and does: the field a 400 rule belongs on, the earlier claim
 * of a hackathon sent twice, the limits or wallets to ask for again, or a message above the button with Retry when
 * only a second try can help.
 *
 * @param err - What the send threw
 * @param values - The numbers the templated messages name: the launch date as displayed, and the claim window
 */
export function sendFailureOf(err: unknown, values: RewardsMessageValues): SendFailure {
  const code = errorCodeOf(err);
  const status = err instanceof HttpError ? err.status : undefined;
  const message = isNetworkFailure(err) ? NETWORK : messageFor(err, values);
  const retryable = status === undefined || status === 429 || status >= 500;

  switch (code) {
    case "event_already_claimed":
      return { message, field: "eventName", retryable, code };
    case "limit_reached":
      return { message, retryable, refetch: "limits", code };
    case "wallet_not_owned":
    case "no_wallet":
      return { message, field: "walletAddress", retryable, refetch: "wallets", code };
    default: {
      const field = claimFieldOf(code);
      return { message, retryable, code, ...(field ? { field } : {}) };
    }
  }
}
