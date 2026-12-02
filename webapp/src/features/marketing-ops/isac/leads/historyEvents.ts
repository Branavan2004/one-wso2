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

import type { IsacHistoryEvent } from "../api/isacTypes";

export const SOURCE_LABEL: Record<string, string> = {
  apollo: "Apollo",
  zoominfo: "ZoomInfo",
  ai: "AI",
  salesforce: "Salesforce",
};

export type EventTone = "primary" | "info" | "success" | "error" | "default";

export function eventTitle(ev: IsacHistoryEvent): { title: string; tone: EventTone } {
  const sources = (ev.source ?? "").split(",").filter(Boolean).map((s) => SOURCE_LABEL[s] ?? s).join(" + ");
  switch (ev.event_type) {
    case "enriched":
      return { title: `Enriched${sources ? ` via ${sources}` : ""}`, tone: "primary" };
    case "enrich_nothing_applied":
      return { title: `Enrichment ran${sources ? ` (${sources})` : ""}, nothing applied`, tone: "default" };
    case "sf_sync_queued":
      return { title: "Sent to Salesforce", tone: "info" };
    case "sf_synced":
      return { title: "Updated in Salesforce", tone: "success" };
    case "sf_sync_failed":
      return { title: "Salesforce sync failed", tone: "error" };
    default:
      return { title: ev.event_type.replace(/_/g, " "), tone: "default" };
  }
}

export function eventActor(ev: IsacHistoryEvent): string {
  switch (ev.actor_type) {
    case "user":
      return ev.actor_email || "a user";
    case "bulk":
      return ev.actor_email ? `bulk run by ${ev.actor_email}` : "bulk run";
    case "auto_sync":
      return "nightly auto-enrich";
    case "inbound":
      return "inbound auto-enrich";
    case "nightly_push":
      return "nightly Salesforce push";
    case "lead_sync":
      return ev.actor_email ? `lead sync by ${ev.actor_email}` : "lead sync";
    default:
      return ev.event_type === "sf_synced" || ev.event_type === "sf_sync_failed" ? "Salesforce" : "system";
  }
}

export function showValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

const words = (fields: string[]) => fields.map((f) => f.replace(/_/g, " ")).join(", ");

/** One-line notes under an event, other than its table of changed fields. */
export function eventNotes(ev: IsacHistoryEvent): string[] {
  const d = ev.detail ?? {};
  switch (ev.event_type) {
    case "enriched": {
      const unchanged = (d.unchanged_fields as string[] | undefined) ?? [];
      return unchanged.length ? [`Re-applied with the same value: ${words(unchanged)}`] : [];
    }
    case "enrich_nothing_applied": {
      const conflicts = (d.conflicts as string[] | undefined) ?? [];
      const errors = ((d.source_errors as { source?: string; status?: string }[] | undefined) ?? []).filter((e) => e.source);
      const credits = Object.entries((d.credits_by_source as Record<string, number> | undefined) ?? {}).filter(([, n]) => n);
      const notes = [];
      if (conflicts.length) notes.push(`Different values found but not applied (field already filled): ${words(conflicts)}`);
      if (errors.length) notes.push(`Provider issues: ${errors.map((e) => `${SOURCE_LABEL[e.source!] ?? e.source} (${e.status})`).join(", ")}`);
      if (credits.length) notes.push(`Credits used: ${credits.map(([s, n]) => `${SOURCE_LABEL[s] ?? s} ${n}`).join(", ")}`);
      return notes.length ? notes : ["No new data was found."];
    }
    case "sf_sync_queued": {
      const fields = (d.fields as string[] | undefined) ?? [];
      const attempt = typeof d.attempt === "number" && d.attempt > 1 ? ` · attempt ${d.attempt}` : "";
      const account = d.creates_new_account === true ? " · creates a new Salesforce Account" : "";
      return [`${fields.length} field${fields.length === 1 ? "" : "s"} sent${fields.length ? `: ${fields.join(", ")}` : ""}${attempt}${account}`];
    }
    case "sf_sync_failed":
      return [
        `${d.stage === "submit" ? "Could not hand the record to CRM Upload" : "Salesforce rejected the update"}: ${String(d.error ?? "unknown error")}`,
      ];
    default:
      return [];
  }
}
