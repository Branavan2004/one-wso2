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

// Wire types of the ONE_WSO2_REWARDS_BACKEND_URL backend, as its OpenAPI document
// describes them. Dates are "YYYY-MM-DD" strings and timestamps are ISO-8601
// strings. Coin amounts are whole coins, except wallet balances, which arrive as
// decimal strings so no precision is lost. The backend returns an email address
// of no one but the caller, the people an organizer search finds and, on the
// approver routes only, the claimant of a claim; and, on the catalog manager's
// change history only, whoever made each change.

/** The body of every error response. Clients branch on `errorCode`, never on `message`. */
export interface RewardsErrorBody {
  readonly message: string;
  /** A stable snake_case code; absent on the plain 400s the message already explains. */
  readonly errorCode?: string;
}

/** A House, as HR names it. */
export interface RewardsHouse {
  readonly id: number;
  readonly name: string;
}

/** A role the backend reads from the caller's token groups. Exact lower-case names. */
export type RewardsRole = "people_ops" | "catalog_manager" | "house_organizer";

/**
 * GET /users/me: the caller and what HR says about them, for the claim form's
 * approver line, and the approver roles the caller holds. When HR could not be
 * read, `hrAvailable` is false and the four HR fields are null. When HR answers
 * but has no record of the caller, `hrAvailable` is true, `canClaim` is false
 * and the other three are null. The roles are filled even then.
 */
export interface RewardsMe {
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  /** False only when the caller's own HR lookup failed. */
  readonly hrAvailable: boolean;
  /** The HR status, such as "Active" or "Marked leaver". */
  readonly employeeStatus: string | null;
  /** True for Active and Marked leaver; false when HR has no record of the caller; null when HR could not be read. */
  readonly canClaim: boolean | null;
  /** The lead's display name, never the lead's email. Null when there is no lead or the lookup failed. */
  readonly leadName: string | null;
  /** The caller's House, or null when HR has none for them. */
  readonly house: RewardsHouse | null;
  /** The roles the caller holds, from their token groups. Empty for most people, never null. */
  readonly roles: readonly RewardsRole[];
  /** The ids of the Houses whose organizer group the caller is in, ascending. Empty when none, never null. */
  readonly organizedHouseIds: readonly number[];
  /** True when any claim names the caller as its lead or organizer. False too when the backend could not read it. */
  readonly namedApprover: boolean;
}

/**
 * Who reviews an activity's claims. AUTOMATIC activities (tenure) are added by
 * the system and never claimed.
 */
export type RewardsApprover =
  | "LEAD"
  | "PEOPLE_OPS"
  | "HOUSE_OR_PEOPLE_OPS"
  | "ORGANIZER"
  | "ORGANIZER_OR_PEOPLE_OPS"
  | "AUTOMATIC";

/** One activity on the shelf. */
export interface RewardsCatalogActivity {
  /** A stable slug, such as "external-certification". */
  readonly id: string;
  readonly name: string;
  readonly coins: number;
  /** The yearly limit, or null when there is none. */
  readonly maxPerYear: number | null;
  readonly approver: RewardsApprover;
  /** True when a claim for it may name an organizer. */
  readonly takesOrganizer: boolean;
  /** "hackathon" for both hackathon activities, else null. A claim for one needs an event name. */
  readonly eventGroup: string | null;
  /** True when the system adds it; there is nothing to claim. */
  readonly automatic: boolean;
  /** Replaces the limit wording when set, such as "Once" or "Every anniversary". */
  readonly limitText: string | null;
  readonly hint: string | null;
}

/** A group of activities inside a category. */
export interface RewardsCatalogSubcategory {
  readonly id: string;
  readonly name: string;
  readonly activities: readonly RewardsCatalogActivity[];
}

/** A top-level group of activities, such as Learning. */
export interface RewardsCatalogCategory {
  readonly id: string;
  readonly name: string;
  readonly caption: string;
  /**
   * The Lucide name of the icon its catalog manager chose, such as "graduation-cap"; null for none. An older backend
   * leaves it out, which reads as none. None, or a name the webapp does not offer, shows the default icon.
   */
  readonly icon?: string | null;
  readonly subcategories: readonly RewardsCatalogSubcategory[];
}

