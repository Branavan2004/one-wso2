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

import type { IsacTrendMonth } from "../api/isacTypes";

export type ChipColor = "default" | "primary" | "info" | "warning" | "error" | "success";

/** Account funnel stages, highest priority first, as ISAC's Companies page names them. */
export const COMPANY_STAGES: Record<string, { label: string; action: string; color: ChipColor }> = {
  activate: { label: "Activate", action: "Assign to SDR", color: "error" },
  pursue: { label: "Pursue", action: "Personalized outreach", color: "primary" },
  research: { label: "Research", action: "Targeted ads", color: "warning" },
  engage: { label: "Engage", action: "Nurture content", color: "info" },
  known: { label: "Known", action: "Brand presence", color: "default" },
  unqualified: { label: "Unqualified", action: "Exclude", color: "default" },
  restricted: { label: "Restricted", action: "Lost / churned", color: "default" },
};
const STAGE_ORDER = Object.keys(COMPANY_STAGES);

/** True when the move from `from` to `to` is up the funnel, null when either is unknown. */
export function movedUp(from: string | null, to: string | null): boolean | null {
  const a = from ? STAGE_ORDER.indexOf(from) : -1;
  const b = to ? STAGE_ORDER.indexOf(to) : -1;
  return a < 0 || b < 0 ? null : b < a;
}

export const BUYING_STAGES: Record<string, { tip: string; color: ChipColor }> = {
  awareness: { tip: "Exploring the product category", color: "info" },
  consideration: { tip: "Comparing WSO2 against alternatives", color: "warning" },
  decision: { tip: "Actively evaluating pricing and ready to buy", color: "success" },
};

export const HEAT_COLOR: Record<string, string> = {
  hot: "error.main",
  warm: "warning.main",
  cold: "text.secondary",
};

export function intentColor(score: number | null): string {
  if (score === null) return "text.disabled";
  if (score >= 40) return "error.main";
  if (score >= 15) return "warning.main";
  return "text.secondary";
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
}

/** "3h", "2d", "just now" — how long ago, from an ISAC (UTC) timestamp. */
export function timeAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const then = new Date(/(Z|[+-]\d\d:\d\d)$/.test(iso) ? iso : `${iso}Z`).getTime();
  if (Number.isNaN(then)) return "";
  const hours = Math.floor((now - then) / 3_600_000);
  if (hours < 1) return now < then ? "just now" : "< 1h";
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export interface FunnelCard {
  label: string;
  value: number;
  sub?: string;
}

function delta(cur: number, prev: number | undefined): string | undefined {
  if (prev === undefined) return undefined;
  const d = cur - prev;
  return `${d >= 0 ? "+" : ""}${d.toLocaleString()} vs prev`;
}

/** The three funnel cards for a month (the latest when none is picked). */
export function funnelFor(months: IsacTrendMonth[], picked: string): { month: string; cards: FunnelCard[] } | null {
  if (!months.length) return null;
  const found = months.findIndex((m) => m.month === picked);
  const i = found >= 0 ? found : months.length - 1;
  const cur = months[i];
  const prev = i > 0 ? months[i - 1] : undefined;
  const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null);
  const intentPct = pct(cur.intent_companies, cur.aware_companies);
  const qualifiedPct = pct(cur.overlap_companies, cur.intent_companies);
  return {
    month: cur.month,
    cards: [
      { label: "TOTAL REACH", value: cur.aware_companies, sub: delta(cur.aware_companies, prev?.aware_companies) },
      {
        label: "SHOWING INTENT",
        value: cur.intent_companies,
        sub: intentPct !== null ? `${intentPct.toFixed(1)}% of reach` : delta(cur.intent_companies, prev?.intent_companies),
      },
      {
        label: "QUALIFIED",
        value: cur.overlap_companies,
        sub: qualifiedPct !== null ? `${qualifiedPct.toFixed(0)}% qualified` : delta(cur.overlap_companies, prev?.overlap_companies),
      },
    ],
  };
}
