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

export interface ScheduleSelection {
  mode: "now" | "later";
  /** YYYY-MM-DD; "" until one is picked. */
  effectiveDate: string;
}

export const APPLY_NOW: ScheduleSelection = { mode: "now", effectiveDate: "" };

/**
 * Tomorrow at the earliest. Today would be applied by a sweep that hasn't run
 * yet or missed by one that has, so when it took effect would depend on the
 * time it was scheduled.
 */
export function earliestEffectiveDate(now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whether the choice can be acted on: now, or a date from tomorrow on. */
export const isScheduleReady = (s: ScheduleSelection, now: Date = new Date()) =>
  s.mode === "now" || (Boolean(s.effectiveDate) && s.effectiveDate >= earliestEffectiveDate(now));
