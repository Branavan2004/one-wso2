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

import type { JourneyBlock } from "./blockShapes";

/** The most each piece of text may hold. The server checks the same limits; these are here so the form can say so before saving. */
export const LIMITS = {
  heading: 160, paragraph: 600, bullet: 300,
  cardTitle: 120, cardBody: 400, tag: 30, bigNumber: 24, back: 400,
  tabLabel: 40, stepTitle: 120, stepBody: 500, accordionLabel: 120, accordionDetail: 500,
  column: 60, cell: 200, callout: 500, question: 300, option: 200, why: 400,
  // How many of each a block holds (the server holds the same limits).
  paragraphs: 6, bullets: 10, cards: 12, tabs: 6, tabParagraphs: 4, tabBullets: 8, steps: 12, accordionItems: 12, columns: 6, rows: 15, questions: 8, options: 4,
} as const;

/** The block as the server stores it: the texts and, beside them, the numbers of the contents each was written from. */
export function toWire(block: JourneyBlock): Record<string, unknown> {
  switch (block.type) {
    case "text":
      return {
        type: "text", heading: block.heading || undefined,
        paragraphs: block.paragraphs.map((p) => p.text), paragraphSources: block.paragraphs.map((p) => p.sources),
        bullets: block.bullets.map((p) => p.text), bulletSources: block.bullets.map((p) => p.sources),
      };
    case "cards":
      return { type: "cards", mode: block.mode, items: block.items.map((c) => ({ title: c.title, body: c.body, tag: c.tag || undefined, bigNumber: c.bigNumber || undefined, back: c.back || undefined, sources: c.sources })) };
    case "tabs":
      return { type: "tabs", tabs: block.tabs.map((t) => ({ label: t.label, paragraphs: t.paragraphs, bullets: t.bullets, sources: t.sources })) };
    case "steps":
      return { type: "steps", mode: block.mode, items: block.items.map((s) => ({ title: s.title, body: s.body, sources: s.sources })) };
    case "accordion":
      return { type: "accordion", items: block.items.map((i) => ({ label: i.label, detail: i.detail, sources: i.sources })) };
    case "table":
      return { type: "table", columns: block.columns, rows: block.rows.map((r) => r.cells), rowSources: block.rows.map((r) => r.sources) };
    case "callout":
      return { type: "callout", kind: block.kind, text: block.text, sources: block.sources };
    case "media":
      return { type: "media", items: block.items.map((i) => (i.kind === "content" ? { kind: "content", contentId: i.contentId } : { kind: "link", title: i.title, link: i.link, ...(i.picture ? { picture: i.picture } : {}) })) };
    case "quiz":
      return { type: "quiz", passMark: block.passMark, questions: block.questions.map((q) => ({ q: q.q, options: q.options, answer: q.answer, why: q.why, sources: q.sources })) };
  }
}

const tooLong = (what: string, text: string | undefined, max: number): string | null => ((text ?? "").length > max ? `${what} is too long (at most ${max} characters).` : null);
const first = (...checks: (string | null)[]): string | null => checks.find((c) => c !== null) ?? null;
const empty = (text: string | undefined): boolean => !(text ?? "").trim();

