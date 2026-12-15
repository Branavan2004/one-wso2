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

import { describe, expect, it } from "vitest";
import { fairShares, formatChars, planSummaries } from "./summaryPlan";
import type { SizeContent, SizePlan } from "./journeyTypes";

const content = (contentId: number, chars: number, over: Partial<SizeContent> = {}): SizeContent => ({ contentId, title: `Doc ${contentId}`, chars, state: "full", effectiveChars: chars, minChars: Math.max(3000, Math.ceil(chars / 120_000) * 1000), canSummarize: chars <= 2_000_000, ...over });
const plan = (contents: SizeContent[], over: Partial<SizePlan> = {}): SizePlan => {
  const fullTotal = contents.reduce((n, c) => n + c.chars, 0);
  return { limit: 400_000, fullTotal, effectiveTotal: contents.reduce((n, c) => n + c.effectiveChars, 0), usesSummaries: fullTotal > 400_000, fits: false, contents, ...over };
};

// The same numbers as the server's tests (smart-search-service/tests/test_journey_summary.py): the two must agree.
describe("fairShares", () => {
  it("lets a short content keep all of its text and gives its unused room to the longer ones", () => {
    expect(fairShares([100, 900_000, 900_000], 400_000)).toEqual([100, 199_950, 199_950]);
    expect(fairShares([10, 20], 400_000)).toEqual([10, 20]);
  });

  it("keeps the order it was given", () => {
    expect(fairShares([500_000, 100_000, 300_000], 400_000)).toEqual([150_000, 100_000, 150_000]);
  });
});

describe("planSummaries", () => {
  const three = plan([content(1, 100_000), content(2, 300_000), content(3, 500_000)]);

  it("shares the room left after the contents that are not chosen", () => {
    const choice = planSummaries(three, [2, 3]);
    expect(choice.feasible).toBe(true);
    expect(choice.targets).toEqual({ 2: 150_000, 3: 150_000 });
    expect(choice.afterTotal).toBe(400_000);
  });

  it("does not summarise a chosen content that is short enough already", () => {
    expect(planSummaries(three, [1, 2, 3]).targets).toEqual({ 2: 150_000, 3: 150_000 });
  });

  it("refuses a choice that leaves no room, and says so", () => {
    const choice = planSummaries(three, [3]);
    expect(choice.feasible).toBe(false);
    expect(choice.reason).toMatch(/already use all 400,000 characters/);
  });

  it("refuses a summary that would be too small to keep what matters", () => {
    const choice = planSummaries(plan([content(1, 399_000), content(2, 50_000)]), [2]);
    expect(choice.feasible).toBe(false);
    expect(choice.reason).toMatch(/Doc 2.*too little/);
  });

  it("refuses a content that is too long to summarise", () => {
    const choice = planSummaries(plan([content(1, 2_000_001)]), [1]);
    expect(choice.feasible).toBe(false);
    expect(choice.reason).toMatch(/too long to summarise/);
  });

  it("has nothing to do when the contents already fit", () => {
    // A content that would need a summary, in a plan that says summaries are not in use: only the "nothing to summarise" rule can refuse it.
    const choice = planSummaries(plan([content(1, 500_000)], { usesSummaries: false }), [1]);
    expect(choice.feasible).toBe(false);
    expect(choice.reason).toMatch(/already fit/);
  });

  it("refuses nothing chosen, and a content that is not linked", () => {
    expect(planSummaries(three, []).feasible).toBe(false);
    expect(planSummaries(three, [9]).feasible).toBe(false);
  });

  it("counts a summary that is ready by its summary when its content is not chosen", () => {
    const withSummary = plan([content(1, 300_000, { state: "summarized", effectiveChars: 50_000 }), content(2, 300_000), content(3, 300_000)]);
    expect(planSummaries(withSummary, [2, 3]).targets).toEqual({ 2: 175_000, 3: 175_000 });
  });

  it("summarises a content again from its full text when it is chosen", () => {
    const stale = plan([content(1, 300_000, { state: "stale" }), content(2, 300_000)]);
    expect(planSummaries(stale, [1]).targets).toEqual({ 1: 100_000 });
  });

  it("keeps a chosen content's current summary when it already fits its share", () => {
    // The same numbers as the server's test: A is 350,000 with a current 50,000 summary, B is 360,000.
    const both = plan([content(1, 350_000, { state: "summarized", effectiveChars: 50_000 }), content(2, 360_000)]);
    const choice = planSummaries(both, [1, 2]);
    expect(choice.feasible).toBe(true);
    expect(choice.targets).toEqual({ 2: 350_000 });
    expect(choice.afterTotal).toBe(400_000);
  });

  it("summarises a chosen content again when its current summary is too big for its share", () => {
    const big = plan([content(1, 350_000, { state: "summarized", effectiveChars: 300_000 }), content(2, 360_000)]);
    expect(planSummaries(big, [1, 2]).targets).toEqual({ 1: 200_000, 2: 200_000 });
  });

  it("counts a stale summary by the full length, so it stays eligible for replacement", () => {
    const stale = plan([content(1, 350_000, { state: "stale" }), content(2, 360_000)]);
    expect(planSummaries(stale, [1, 2]).targets).toEqual({ 1: 200_000, 2: 200_000 });
  });

  it("says there is nothing to do when every chosen summary already fits", () => {
    const fitting = plan([content(1, 350_000, { state: "summarized", effectiveChars: 50_000 }), content(2, 360_000, { state: "summarized", effectiveChars: 60_000 })]);
    const choice = planSummaries(fitting, [1, 2]);
    expect(choice.feasible).toBe(false);
    expect(choice.reason).toMatch(/already short enough/);
  });

  it("counts a chosen content once, however many times it is listed", () => {
    expect(planSummaries(three, [2, 3, 3, 2]).targets).toEqual({ 2: 150_000, 3: 150_000 });
  });
});

describe("formatChars", () => {
  it("groups the digits", () => {
    expect(formatChars(1234567)).toBe("1,234,567");
  });
});
