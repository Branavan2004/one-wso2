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

// Backend responses for Rewards' tests. Each builder returns a valid value that a
// test overrides only where it matters. The names, dates and amounts are made up.

import type {
  RewardsAdminActivity,
  RewardsAdminCatalog,
  RewardsAdminPayment,
  RewardsApprovalClaim,
  RewardsApprovalItem,
  RewardsApprovalList,
  RewardsApprover,
  RewardsAuditEntry,
  RewardsAuditList,
  RewardsCatalog,
  RewardsCatalogActivity,
  RewardsCatalogCategory,
  RewardsClaim,
  RewardsClaimCounts,
  RewardsClaimList,
  RewardsClaimSummary,
  RewardsEmployee,
  RewardsEvidenceUpload,
  RewardsLimit,
  RewardsMe,
  RewardsPaymentList,
  RewardsTreasury,
  RewardsWallet,
} from "../api/rewardsTypes";

/** An active employee whose HR record was read: a lead, a House, and permission to claim. Holds no Rewards role. */
export function me(overrides: Partial<RewardsMe> = {}): RewardsMe {
  return {
    email: "sam.shopper@example.com",
    firstName: "Sam",
    lastName: "Shopper",
    hrAvailable: true,
    employeeStatus: "Active",
    canClaim: true,
    leadName: "Nimal Perera",
    house: { id: 3, name: "Phoenix" },
    roles: [],
    organizedHouseIds: [],
    namedApprover: false,
    ...overrides,
  };
}

/** The caller's default wallet. */
export function wallet(overrides: Partial<RewardsWallet> = {}): RewardsWallet {
  return {
    walletAddress: "0x1111111111111111111111111111111111118F3A",
    balance: "120.00",
    defaultWallet: true,
    ...overrides,
  };
}

/** A person the organizer search finds. */
export function employee(overrides: Partial<RewardsEmployee> = {}): RewardsEmployee {
  return { email: "kamal.silva@example.com", firstName: "Kamal", lastName: "Silva", ...overrides };
}

/** The slots used on one activity in a year. */
export function limit(overrides: Partial<RewardsLimit> = {}): RewardsLimit {
  return { activityId: "external-certification", maxPerYear: 2, used: 0, ...overrides };
}

/** An activity claimed from a lead, with a yearly limit of two. */
export function activity(overrides: Partial<RewardsCatalogActivity> = {}): RewardsCatalogActivity {
  return {
    id: "external-certification",
    name: "External certification passed (job-related)",
    coins: 10,
    maxPerYear: 2,
    approver: "LEAD",
    takesOrganizer: false,
    eventGroup: null,
    automatic: false,
    limitText: null,
    hint: null,
    ...overrides,
  };
}

/** The hackathon activity as the backend seeds it: People Ops approves, and an event group names the event. */
export function hackathonActivity(overrides: Partial<RewardsCatalogActivity> = {}): RewardsCatalogActivity {
  return activity({
    id: "hackathon-win",
    name: "Win a hackathon",
    coins: 10,
    maxPerYear: null,
    approver: "PEOPLE_OPS",
    takesOrganizer: false,
    eventGroup: "hackathon",
    ...overrides,
  });
}

/** An activity the system adds, which nobody claims. */
export function automaticActivity(overrides: Partial<RewardsCatalogActivity> = {}): RewardsCatalogActivity {
  return activity({
    id: "work-anniversary",
    name: "Work anniversary",
    coins: 20,
    maxPerYear: null,
    approver: "AUTOMATIC",
    automatic: true,
    limitText: "Every anniversary",
    ...overrides,
  });
}

