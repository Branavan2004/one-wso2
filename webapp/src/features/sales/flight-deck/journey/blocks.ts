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

/** The eight section blocks a journey stage can hold. A block is plain data, never HTML. */
export type Callout = { kind: "info" | "internal" | "gap"; text: string };
export type TextBlock = { type: "text"; heading?: string; paragraphs: string[]; bullets?: string[] };
export type CardsBlock = { type: "cards"; mode: "static" | "flip" | "filter"; cards: { title: string; body: string; tag?: string; stat?: string; back?: string }[] };
export type TabsBlock = { type: "tabs"; tabs: { label: string; paragraphs: string[]; bullets?: string[] }[] };
export type StepsBlock = { type: "steps"; mode: "deck" | "stepper"; steps: { title: string; body: string }[] };
export type AccordionBlock = { type: "accordion"; items: { label: string; detail: string }[] };
export type TableBlock = { type: "table"; columns: string[]; rows: string[][] };
export type CalloutBlock = { type: "callout" } & Callout;
export type QuizBlock = { type: "quiz"; passMark: number; questions: { q: string; options: string[]; answer: number; why: string }[] };

export type Block = TextBlock | CardsBlock | TabsBlock | StepsBlock | AccordionBlock | TableBlock | CalloutBlock | QuizBlock;
export type BlockType = Block["type"];

const isStr = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const optStr = (v: unknown): boolean => v === undefined || typeof v === "string";
const optStrs = (v: unknown): boolean => v === undefined || strs(v);
const strs = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === "string");
const list = (v: unknown, ok: (o: Record<string, unknown>) => boolean): boolean =>
  Array.isArray(v) && v.length > 0 && v.every((o) => typeof o === "object" && o !== null && ok(o as Record<string, unknown>));

/** True when the value is a complete, renderable block. Anything else is shown as "can't display". */
export function isBlock(v: unknown): v is Block {
  if (typeof v !== "object" || v === null) return false;
  const b = v as Record<string, unknown>;
  switch (b.type) {
    case "text": return optStr(b.heading) && strs(b.paragraphs) && optStrs(b.bullets);
    case "cards": return (b.mode === "static" || b.mode === "flip" || b.mode === "filter") && list(b.cards, (c) => isStr(c.title) && typeof c.body === "string" && optStr(c.tag) && optStr(c.stat) && optStr(c.back));
    case "tabs": return list(b.tabs, (t) => isStr(t.label) && strs(t.paragraphs) && optStrs(t.bullets));
    case "steps": return (b.mode === "deck" || b.mode === "stepper") && list(b.steps, (s) => isStr(s.title) && typeof s.body === "string");
    case "accordion": return list(b.items, (i) => isStr(i.label) && typeof i.detail === "string");
    case "table": return strs(b.columns) && (b.columns as string[]).length > 0 && Array.isArray(b.rows) && b.rows.every((r) => strs(r) && (r as string[]).length <= (b.columns as string[]).length);
    case "callout": return (b.kind === "info" || b.kind === "internal" || b.kind === "gap") && isStr(b.text);
    case "quiz":
      return Number.isInteger(b.passMark) && (b.passMark as number) >= 0 && Array.isArray(b.questions) && (b.passMark as number) <= b.questions.length && list(b.questions, (q) => isStr(q.q) && strs(q.options) && (q.options as string[]).length >= 2 && Number.isInteger(q.answer) && (q.answer as number) >= 0 && (q.answer as number) < (q.options as string[]).length && typeof q.why === "string");
    default: return false;
  }
}

const blank = (v: string | undefined): boolean => (v ?? "").trim() === "";

/**
 * What an author still has to fill in before a section can be saved, or null when it is complete. `isBlock` only says a
 * block can be drawn; this also asks for the content a reader needs: no empty paragraph, card, step, answer or heading.
 */
export function completenessIssue(block: Block): string | null {
  switch (block.type) {
    case "text":
      return block.paragraphs.length === 0 || block.paragraphs.some(blank) ? "Write at least one paragraph, and no empty ones." : null;
    case "cards":
      return block.cards.some((c) => blank(c.title) || blank(c.body)) ? "Every card needs a title and some text." : null;
    case "tabs":
      return block.tabs.some((t) => blank(t.label) || t.paragraphs.length === 0 || t.paragraphs.some(blank)) ? "Every tab needs a name and some text." : null;
    case "steps":
      return block.steps.some((s) => blank(s.title) || blank(s.body)) ? "Every step needs a title and some text." : null;
    case "accordion":
      return block.items.some((i) => blank(i.label) || blank(i.detail)) ? "Every item needs something to tap and something it opens to." : null;
    case "table":
      return block.columns.some(blank) ? "Every column needs a heading." : null;
    case "callout":
      return blank(block.text) ? "Write the note." : null;
    case "quiz":
      return block.questions.some((q) => blank(q.q) || q.options.some(blank) || blank(q.why)) ? "Every question needs text, every answer needs text, and so does the reason the right answer is right." : null;
  }
}
