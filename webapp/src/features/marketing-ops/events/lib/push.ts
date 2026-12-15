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

// Wording for the push-to-Salesforce panel (PushPanel).

import type { PushProgress, PushResult } from "../eventsTypes";

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "12 new leads, 30 already in Salesforce (5 as contacts). 40 added to the campaign, 2
 *  already there updated." — plus a line for the existing leads whose last touch is now
 *  this list, and one for rows merged as the same person. Otherwise someone already in
 *  Salesforce, as a lead or a contact, isn't changed: only their campaign membership is. */
export function pushSummary(s: PushResult["summary"]): string {
  const created = s.leads_created ?? 0;
  const contacts = s.contacts_found ?? 0;
  const found = (s.leads_found ?? 0) + contacts;
  const added = s.members_added ?? 0;
  const updated = s.members_updated ?? 0;
  const kept = s.status_kept ?? 0;
  const touched = s.last_touch_updated ?? 0;
  const parts = [
    `${plural(created, "new lead")}, ${found} already in Salesforce` +
      `${contacts ? ` (${contacts} as ${contacts === 1 ? "a contact" : "contacts"})` : ""}.`,
    `${added} added to the campaign${updated ? `, ${updated} already there updated` : ""}.`,
  ];
  if (touched) {
    parts.push(
      `${plural(touched, "existing lead")} got this list as ${touched === 1 ? "its" : "their"} Most Recent Lead Source.`,
    );
  }
  if (kept) {
    parts.push(
      `${plural(kept, "person", "people")} kept a higher status they already had in the campaign.`,
    );
  }
  if (s.merged) {
    parts.push(
      `${plural(s.merged, "row")} for someone listed under two lead types went in as the one higher ` +
        "in the lead-type order, with every list's notes and hot-lead flag.",
    );
  }
  return parts.join(" ");
}

/** Nothing reached Salesforce: every lead failed before a lead or membership was
 *  written, so the counts would only be zeros. */
export function nothingWentIn(s: PushResult["summary"]): boolean {
  return !(s.leads_created || s.leads_found || s.contacts_found || s.members_added || s.members_updated);
}

/** How many failed leads the panel lists before "Show all": a campaign missing a
 *  status fails every lead, and a 300-row list shouldn't bury the page. */
export const FAILED_SHOWN = 10;

export type StepState = "done" | "current" | "todo";

export interface PushStep {
  label: string;
  state: StepState;
  /** "25 of 30", on the step under way when it goes in batches. */
  detail?: string;
}

const STEPS: { stage: PushProgress["stage"]; label: string; from: number; to: number }[] = [
  { stage: "checking", label: "Checking the campaign", from: 0, to: 5 },
  { stage: "finding", label: "Finding who's already in Salesforce", from: 5, to: 15 },
  { stage: "creating", label: "Creating new leads", from: 15, to: 55 },
  { stage: "adding", label: "Adding them to the campaign", from: 55, to: 100 },
];

/** The push's steps, each done, under way or still to come, and how far it is overall
 *  (0–100). Without progress (a server that doesn't report it, or the first moment of a
 *  push) every step is still to come and the percent is null: the screen shows it as
 *  under way without a figure. */
export function pushSteps(p: PushProgress | undefined): { steps: PushStep[]; percent: number | null } {
  const at = p ? STEPS.findIndex((s) => s.stage === p.stage) : -1;
  const steps = STEPS.map((s, i): PushStep => {
    const state: StepState = at < 0 || i > at ? "todo" : i < at ? "done" : "current";
    const batched = s.stage === "creating" || s.stage === "adding";
    const detail = state === "current" && batched && p && p.total > 0 ? `${p.done} of ${p.total}` : undefined;
    return { label: s.label, state, detail };
  });
  if (!p || at < 0) return { steps, percent: null };
  const s = STEPS[at];
  const part = p.total > 0 ? Math.min(p.done / p.total, 1) : 0;
  return { steps, percent: Math.round(s.from + (s.to - s.from) * part) };
}