/** Learning (a certification and a hackathon, with an icon) and Tenure (none), placed as the backend seeds them. */
export function catalog(overrides: Partial<RewardsCatalog> = {}): RewardsCatalog {
  const categories: RewardsCatalogCategory[] = [
    {
      id: "learning",
      name: "Learning",
      caption: "Certifications, hackathons",
      icon: "graduation-cap",
      subcategories: [
        { id: "certifications", name: "Certifications", activities: [activity()] },
        { id: "hackathons", name: "Hackathons", activities: [hackathonActivity()] },
      ],
    },
    {
      id: "tenure",
      name: "Tenure",
      caption: "Added automatically",
      icon: null,
      subcategories: [{ id: "anniversaries", name: "Anniversaries", activities: [automaticActivity()] }],
    },
  ];
  return { launchDate: "2026-12-01", claimWindowDays: 90, categories, ...overrides };
}

/** One activity of the seeded catalog: no yearly limit and a claimable one unless a test says otherwise. */
function seeded(
  id: string,
  name: string,
  coins: number,
  approver: RewardsApprover,
  overrides: Partial<RewardsCatalogActivity> = {},
): RewardsCatalogActivity {
  return activity({
    id,
    name,
    coins,
    approver,
    maxPerYear: null,
    takesOrganizer: approver === "ORGANIZER" || approver === "ORGANIZER_OR_PEOPLE_OPS",
    automatic: approver === "AUTOMATIC",
    ...overrides,
  });
}

/**
 * The whole catalog as the backend seeds it: six categories, fifteen sub-categories and sixteen activities,
 * with the seed's ids, captions and limits, and no icons. Tenure is added automatically and cannot be claimed.
 */
export function fullCatalog(overrides: Partial<RewardsCatalog> = {}): RewardsCatalog {
  const categories: RewardsCatalogCategory[] = [
    {
      id: "house",
      name: "House",
      caption: "Roles and wins",
      icon: null,
      subcategories: [
        {
          id: "house-roles",
          name: "Roles",
          activities: [
            seeded("house-role", "House Captain or Committee role (for the year)", 5, "HOUSE_OR_PEOPLE_OPS", {
              maxPerYear: 1,
            }),
          ],
        },
        {
          id: "house-wins",
          name: "Wins",
          activities: [
            seeded("house-win", "Member of the winning House in a global House activity", 3, "HOUSE_OR_PEOPLE_OPS"),
          ],
        },
      ],
    },
    {
      id: "learning",
      name: "Learning",
      caption: "Certifications, hackathons",
      icon: null,
      subcategories: [
        {
          id: "certifications",
          name: "Certifications",
          activities: [seeded("external-certification", "External certification passed (job-related)", 10, "LEAD")],
        },
        {
          id: "hackathons",
          name: "Hackathons",
          activities: [
            seeded("hackathon-take-part", "Take part in a hackathon", 8, "PEOPLE_OPS", {
              eventGroup: "hackathon",
              hint: 'Won it? Claim "Win a hackathon" instead. One claim per hackathon.',
            }),
            seeded("hackathon-win", "Win a hackathon", 10, "PEOPLE_OPS", { eventGroup: "hackathon" }),
          ],
        },
      ],
    },
    {
      id: "sustainability",
      name: "Sustainability",
      caption: "Volunteering, mentoring, CSR",
      icon: null,
      subcategories: [
        {
          id: "volunteering",
          name: "Volunteering",
          activities: [
            seeded(
              "volunteer",
              "Take part in a CSR, community, environmental or blood donation activity",
              5,
              "ORGANIZER",
            ),
          ],
        },
        {
          id: "mentoring",
          name: "Mentoring",
          activities: [seeded("mentor", "Mentor students or a community group", 8, "HOUSE_OR_PEOPLE_OPS")],
        },
        {
          id: "green-office",
          name: "Green office",
          activities: [
            seeded("green-office-lead", "Lead a green office or sustainability initiative", 10, "PEOPLE_OPS"),
          ],
        },
        {
          id: "csr-leadership",
          name: "CSR leadership",
          activities: [seeded("csr-lead", "Organize or lead a CSR activity", 15, "ORGANIZER_OR_PEOPLE_OPS")],
        },
      ],
    },
    {
      id: "culture",
      name: "Culture",
      caption: "Onboarding, safety",
      icon: null,
      subcategories: [
        {
          id: "onboarding",
          name: "Onboarding",
          activities: [
            seeded("onboarding-buddy", "Onboarding buddy for a new joiner (up to twice a year)", 5, "PEOPLE_OPS", {
              maxPerYear: 2,
            }),
          ],
        },
        {
          id: "safety",
          name: "Safety",
          activities: [seeded("fire-marshal", "Fire Marshal (for the year)", 5, "PEOPLE_OPS", { maxPerYear: 1 })],
        },
      ],
    },
    {
      id: "tenure",
      name: "Tenure",
      caption: "Added automatically",
      icon: null,
      subcategories: [
        {
          id: "tenure-fixed-term",
          name: "Interns and 1-year fixed-term",
          activities: [seeded("tenure-3-months", "3 months of service (once)", 3, "AUTOMATIC", { limitText: "Once" })],
        },
        {
          id: "tenure-permanent",
          name: "Permanent employees",
          activities: [
            seeded("tenure-anniversary", "Every work anniversary from 12 months", 5, "AUTOMATIC", {
              limitText: "Every anniversary",
            }),
          ],
        },
      ],
    },
    {
      id: "achievements",
      name: "Achievements",
      caption: "National, titles, competitions",
      icon: null,
      subcategories: [
        {
          id: "national-level",
          name: "National level",
          activities: [
            seeded("national-representation", "Represent your country at national level", 25, "PEOPLE_OPS"),
          ],
        },
        {
          id: "titles-awards",
          name: "Titles and awards",
          activities: [
            seeded("title-or-award", "Win a national or international title or award outside work", 25, "PEOPLE_OPS"),
          ],
        },
        {
          id: "competitions",
          name: "Competitions",
          activities: [
            seeded(
              "inter-company-competition",
              "Represent WSO2 in a mercantile or inter-company competition",
              10,
              "PEOPLE_OPS",
            ),
          ],
        },
      ],
    },
  ];
  return { launchDate: "2026-12-01", claimWindowDays: 90, categories, ...overrides };
}

