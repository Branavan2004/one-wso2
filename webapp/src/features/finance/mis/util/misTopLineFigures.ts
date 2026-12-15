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

// The number formats and arithmetic every Top Line table shares.

const usdThousands = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const wholeNumber = new Intl.NumberFormat("en-US");

/**
 * Dollars shown in thousands. The sheet's "$ -" is for an exact zero, not for a
 * small value that happens to round to it, so a Reduction's negative amount
 * still renders.
 */
export function formatArrThousands(value: number): string {
  if (value === 0) return "$ -";
  // Rounded on the magnitude, so -1,500 and 1,500 round alike.
  const thousands = Math.sign(value) * Math.round(Math.abs(value) / 1000);
  // A small negative rounds to -0, which Intl would print as "-$0".
  return usdThousands.format(thousands || 0);
}

export const formatCount = (value: number): string => wholeNumber.format(value);

/** `account` or `accounts`: the singular for exactly one. */
export const nounFor = (count: number, singular: string, plural = `${singular}s`): string => (count === 1 ? singular : plural);

export const formatPercent = (value: number): string => `${Math.round(value)}%`;

/** Blank, not an infinite or misleading percentage, when the prior period had nothing to grow from. */
export const formatYoy = (value: number | null): string => (value === null ? "" : `${Math.round(value)}%`);

/** A finite number, or 0 for anything else. */
export function safeNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Percentage change from `previous`, or null when there is no positive base to grow from. */
export const yearOverYear = (current: number, previous: number): number | null =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;