/** GET /catalog: the claim rules and every active activity, in shelf order. */
export interface RewardsCatalog {
  /** The earliest date a claim may name. */
  readonly launchDate: string;
  /** How many days back a claim may name; 0 means no window. */
  readonly claimWindowDays: number;
  readonly categories: readonly RewardsCatalogCategory[];
}

/** One coin wallet of the caller, from GET /wallets. */
export interface RewardsWallet {
  readonly walletAddress: string;
  /** A decimal string such as "202.50". */
  readonly balance: string;
  /** The wallet coins go to unless the caller picks another. Listed first. */
  readonly defaultWallet: boolean;
}

/** One active employee, as the organizer search shows them (GET /employees). */
export interface RewardsEmployee {
  /** The work email, lower-case. */
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
}

/** The yearly slots the caller holds on one activity (GET /users/me/limits). */
export interface RewardsLimit {
  readonly activityId: string;
  readonly maxPerYear: number;
  /** Waiting and approved claims in the year. */
  readonly used: number;
}

/** POST /claims. */
export interface RewardsCreateClaim {
  /** Made once by the form and sent again on a retry: a repeated id returns the first claim. */
  readonly clientRequestId: string;
  readonly activityId: string;
  /** The date the activity was completed, "YYYY-MM-DD". */
  readonly dateCompleted: string;
  /** One to 500 characters after trimming. */
  readonly note: string;
  /** One of the caller's own wallets. */
  readonly walletAddress: string;
  /** Ids from POST /evidence, at most three. */
  readonly evidenceIds?: readonly string[];
  /** https links, at most three. At least one file or link is required. */
  readonly links?: readonly string[];
  /** For activities that take an organizer: an active employee from GET /employees, not the caller. */
  readonly organizerEmail?: string | null;
  /** Required for hackathon activities (3 to 120 characters). */
  readonly eventName?: string | null;
}

/** The activity as it was when the claim was sent. */
export interface RewardsClaimActivity {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly subcategory: string;
}

/** Who reviews a claim, as resolved when it was sent. Never an email. */
export interface RewardsClaimApprover {
  readonly kind: "LEAD" | "ORGANIZER" | "PEOPLE_OPS" | "HOUSE_OR_PEOPLE_OPS";
  /** The lead's or organizer's name; null for the other kinds. */
  readonly name: string | null;
  /** The House name for HOUSE_OR_PEOPLE_OPS; null otherwise, or when HR has no name for it. */
  readonly house: string | null;
}

/** A claim's state. */
export type RewardsClaimStatus = "WAITING" | "APPROVED" | "REJECTED" | "WITHDRAWN";

/** How a claim was decided. */
export interface RewardsClaimDecision {
  readonly outcome: "APPROVED" | "REJECTED";
  /** Set when rejected. */
  readonly reason: string | null;
  readonly byName: string | null;
  readonly at: string;
}

/**
 * Where an approved claim's coins are, as the employee and the approver see it. A payment that failed is PENDING
 * here too: the coins are on the way until People Operations has dealt with it, so FAILED never reaches these routes.
 */
export interface RewardsClaimPayment {
  readonly status: "PENDING" | "PAID";
  /** When the coins arrived; null while PENDING. */
  readonly paidAt: string | null;
}

/** One file attached to a claim. */
export interface RewardsClaimEvidence {
  readonly id: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly contentType: string;
  /**
   * A 15-minute download URL. Given by GET /claims/{claimNo} and the withdrawal response only; null in
   * POST /claims, in lists, and everywhere when evidence storage is off.
   */
  readonly url: string | null;
}

/** One entry of a claim's history. */
export interface RewardsClaimEvent {
  readonly type: "SUBMITTED" | "WITHDRAWN" | "APPROVED" | "REJECTED";
  readonly at: string;
  /** "you" for the caller, else the person's name; null when the token carried none, as with `employee.name`. */
  readonly by: string | null;
}