/** A claim waiting for the caller's lead, as a list shows it. */
export function claimSummary(overrides: Partial<RewardsClaimSummary> = {}): RewardsClaimSummary {
  return {
    claimNo: "RW-0012",
    status: "WAITING",
    activity: {
      id: "external-certification",
      name: "External certification passed (job-related)",
      category: "Learning",
      subcategory: "Certifications",
    },
    coins: 10,
    dateCompleted: "2026-12-02",
    walletAddress: wallet().walletAddress,
    approver: { kind: "LEAD", name: "Nimal Perera", house: null },
    eventName: null,
    decision: null,
    payment: null,
    createdAt: "2026-12-03T09:30:00Z",
    updatedAt: "2026-12-03T09:30:00Z",
    ...overrides,
  };
}

/** A whole claim, with one file, one link and the history of its sending. */
export function claim(overrides: Partial<RewardsClaim> = {}): RewardsClaim {
  return {
    ...claimSummary(),
    note: "Passed the exam on the first attempt.",
    evidence: [
      {
        id: "0192f3a4-0000-7000-8000-0000000000e1",
        fileName: "certificate.pdf",
        sizeBytes: 182_400,
        contentType: "application/pdf",
        url: "https://storage.example.com/rewards-evidence/certificate.pdf?sig=test",
      },
    ],
    links: ["https://example.com/badge/123"],
    history: [{ type: "SUBMITTED", at: "2026-12-03T09:30:00Z", by: "you" }],
    ...overrides,
  };
}

/** The caller's claims in each state; every state is always present. */
export function claimCounts(overrides: Partial<RewardsClaimCounts> = {}): RewardsClaimCounts {
  return { WAITING: 0, APPROVED: 0, REJECTED: 0, WITHDRAWN: 0, ...overrides };
}

/** A page of claims, counted to match unless a test says otherwise. */
export function claimList(
  items: readonly RewardsClaimSummary[] = [claimSummary()],
  overrides: Partial<RewardsClaimList> = {},
): RewardsClaimList {
  const counts = claimCounts();
  const tally = { ...counts };
  for (const item of items) tally[item.status] += 1;
  return { items, total: items.length, counts: tally, ...overrides };
}

