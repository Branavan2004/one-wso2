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

import type { SizePlan } from "./journeyTypes";

/** About one page of text, to tell an admin roughly how long a content is. */
export const CHARS_PER_PAGE = 3000;

/** The same figure the server uses to turn a number of characters into a number of words. */
export const CHARS_PER_WORD = 6;

/** A number with its digits grouped, for the admin to read ("400,000"). */
export const formatChars = (n: number): string => n.toLocaleString("en-US");

/** How much of each content to keep so that all fit in `total`: a short one keeps all of its text, and the room it does not use goes to the longer ones. The same sharing as the server's. */
export function fairShares(lengths: readonly number[], total: number): number[] {
  const shares = lengths.map(() => 0);
  const order = lengths.map((_, i) => i).sort((a, b) => lengths[a] - lengths[b]);
  let left = total;
  order.forEach((i, place) => {
    shares[i] = Math.min(lengths[i], Math.floor(left / (order.length - place)));
    left -= shares[i];
  });
  return shares;
}

/** What choosing contents to summarise would do: whether it can work, why not, and the size each content is shortened to. */
export interface SummaryChoice {
  feasible: boolean;
  /** Why not, in words for the admin. */
  reason: string | null;
  /** The size each content that is summarised is shortened to, by content id. */
  targets: Record<number, number>;
  /** What the AI is given in all after these are summarised. */
  afterTotal: number;
}

const refused = (reason: string, afterTotal: number): SummaryChoice => ({ feasible: false, reason, targets: {}, afterTotal });

/** What each chosen content would be shortened to so that everything fits. The server works this out again before it starts, with the same rules; this is only so the admin sees it before choosing. */
export function planSummaries(plan: SizePlan, chosen: readonly number[]): SummaryChoice {
  const ids = [...new Set(chosen)];
  if (!plan.usesSummaries) return refused("The contents already fit, so nothing needs to be summarised.", plan.effectiveTotal);
  const byId = new Map(plan.contents.map((c) => [c.contentId, c]));
  if (ids.length === 0 || ids.some((id) => !byId.has(id))) return refused("Choose contents that are linked to this section.", plan.effectiveTotal);
  const others = plan.contents.filter((c) => !ids.includes(c.contentId)).reduce((sum, c) => sum + c.effectiveChars, 0);
  const remaining = plan.limit - others;
  if (remaining <= 0) return refused(`The contents you did not choose already use all ${formatChars(plan.limit)} characters. Choose more contents to summarise.`, plan.effectiveTotal);
  const chosenContents = ids.map((id) => byId.get(id)!);
  // Each counts by its effective length (its current summary, else its full text), and one that already fits its share is left as it is.
  const shares = fairShares(chosenContents.map((c) => c.effectiveChars), remaining);
  const targets: Record<number, number> = {};
  let after = others;
  for (const [index, content] of chosenContents.entries()) {
    const share = shares[index];
    after += Math.min(share, content.effectiveChars);
    if (share >= content.effectiveChars) continue;
    if (!content.canSummarize) return refused(`“${content.title}” is too long to summarise. Split it into smaller contents, or take it out.`, plan.effectiveTotal);
    if (share < content.minChars) return refused(`“${content.title}” would have to shrink to ${formatChars(share)} characters, which is too little to keep what matters. Choose more contents to summarise, or take some out.`, plan.effectiveTotal);
    targets[content.contentId] = share;
  }
  if (Object.keys(targets).length === 0) return refused("The contents you chose are already short enough. Choose a longer one.", plan.effectiveTotal);
  return { feasible: true, reason: null, targets, afterTotal: after };
}