/** A claim as a list shows it: no note, evidence, links or history. */
export interface RewardsClaimSummary {
  /** "RW-" and at least four digits. */
  readonly claimNo: string;
  readonly status: RewardsClaimStatus;
  readonly activity: RewardsClaimActivity;
  /** Fixed when the claim was sent. */
  readonly coins: number;
  readonly dateCompleted: string;
  /** The wallet the coins go to. */
  readonly walletAddress: string;
  readonly approver: RewardsClaimApprover;
  /** The hackathon name as typed; null for other activities. */
  readonly eventName: string | null;
  /** Null until the claim is approved or rejected. */
  readonly decision: RewardsClaimDecision | null;
  /** Null unless the claim is APPROVED. */
  readonly payment: RewardsClaimPayment | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** A whole claim: GET /claims/{claimNo}, POST /claims and the withdrawal response. */
export interface RewardsClaim extends RewardsClaimSummary {
  readonly note: string;
  readonly evidence: readonly RewardsClaimEvidence[];
  readonly links: readonly string[];
  readonly history: readonly RewardsClaimEvent[];
}

/** How many claims the caller has in each state. All four are always present. */
export type RewardsClaimCounts = Readonly<Record<RewardsClaimStatus, number>>;

/** GET /claims: a page of the caller's claims, newest first. */
export interface RewardsClaimList {
  readonly items: readonly RewardsClaimSummary[];
  /** Claims in the list before paging; with a status filter, the claims in that state. */
  readonly total: number;
  /** The caller's claims per state, whatever the status filter says. */
  readonly counts: RewardsClaimCounts;
}

/** The kinds of file an upload may be, judged by the backend from the file's bytes. */
export type RewardsEvidenceContentType = "application/pdf" | "image/jpeg" | "image/png";

/** POST /evidence: one stored file that no claim has taken yet. */
export interface RewardsEvidenceUpload {
  /** Send this in `evidenceIds` on POST /claims. */
  readonly id: string;
  /** Text only: the base name, at most 120 characters. */
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly contentType: RewardsEvidenceContentType;
}

/** The claimant, as an approver sees them. The email is the claimant's and reaches approver routes only. */
export interface RewardsApprovalEmployee {
  /** The name the claimant's token gave when the claim was sent; null when it gave none. */
  readonly name: string | null;
  /** The claimant's work email. Approver routes only: no other route returns it. */
  readonly email: string;
}

/**
 * A claim as an approver's list shows it (GET /approvals/queue, /waiting and /decided): the claimant, no note,
 * evidence, links or history, and no wallet address. `version` is what a decision is checked against.
 */
export interface RewardsApprovalItem {
  /** "RW-" and at least four digits. */
  readonly claimNo: string;
  readonly status: RewardsClaimStatus;
  readonly employee: RewardsApprovalEmployee;
  readonly activity: RewardsClaimActivity;
  /** Fixed when the claim was sent. */
  readonly coins: number;
  readonly dateCompleted: string;
  /** The hackathon name as typed; null for other activities. */
  readonly eventName: string | null;
  readonly approver: RewardsClaimApprover;
  /** Null until the claim is approved or rejected. */
  readonly decision: RewardsClaimDecision | null;
  /**
   * Where an approved claim's coins are; null unless it is approved. The item has no wallet, so a list words the
   * payment without one.
   */
  readonly payment: RewardsClaimPayment | null;
  /** When the claim was sent to its approver. */
  readonly sentAt: string;
  /** Send it back with a decision; a changed claim is refused with 409 `state_conflict`. */
  readonly version: number;
}

/** GET /approvals/queue, /waiting and /decided: a page of claims. */
export interface RewardsApprovalList {
  readonly items: readonly RewardsApprovalItem[];
  /** Claims in the list before paging. */
  readonly total: number;
}

/** A whole claim as its approver sees it (GET /approvals/claims/{claimNo} and the decision responses). */
export interface RewardsApprovalClaim extends RewardsClaim {
  readonly employee: RewardsApprovalEmployee;
  /** The version a decision is checked against. */
  readonly version: number;
  /** True while the claim is waiting and the caller may decide it. */
  readonly canDecide: boolean;
}

/** POST /approvals/claims/{claimNo}/approval. There is no reason to give. */
export interface RewardsApproveBody {
  /** The claim's `version` as the approver opened it. */
  readonly version: number;
}

/** POST /approvals/claims/{claimNo}/rejection. */
export interface RewardsRejectBody {
  /** The claim's `version` as the approver opened it. */
  readonly version: number;
  /** One to 500 characters after trimming. */
  readonly reason: string;
}

/**
 * Where a claim's payment stands, as People Operations sees it. A payment is PENDING until its first attempt ends,
 * then PAID or FAILED. (The employee and the approver never see FAILED: see {@link RewardsClaimPayment}.)
 */
export type RewardsPaymentStatus = "PENDING" | "PAID" | "FAILED";

/** Why the last attempt to pay did not go through. Never what the coin service answered. */
export type RewardsPaymentFailure =
  | "insufficient_funds"
  | "wallet_not_found"
  | "treasury_mismatch"
  | "treasury_unavailable"
  | "not_registered"
  | "reference_conflict"
  | "service_unavailable"
  | "rejected";

/** A payment as People Operations sees it (GET /admin/payments). The wallet that paid is not returned. */
export interface RewardsAdminPayment {
  /** "RW-" and at least four digits. */
  readonly claimNo: string;
  /** The claimant. The email is theirs and reaches approver and People Operations routes only. */
  readonly employee: RewardsApprovalEmployee;
  readonly activityName: string;
  /** Whole coins. */
  readonly coins: number;
  /** The wallet the claim named, which the coins go to. */
  readonly walletAddress: string;
  /** The transfer's caller reference; one claim is never paid twice under it. Not for display. */
  readonly reference: string;
  readonly status: RewardsPaymentStatus;
  /** Why the last attempt failed. Set exactly while `status` is FAILED, null otherwise. */
  readonly failureCode: RewardsPaymentFailure | null;
  /** The attempts that ended. */
  readonly attempts: number;
  /**
   * When the payout tries it again by itself, which a Retry sets to about now; null when none is planned (only a
   * person retries it). It says nothing about whether a payment is being sent right now: a Retry made while one is
   * answers 409 `payment_in_progress`.
   */
  readonly nextAttemptAt: string | null;
  /** When the current run of failures began; null unless FAILED. */
  readonly failedSince: string | null;
  /** When it was paid; null unless PAID. */
  readonly paidAt: string | null;
  readonly approvedAt: string;
  /** Who approved the claim, as the token named them; null when it gave no name. */
  readonly approvedByName: string | null;
}

/** How many payments there are in each status. All three are always present. */
export type RewardsPaymentCounts = Readonly<Record<RewardsPaymentStatus, number>>;

/** GET /admin/payments: a page of payments. Open ones, oldest first, unless narrowed; paid ones newest first. */
export interface RewardsPaymentList {
  readonly items: readonly RewardsAdminPayment[];
  /** Payments in the list before paging. */
  readonly total: number;
  /** The payments in each status, whatever the list is narrowed to. */
  readonly counts: RewardsPaymentCounts;
}

/** What the treasury guard last found out about the wallet Rewards pays from. */
export type RewardsTreasuryPinState = "ok" | "mismatch" | "error" | "unknown";

/** GET /admin/treasury: the wallet Rewards pays from, and whether it can cover what is owed. */
export interface RewardsTreasury {
  /** The pinned treasury wallet. */
  readonly walletAddress: string;
  /** A decimal string; null unless `pinState` is ok and the coin service reports the pinned wallet. */
  readonly balance: string | null;
  /** Whole coins; 0 turns the warning off. */
  readonly lowBalanceThreshold: number;
  /** The balance is under the threshold; false while `balance` is null. */
  readonly low: boolean;
  /** `mismatch` and `error` pause payments. */
  readonly pinState: RewardsTreasuryPinState;
}

/**
 * The `errorCode`s of a Retry that was refused (409): the payment was paid already, or the retry job is sending it
 * right now. Neither changes the payment.
 */
export type RewardsRetryRefusal = "already_paid" | "payment_in_progress";

/** The kinds of item the catalog holds, as the change history names them. */
export type RewardsCatalogKind = "CATEGORY" | "SUBCATEGORY" | "ACTIVITY";

/** Who may review a claimed activity: any kind but AUTOMATIC, which the system sets (tenure) and no write can. */
export type RewardsClaimableApprover = Exclude<RewardsApprover, "AUTOMATIC">;

/**
 * An activity as its catalog manager sees it (GET /admin/catalog and the answer to a write): retired ones too,
 * with the version a write must name.
 */
export interface RewardsAdminActivity {
  readonly id: string;
  readonly subcategoryId: string;
  readonly name: string;
  readonly hint: string | null;
  readonly coins: number;
  /** The yearly limit, or null when there is none. */
  readonly maxPerYear: number | null;
  /** Replaces the limit wording when set. */
  readonly limitText: string | null;
  readonly approver: RewardsApprover;
  /** In the hackathon group: a claim counts once per hackathon. */
  readonly hackathon: boolean;
  /** Added by the system (tenure). Every write to it is refused with 409 `automatic_activity`. */
  readonly automatic: boolean;
  /** False when retired: off the claim form. */
  readonly active: boolean;
  /** True when a claim ever used it. It can then be retired but not deleted (409 `in_use`). */
  readonly claimed: boolean;
  /** The number of the activity's change-history rows; 0 for a seeded one no one has written. */
  readonly version: number;
}

/** A sub-category as its catalog manager sees it. `activities` is empty in the answer to a write. */
export interface RewardsAdminSubcategory {
  readonly id: string;
  readonly categoryId: string;
  readonly name: string;
  readonly active: boolean;
  readonly version: number;
  readonly activities: readonly RewardsAdminActivity[];
}

/** A category as its catalog manager sees it. `subcategories` is empty in the answer to a write. */
export interface RewardsAdminCategory {
  readonly id: string;
  readonly name: string;
  readonly caption: string;
  /** Its icon's Lucide name, or null for none (the default); left out by an older backend, which reads as none. */
  readonly icon?: string | null;
  readonly active: boolean;
  readonly version: number;
  readonly subcategories: readonly RewardsAdminSubcategory[];
}

/** GET /admin/catalog: every category, retired ones too, in shelf order. */
export interface RewardsAdminCatalog {
  readonly categories: readonly RewardsAdminCategory[];
}

/** The fields of a category a create or an edit sends. */
export interface RewardsCategoryInput {
  /** 1 to 120 characters after trimming. */
  readonly name: string;
  /** At most 200 characters after trimming; may be empty. */
  readonly caption: string;
  /**
   * The icon: a Lucide name sets it and null clears it (back to the default). Left out, a create makes none and an
   * edit keeps the one stored, whatever it is. A name not in kebab-case is refused with 400 `icon_invalid`.
   */
  readonly icon?: string | null;
}

/** The fields of a sub-category a create or an edit sends. */
export interface RewardsSubcategoryInput {
  /** 1 to 120 characters after trimming. */
  readonly name: string;
}

/**
 * The fields of an activity a create or an edit sends. Every one is always sent: the backend refuses a body that
 * leaves one out, and an edit replaces them all.
 */
export interface RewardsActivityInput {
  /** 1 to 200 characters after trimming. */
  readonly name: string;
  /** At most 300 characters after trimming; null for none. */
  readonly hint: string | null;
  /** 1 to 10,000. */
  readonly coins: number;
  /** 1 to 127, or null for no yearly limit. */
  readonly maxPerYear: number | null;
  /** At most 60 characters after trimming; null for the default wording. */
  readonly limitText: string | null;
  readonly approver: RewardsClaimableApprover;
  readonly hackathon: boolean;
}

/** What one change to the catalog did, in the history's own words. */
export type RewardsAuditAction =
  | "created"
  | "updated"
  | "moved_up"
  | "moved_down"
  | "retired"
  | "restored"
  | "deleted";

/** One change to the catalog (GET /admin/catalog/audit). Its email is the catalog manager who made it. */
export interface RewardsAuditEntry {
  readonly id: number;
  readonly entityType: RewardsCatalogKind;
  /** The item's id. The history outlives the item, so a deleted item's changes are listed too. */
  readonly entityId: string;
  readonly action: RewardsAuditAction;
  /** The name the actor's token gave; null when it gave none. */
  readonly actorName: string | null;
  readonly actorEmail: string;
  readonly at: string;
  /** The item's fields (with `active` and `sortOrder`) before the change; null for a create. */
  readonly before: Readonly<Record<string, unknown>> | null;
  /** The item's fields after the change; null for a delete. */
  readonly after: Readonly<Record<string, unknown>> | null;
}

/** GET /admin/catalog/audit: a page of changes, newest first. */
export interface RewardsAuditList {
  readonly items: readonly RewardsAuditEntry[];
  /** The changes that match, before paging. */
  readonly total: number;
}