/** A file just uploaded, before any claim has taken it. */
export function evidenceUpload(overrides: Partial<RewardsEvidenceUpload> = {}): RewardsEvidenceUpload {
  return {
    id: "0192f3a4-0000-7000-8000-0000000000e2",
    fileName: "certificate.pdf",
    sizeBytes: 182_400,
    contentType: "application/pdf",
    ...overrides,
  };
}

/** A claim waiting for its lead, as an approver's list shows it. The claimant is a made-up address. */
export function approvalItem(overrides: Partial<RewardsApprovalItem> = {}): RewardsApprovalItem {
  const { claimNo, status, activity, coins, dateCompleted, eventName, approver, decision, payment } = claimSummary();
  return {
    claimNo,
    status,
    employee: { name: "Sam Shopper", email: "sam.shopper@example.com" },
    activity,
    coins,
    dateCompleted,
    eventName,
    approver,
    decision,
    payment,
    sentAt: "2026-12-03T09:30:00Z",
    version: 1,
    ...overrides,
  };
}

/** A page of approver claims, counted to match unless a test says otherwise. */
export function approvalList(
  items: readonly RewardsApprovalItem[] = [approvalItem()],
  overrides: Partial<RewardsApprovalList> = {},
): RewardsApprovalList {
  return { items, total: items.length, ...overrides };
}

/** A whole claim as its approver opens it: still waiting, so they may decide it. */
export function approvalClaim(overrides: Partial<RewardsApprovalClaim> = {}): RewardsApprovalClaim {
  const item = approvalItem();
  return {
    ...claim(),
    employee: item.employee,
    version: item.version,
    canDecide: true,
    history: [{ type: "SUBMITTED", at: item.sentAt, by: "Sam Shopper" }],
    ...overrides,
  };
}

/** An activity as its catalog manager sees it: active, never claimed, written by no one yet. */
export function adminActivity(overrides: Partial<RewardsAdminActivity> = {}): RewardsAdminActivity {
  return {
    id: "fire-marshal",
    subcategoryId: "safety",
    name: "Fire marshal",
    hint: null,
    coins: 5,
    maxPerYear: 1,
    limitText: null,
    approver: "PEOPLE_OPS",
    hackathon: false,
    automatic: false,
    active: true,
    claimed: false,
    version: 0,
    ...overrides,
  };
}

/**
 * The catalog as its manager reads it: Learning (a certification already claimed, and a hackathon), Workplace
 * (an active activity no one has claimed, and a retired one) and Tenure, whose activity the system adds. Learning and
 * Workplace have icons; Tenure has none.
 */
export function adminCatalog(overrides: Partial<RewardsAdminCatalog> = {}): RewardsAdminCatalog {
  return {
    categories: [
      {
        id: "learning",
        name: "Learning",
        caption: "Certifications, hackathons",
        icon: "graduation-cap",
        active: true,
        version: 0,
        subcategories: [
          {
            id: "certifications",
            categoryId: "learning",
            name: "Certifications",
            active: true,
            version: 0,
            activities: [
              adminActivity({
                id: "external-certification",
                subcategoryId: "certifications",
                name: "External certification passed (job-related)",
                coins: 10,
                maxPerYear: 2,
                approver: "LEAD",
                claimed: true,
                version: 2,
              }),
            ],
          },
          {
            id: "hackathons",
            categoryId: "learning",
            name: "Hackathons",
            active: true,
            version: 0,
            activities: [
              adminActivity({
                id: "hackathon-win",
                subcategoryId: "hackathons",
                name: "Win a hackathon",
                coins: 10,
                maxPerYear: null,
                hackathon: true,
              }),
            ],
          },
        ],
      },
      {
        id: "workplace",
        name: "Workplace",
        caption: "Safety and first aid",
        icon: "shield-check",
        active: true,
        version: 0,
        subcategories: [
          {
            id: "safety",
            categoryId: "workplace",
            name: "Safety",
            active: true,
            version: 0,
            activities: [
              adminActivity(),
              adminActivity({
                id: "first-aid-refresher",
                name: "First aid refresher",
                coins: 3,
                active: false,
                version: 1,
              }),
            ],
          },
        ],
      },
      {
        id: "tenure",
        name: "Tenure",
        caption: "Added automatically",
        icon: null,
        active: true,
        version: 0,
        subcategories: [
          {
            id: "anniversaries",
            categoryId: "tenure",
            name: "Anniversaries",
            active: true,
            version: 0,
            activities: [
              adminActivity({
                id: "work-anniversary",
                subcategoryId: "anniversaries",
                name: "Work anniversary",
                coins: 20,
                maxPerYear: null,
                approver: "AUTOMATIC",
                automatic: true,
                limitText: "Every anniversary",
              }),
            ],
          },
        ],
      },
    ],
    ...overrides,
  };
}

