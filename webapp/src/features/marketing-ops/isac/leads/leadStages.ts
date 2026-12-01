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

// ISAC's lead funnel, in order, with the words and colours its Leads page uses.
// Colours are theme palette names, not hex, so they hold in light and dark.

export type StageColor = "default" | "info" | "warning" | "primary" | "secondary" | "success";

export interface StageMeta {
  label: string;
  action: string;
  tip: string;
  color: StageColor;
}

export const STAGE_ORDER = ["subscriber", "lead", "mql", "sql", "opportunity", "customer"] as const;

export const STAGE_META: Record<string, StageMeta> = {
  subscriber: {
    label: "Prospect",
    action: "Known contact",
    tip: "A known contact (inbound or outbound) with no qualifying engagement yet, or no stage set.",
    color: "default",
  },
  lead: { label: "Lead", action: "Engaged", tip: "Engaged or graded, beyond a bare prospect.", color: "info" },
  mql: { label: "MQL", action: "Marketing qualified", tip: "A marketing-qualified lead.", color: "warning" },
  sql: { label: "SQL", action: "Sales qualified", tip: "A sales-qualified lead.", color: "primary" },
  opportunity: {
    label: "Opportunity",
    action: "In pipeline",
    tip: "Converted into an active sales opportunity.",
    color: "secondary",
  },
  customer: {
    label: "Customer",
    action: "Won",
    tip: "The lead's company is already a customer.",
    color: "success",
  },
};

export function stageMeta(stage: string | null | undefined): StageMeta {
  return (
    (stage && STAGE_META[stage]) || {
      label: stage ?? "—",
      action: "",
      tip: "",
      color: "default",
    }
  );
}

/** The palette entry behind a stage colour, for borders and text. */
export function stagePaletteColor(color: StageColor): string {
  return color === "default" ? "text.secondary" : `${color}.main`;
}
