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

import type { QuarterlyReviewQuarter, QuarterlyReviewRegister } from "../../api/riskApi";

// One button on the Risk Registers header: a quarter of a register.
export interface ReviewTarget {
  registerId: number;
  registerName: string;
  quarter: QuarterlyReviewQuarter;
}

// Which quarters get a button. The backend sends the previous quarter and then
// the current one for each register the caller assigns:
//  - the current quarter always, in whatever state it is in;
//  - the previous quarter only while it is still actionable (its grace period is
//    open and it is not completed) — once completed or missed it is history, and
//    a second button for it would only add clutter all quarter long.
export function reviewTargets(registers: QuarterlyReviewRegister[]): ReviewTarget[] {
  const out: ReviewTarget[] = [];
  for (const r of registers) {
    r.quarters.forEach((quarter, i) => {
      const isCurrent = i === r.quarters.length - 1;
      const actionable = quarter.state === "AVAILABLE" || quarter.state === "BLOCKED";
      if (isCurrent || actionable) {
        out.push({ registerId: r.register_id, registerName: r.register_name, quarter });
      }
    });
  }
  return out;
}

export const quarterName = (q: QuarterlyReviewQuarter): string => `${q.quarter} ${q.year}`;

export const reviewButtonLabel = (t: ReviewTarget): string =>
  `Completed the Risk Review for ${t.quarter.quarter} (${t.registerName})`;

const dateOf = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// The tooltip on a disabled button, or "" when the button is live.
export function reviewDisabledReason(t: ReviewTarget): string {
  const q = t.quarter;
  switch (q.state) {
    case "COMPLETED":
      return `Completed${q.completed_by ? ` by ${q.completed_by}` : ""}${q.completed_at ? ` on ${dateOf(q.completed_at)}` : ""}`;
    case "BLOCKED":
      return `No risks were reassessed in ${quarterName(q)}, so there is nothing to report yet`;
    case "MISSED":
      return `The ${quarterName(q)} review window has closed`;
    default:
      return "";
  }
}