/** A category as a backend older than icons sends it: with no `icon` field at all, not even null. */
export function withoutIcon<T extends { readonly icon?: string | null }>(category: T): Omit<T, "icon"> {
  return Object.fromEntries(Object.entries(category).filter(([key]) => key !== "icon")) as Omit<T, "icon">;
}

/** The change that raised Fire marshal from five coins to seven, as the history lists it. */
export function auditEntry(overrides: Partial<RewardsAuditEntry> = {}): RewardsAuditEntry {
  const fields = { name: "Fire marshal", hint: null, limitText: null, maxPerYear: 1, approver: "PEOPLE_OPS" };
  return {
    id: 41,
    entityType: "ACTIVITY",
    entityId: "fire-marshal",
    action: "updated",
    actorName: "Amaya Silva",
    actorEmail: "amaya.silva@example.com",
    at: "2026-12-05T10:15:00Z",
    before: { ...fields, coins: 5, hackathon: false, active: true, sortOrder: 1 },
    after: { ...fields, coins: 7, hackathon: false, active: true, sortOrder: 1 },
    ...overrides,
  };
}

/** A page of the history, counted to match unless a test says otherwise. */
export function auditList(
  items: readonly RewardsAuditEntry[] = [auditEntry()],
  overrides: Partial<RewardsAuditList> = {},
): RewardsAuditList {
  return { items, total: items.length, ...overrides };
}

/** A payment that failed for want of coins in the treasury, tried twice, as People Operations sees it. */
export function adminPayment(overrides: Partial<RewardsAdminPayment> = {}): RewardsAdminPayment {
  return {
    claimNo: "RW-0012",
    employee: { name: "Sam Shopper", email: "sam.shopper@example.com" },
    activityName: claimSummary().activity.name,
    coins: 10,
    walletAddress: wallet().walletAddress,
    reference: "rewards:claim:0192f3a4-0000-7000-8000-0000000000c1",
    status: "FAILED",
    failureCode: "insufficient_funds",
    attempts: 2,
    nextAttemptAt: "2026-12-04T10:30:00Z",
    failedSince: "2026-12-04T08:30:00Z",
    paidAt: null,
    approvedAt: "2026-12-03T11:00:00Z",
    approvedByName: "Nimal Perera",
    ...overrides,
  };
}

/** A page of payments, counted to match unless a test says otherwise. */
export function paymentList(
  items: readonly RewardsAdminPayment[] = [adminPayment()],
  overrides: Partial<RewardsPaymentList> = {},
): RewardsPaymentList {
  const counts = { PENDING: 0, FAILED: 0, PAID: 0 };
  for (const item of items) counts[item.status] += 1;
  return { items, total: items.length, counts, ...overrides };
}

/** The treasury wallet with enough coins, and the guard's last check confirming it is Rewards' own. */
export function treasury(overrides: Partial<RewardsTreasury> = {}): RewardsTreasury {
  return {
    walletAddress: "0x7265776172647374726561737572790000000001",
    balance: "4950",
    lowBalanceThreshold: 1000,
    low: false,
    pinState: "ok",
    ...overrides,
  };
}
