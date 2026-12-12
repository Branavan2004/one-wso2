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
import { readBlock, type JourneyBlock } from "./blockShapes";
import { firstProblem, toWire } from "./blockEdit";

const read = (raw: unknown, count = 2): JourneyBlock => readBlock(raw, count) as JourneyBlock;

describe("toWire", () => {
  it("gives back what the server stored for every format", () => {
    const raws = [
      { type: "text", heading: "H", paragraphs: ["a", "b"], paragraphSources: [[1], [2]], bullets: ["c"], bulletSources: [[1, 2]] },
      { type: "cards", mode: "flip", items: [{ title: "T", body: "B", back: "K", sources: [1] }] },
      { type: "tabs", tabs: [{ label: "A", paragraphs: ["p"], bullets: [], sources: [1] }, { label: "B", paragraphs: [], bullets: ["q"], sources: [2] }] },
      { type: "steps", mode: "deck", items: [{ title: "1", body: "x", sources: [1] }, { title: "2", body: "y", sources: [2] }] },
      { type: "accordion", items: [{ label: "L", detail: "D", sources: [1] }] },
      { type: "table", columns: ["A", "B"], rows: [["1", "2"]], rowSources: [[1]] },
      { type: "callout", kind: "gap", text: "Missing", sources: [] },
      { type: "quiz", passMark: 1, questions: [{ q: "Q", options: ["a", "b"], answer: 1, why: "w", sources: [1] }] },
    ];
    for (const raw of raws) expect(JSON.parse(JSON.stringify(toWire(read(raw))))).toMatchObject(raw);
  });

  it("leaves out an empty heading, tag or big number", () => {
    expect(toWire(read({ type: "text", heading: "", paragraphs: ["a"], paragraphSources: [[1]] }))).not.toHaveProperty("heading", "");
  });
});

describe("firstProblem", () => {
  it("has none for a good block", () => {
    expect(firstProblem(read({ type: "callout", kind: "info", text: "Fine", sources: [1] }))).toBeNull();
  });

  it("says what stops a flip card, a filter, a table row and a quiz", () => {
    const flip = read({ type: "cards", mode: "flip", items: [{ title: "T", body: "B", back: "K", sources: [1] }] }) as Extract<JourneyBlock, { type: "cards" }>;
    expect(firstProblem({ ...flip, items: [{ ...flip.items[0], back: "" }] })).toMatch(/back/);
    const filter = read({ type: "cards", mode: "filter", items: [{ title: "A", body: "", tag: "x", sources: [1] }, { title: "B", body: "", tag: "y", sources: [1] }] }) as Extract<JourneyBlock, { type: "cards" }>;
    expect(firstProblem({ ...filter, items: filter.items.map((c) => ({ ...c, tag: "x" })) })).toMatch(/two different tags/);
    const table = read({ type: "table", columns: ["A", "B"], rows: [["1", "2"]], rowSources: [[1]] }) as Extract<JourneyBlock, { type: "table" }>;
    expect(firstProblem({ ...table, rows: [{ cells: ["", ""], sources: [] }] })).toMatch(/row is empty/);
    const quiz = read({ type: "quiz", passMark: 1, questions: [{ q: "Q", options: ["a", "b"], answer: 0, why: "w", sources: [1] }] }) as Extract<JourneyBlock, { type: "quiz" }>;
    expect(firstProblem({ ...quiz, questions: [{ ...quiz.questions[0], answer: -1 }] })).toMatch(/right answer/);
    expect(firstProblem({ ...quiz, questions: [{ ...quiz.questions[0], options: ["a", "a"] }] })).toMatch(/different/);
  });

  it("says when a text is too long", () => {
    const text = read({ type: "text", paragraphs: ["a"], paragraphSources: [[1]] }) as Extract<JourneyBlock, { type: "text" }>;
    expect(firstProblem({ ...text, paragraphs: [{ text: "x".repeat(601), sources: [] }] })).toMatch(/too long/);
  });
});