/** The first thing that stops this block from being saved, in words for the admin, or null when it can be saved. */
export function firstProblem(block: JourneyBlock): string | null {
  switch (block.type) {
    case "text": {
      if (block.paragraphs.length + block.bullets.length === 0) return "Write at least one paragraph or bullet.";
      if (block.paragraphs.length > LIMITS.paragraphs) return `At most ${LIMITS.paragraphs} paragraphs.`;
      if (block.bullets.length > LIMITS.bullets) return `At most ${LIMITS.bullets} bullets.`;
      if ([...block.paragraphs, ...block.bullets].some((p) => empty(p.text))) return "A paragraph or bullet is empty. Fill it in or remove it.";
      return first(tooLong("The heading", block.heading, LIMITS.heading), ...block.paragraphs.map((p) => tooLong("A paragraph", p.text, LIMITS.paragraph)), ...block.bullets.map((p) => tooLong("A bullet", p.text, LIMITS.bullet)));
    }
    case "cards": {
      if (block.items.length < 1) return "Keep at least one card.";
      if (block.items.length > LIMITS.cards) return `At most ${LIMITS.cards} cards.`;
      if (block.items.some((c) => empty(c.title))) return "Every card needs a title.";
      if (block.mode === "flip" && block.items.some((c) => empty(c.back))) return "Every card needs a back, because they flip.";
      if (block.mode === "filter" && new Set(block.items.map((c) => (c.tag ?? "").trim()).filter(Boolean)).size < 2) return "Use at least two different tags, so the cards can be filtered.";
      return first(...block.items.flatMap((c) => [tooLong("A card title", c.title, LIMITS.cardTitle), tooLong("A card text", c.body, LIMITS.cardBody), tooLong("A tag", c.tag, LIMITS.tag), tooLong("A big number", c.bigNumber, LIMITS.bigNumber), tooLong("A card back", c.back, LIMITS.back)]));
    }
    case "tabs": {
      if (block.tabs.length < 2) return "Keep at least two tabs.";
      if (block.tabs.length > LIMITS.tabs) return `At most ${LIMITS.tabs} tabs.`;
      if (block.tabs.some((t) => empty(t.label))) return "Every tab needs a name.";
      if (block.tabs.some((t) => t.paragraphs.length + t.bullets.length === 0)) return "Every tab needs some text.";
      if (block.tabs.some((t) => t.paragraphs.length > LIMITS.tabParagraphs || t.bullets.length > LIMITS.tabBullets)) return `A tab holds at most ${LIMITS.tabParagraphs} paragraphs and ${LIMITS.tabBullets} bullets.`;
      return first(...block.tabs.flatMap((t) => [tooLong("A tab name", t.label, LIMITS.tabLabel), ...t.paragraphs.map((p) => tooLong("A paragraph", p, LIMITS.paragraph)), ...t.bullets.map((b) => tooLong("A bullet", b, LIMITS.bullet))]));
    }
    case "steps": {
      if (block.items.length < 2) return "Keep at least two steps.";
      if (block.items.length > LIMITS.steps) return `At most ${LIMITS.steps} steps.`;
      if (block.items.some((s) => empty(s.title))) return "Every step needs a title.";
      return first(...block.items.flatMap((s) => [tooLong("A step title", s.title, LIMITS.stepTitle), tooLong("A step text", s.body, LIMITS.stepBody)]));
    }
    case "accordion": {
      if (block.items.length < 1) return "Keep at least one item.";
      if (block.items.length > LIMITS.accordionItems) return `At most ${LIMITS.accordionItems} items.`;
      if (block.items.some((i) => empty(i.label) || empty(i.detail))) return "Every item needs both a title and its text.";
      return first(...block.items.flatMap((i) => [tooLong("An item title", i.label, LIMITS.accordionLabel), tooLong("An item text", i.detail, LIMITS.accordionDetail)]));
    }
    case "table": {
      if (block.columns.length < 2) return "Keep at least two columns.";
      if (block.columns.length > LIMITS.columns) return `At most ${LIMITS.columns} columns.`;
      if (block.columns.some(empty)) return "Every column needs a name.";
      if (block.rows.length < 1) return "Keep at least one row.";
      if (block.rows.length > LIMITS.rows) return `At most ${LIMITS.rows} rows.`;
      if (block.rows.some((r) => r.cells.every(empty))) return "A row is empty. Fill it in or remove it.";
      return first(...block.columns.map((c) => tooLong("A column name", c, LIMITS.column)), ...block.rows.flatMap((r) => r.cells.map((c) => tooLong("A cell", c, LIMITS.cell))));
    }
    case "callout":
      return empty(block.text) ? "Write the note." : tooLong("The note", block.text, LIMITS.callout);
    case "media":
      // A "contents only" section has its own editor, with its own rules; it is never edited as AI text.
      return null;
    case "quiz": {
      if (block.questions.length < 1) return "Keep at least one question.";
      if (block.questions.length > LIMITS.questions) return `At most ${LIMITS.questions} questions.`;
      for (const q of block.questions) {
        if (empty(q.q)) return "Every question needs its text.";
        if (q.options.length < 2 || q.options.length > LIMITS.options) return `Every question needs 2 to ${LIMITS.options} options.`;
        if (q.options.some(empty)) return "An option is empty. Fill it in or remove it.";
        if (new Set(q.options.map((o) => o.trim())).size !== q.options.length) return "The options of a question must all be different.";
        if (q.answer < 0 || q.answer >= q.options.length) return "Choose the right answer of every question.";
        if (empty(q.why)) return "Every question needs a line on why the answer is right.";
      }
      return first(...block.questions.flatMap((q) => [tooLong("A question", q.q, LIMITS.question), ...q.options.map((o) => tooLong("An option", o, LIMITS.option)), tooLong("A reason", q.why, LIMITS.why)]));
    }
  }
}
