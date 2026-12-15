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

import type { UrlViewCodec } from "@hooks/useUrlViewState";
import type {
  RewardsClaimActivity,
  RewardsClaimApprover,
  RewardsClaimDecision,
  RewardsClaimEvent,
  RewardsClaimPayment,
  RewardsClaimStatus,
  RewardsClaimSummary,
} from "../api/rewardsTypes";
import { coinsLabel } from "./catalogView";
import { formatDate, instantDate } from "./civilDate";
import { statusViewCodec } from "./statusViewCodec";
import { shortAddress } from "./wallets";

/** "RW-" and at least four digits, and nothing else: the whole of a claim number. */
const CLAIM_NUMBER = /^RW-\d{4,}$/;

/** Whether `value` is a claim number, and so safe to put in a request path or on screen as text. */
export function isClaimNumber(value: string | null | undefined): value is string {
  return typeof value === "string" && CLAIM_NUMBER.test(value);
}

/** How much of a claim number that is not one is repeated back, so a long address cannot fill the drawer. */
const SHOWN_MAX = 40;

/** An address that is not a claim number, as far as a drawer repeats it back: at most 40 characters, then "…". */
export function shownClaimNo(value: string): string {
  return value.length > SHOWN_MAX ? `${value.slice(0, SHOWN_MAX)}…` : value;
}

/** What a claim drawer says when its address is not a claim number: the address, cut short, shown as text. */
export function notClaimNumberCopy(value: string): string {
  return `${shownClaimNo(value)} isn't a claim number.`;
}

/** Where an activity sits, as every claim list and drawer words it: "Learning › Certifications". */
export function activityPath(activity: Pick<RewardsClaimActivity, "category" | "subcategory">): string {
  return `${activity.category} › ${activity.subcategory}`;
}

const STATUS_LABELS: Readonly<Record<RewardsClaimStatus, string>> = {
  WAITING: "Waiting",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

/** A claim's state as it is worded on screen: "Waiting", "Approved", "Rejected" or "Withdrawn". */
export function statusLabel(status: RewardsClaimStatus): string {
  return STATUS_LABELS[status];
}

/** The status filter's choices in the order the page shows them: All (no status) and the four states. */
export const STATUS_FILTERS: readonly {
  readonly status: RewardsClaimStatus | undefined;
  readonly label: string;
}[] = [
  { status: undefined, label: "All" },
  { status: "WAITING", label: STATUS_LABELS.WAITING },
  { status: "APPROVED", label: STATUS_LABELS.APPROVED },
  { status: "REJECTED", label: STATUS_LABELS.REJECTED },
  { status: "WITHDRAWN", label: STATUS_LABELS.WITHDRAWN },
];

/** What My Claims shows, as its address holds it: the state to list, or undefined for All. */
export interface ClaimsView {
  readonly status: RewardsClaimStatus | undefined;
}

/**
 * The My Claims address: `?status=waiting`, in lower case. A status it does not know reads as All, so a stale or
 * mistyped link shows the list rather than an error. The backend takes the upper-case form.
 */
export const claimsViewCodec: UrlViewCodec<ClaimsView> = statusViewCodec(
  Object.keys(STATUS_LABELS) as RewardsClaimStatus[],
);

/**
 * Who a waiting claim waits for, to follow "waiting for": "your lead, Nimal Perera", "People Operations", "the
 * Phoenix organizer or People Operations" or "the organizer, Amaya Silva". It is the one wording of the approver,
 * used by Where it stands (list and drawer) and by the banner after a send, so the two cannot drift. Never an email.
 */
export function waitingFor(approver: RewardsClaimApprover): string {
  switch (approver.kind) {
    case "LEAD":
      return approver.name ? `your lead, ${approver.name}` : "your lead";
    case "HOUSE_OR_PEOPLE_OPS":
      return approver.house
        ? `the ${approver.house} organizer or People Operations`
        : "your House organizer or People Operations";
    case "ORGANIZER":
      return approver.name ? `the organizer, ${approver.name}` : "the organizer";
    case "PEOPLE_OPS":
      return "People Operations";
    default:
      return "a decision";
  }
}

/** The router state a claim's link in My Claims carries, so the drawer knows Back leads to the list. */
export const FROM_LIST_STATE = { fromList: true } as const;

/** Whether the claim was opened from the list (its link carried {@link FROM_LIST_STATE}) rather than by its address. */
export function openedFromList(state: unknown): boolean {
  return typeof state === "object" && state !== null && "fromList" in state && state.fromList === true;
}

/**
 * Whether `url` is an http or https address, and so one a link may open. The backend signs evidence URLs, but
 * nothing here depends on it: a `data:` or `javascript:` URL in a response is never made into a link.
 */
export function isWebUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** What the New Claim page hands My Claims with `?sent=`, in the router state: who the claim just sent waits for. */
export interface SentState {
  readonly sentClaim: { readonly claimNo: string; readonly approver: RewardsClaimApprover };
}

/** The router state for the navigation that follows a send, so the banner can say who the claim waits for. */
export function sentState(claim: { readonly claimNo: string; readonly approver: RewardsClaimApprover }): SentState {
  const { claimNo, approver } = claim;
  return { sentClaim: { claimNo, approver } };
}

const APPROVER_KINDS: ReadonlySet<string> = new Set<RewardsClaimApprover["kind"]>([
  "LEAD",
  "ORGANIZER",
  "PEOPLE_OPS",
  "HOUSE_OR_PEOPLE_OPS",
]);

const isTextOrNull = (value: unknown): value is string | null => value === null || typeof value === "string";

/**
 * The approver {@link sentState} carried for `claimNo`, or null when the router state holds none, holds one for
 * another claim, or is not the shape it hands over. Router state is whatever the history entry holds, so it is
 * checked, and only the kind, the name and the House are kept.
 */
export function sentApproverFrom(state: unknown, claimNo: string): RewardsClaimApprover | null {
  if (typeof state !== "object" || state === null || !("sentClaim" in state)) return null;
  const { sentClaim } = state;
  if (typeof sentClaim !== "object" || sentClaim === null) return null;
  const { claimNo: sentNo, approver } = sentClaim as { claimNo?: unknown; approver?: unknown };
  if (sentNo !== claimNo || typeof approver !== "object" || approver === null) return null;
  const { kind, name = null, house = null } = approver as Record<string, unknown>;
  if (typeof kind !== "string" || !APPROVER_KINDS.has(kind) || !isTextOrNull(name) || !isTextOrNull(house)) return null;
  return { kind: kind as RewardsClaimApprover["kind"], name, house };
}

/**
 * Who reviews a claim, as the drawer's Approver row names them: "Your lead, Nimal Perera", "Organizer, Amaya Silva",
 * "The Phoenix organizer or People Operations" or "People Operations". Never an email.
 */
export function approverLabel(approver: RewardsClaimApprover): string {
  switch (approver.kind) {
    case "LEAD":
      return approver.name ? `Your lead, ${approver.name}` : "Your lead";
    case "HOUSE_OR_PEOPLE_OPS":
      return approver.house
        ? `The ${approver.house} organizer or People Operations`
        : "Your House organizer or People Operations";
    case "ORGANIZER":
      return approver.name ? `Organizer, ${approver.name}` : "Organizer";
    case "PEOPLE_OPS":
      return "People Operations";
    default:
      // A kind the backend adds later: the same words as `waitingFor`, so the row is never empty.
      return "A decision";
  }
}

/** A timestamp as the date it is written on screen: "14 Feb 2027". */
export const dayOf = (instant: string): string => formatDate(instantDate(instant));

/** "Approved by Nimal Perera on 6 Mar 2027." A decision without a name or without a date still says the state. */
export function decidedLine(verb: "Approved" | "Rejected", decision: RewardsClaimDecision | null): string {
  if (!decision) return `${verb}.`;
  return `${verb}${decision.byName ? ` by ${decision.byName}` : ""} on ${dayOf(decision.at)}.`;
}

/**
 * Where an approved claim's coins are, as a fragment that follows "Approved 14 Feb 2027 ·" in a list or becomes a
 * sentence in a drawer (see {@link asSentence}): "coins on the way" while the payment is pending, and "10 coins paid"
 * once it is paid, with " to …8F3A" when `wallet` is given and " on 7 Mar 2027" when `paidOn` is set and the payment
 * says when. It is the one wording of a payment, so the list and the drawer cannot drift. Null when the claim has no
 * payment (it is not approved, or the backend predates payments). Anything but PAID reads as on the way, so a status
 * added later is never mistaken for paid.
 */
export function paymentLine(
  payment: RewardsClaimPayment | null,
  coins: number,
  opts: { readonly wallet?: string; readonly paidOn?: boolean } = {},
): string | null {
  if (!payment) return null;
  if (payment.status !== "PAID") return "coins on the way";
  const { wallet, paidOn = false } = opts;
  const to = wallet ? ` to ${shortAddress(wallet)}` : "";
  const on = paidOn && payment.paidAt ? ` on ${dayOf(payment.paidAt)}` : "";
  return `${coinsLabel(coins)} paid${to}${on}`;
}

/**
 * How a sentence about coins on their way names them: "10 coins go to" or, for one, "1 coin goes to", the verb
 * agreeing with the count. The caller follows it with where they go ("… Sam's wallet …8F3A"). Used by the approval
 * question and by the drawer's line for a claim with no payment to report, so the two cannot disagree.
 */
export function coinsGoTo(coins: number): string {
  return `${coinsLabel(coins)} ${coins === 1 ? "goes" : "go"} to`;
}

/** A fragment as a sentence: its first letter in capitals and a full stop at the end ("Coins on the way."). */
export function asSentence(fragment: string): string {
  return `${fragment.charAt(0).toUpperCase()}${fragment.slice(1)}.`;
}

/** What each kind of event says in a claim's history, as the verb that leads it. */
const EVENT_VERBS: Readonly<Record<RewardsClaimEvent["type"], string>> = {
  SUBMITTED: "Sent",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

/**
 * What an event says in a claim's history: "Approved by Nimal Perera". The caller is "you" in the backend's words,
 * so a claim they sent is plain "Sent"; an approver sees who sent it ("Sent by Sam Shopper"). A blank or missing
 * name (the token carried none, which the backend sends as null) gives the bare verb, never "Sent by ".
 */
export function eventLabel({ type, by }: RewardsClaimEvent): string {
  const verb = EVENT_VERBS[type];
  if (!by?.trim() || (type === "SUBMITTED" && by === "you")) return verb;
  return `${verb} by ${by}`;
}

/**
 * Where a claim stands, in a line: who a waiting claim waits for, when it was approved (and where its coins are, as
 * {@link paymentLine} words it) or rejected (and by whom), or when the caller withdrew it. A rejection's reason is
 * not part of the line: the page shows it in a box of its own. A withdrawal has no decision, and a claim stops
 * changing once withdrawn, so its last update is when.
 */
export function whereItStands(claim: RewardsClaimSummary): string {
  const { status, decision } = claim;
  switch (status) {
    case "WAITING":
      return `Waiting for ${waitingFor(claim.approver)}`;
    case "APPROVED": {
      const approved = decision ? `Approved ${dayOf(decision.at)}` : "Approved";
      const payment = paymentLine(claim.payment, claim.coins, { wallet: claim.walletAddress });
      return payment ? `${approved} · ${payment}` : approved;
    }
    case "REJECTED":
      // The drawer's sentence, without its full stop, so the list and the drawer word a rejection alike.
      return decidedLine("Rejected", decision).slice(0, -1);
    case "WITHDRAWN":
      return `You withdrew it on ${dayOf(claim.updatedAt)}`;
  }
}
