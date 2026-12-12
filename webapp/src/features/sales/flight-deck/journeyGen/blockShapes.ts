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

/** The fixed blocks a Sales Journey section is made of. The AI only fills them in as data; the page draws them, so nothing it writes can run as code. */

/** Numbers (from 1) of the linked contents a part of a block was written from. */
interface Sourced {
  sources: number[];
}

/** A paragraph or a bullet, with the numbers of the sources it was written from. */
export interface Part extends Sourced {
  text: string;
}
/** One card. */
export interface CardItem extends Sourced {
  title: string;
  body: string;
  tag?: string;
  bigNumber?: string;
  back?: string;
}
/** One tab: its name and its text. */
export interface TabItem extends Sourced {
  label: string;
  paragraphs: string[];
  bullets: string[];
}
/** One step of a stepper, or one slide of a deck. */
export interface StepItem extends Sourced {
  title: string;
  body: string;
}
/** One item of an accordion: a label that opens its detail. */
export interface AccordionItem extends Sourced {
  label: string;
  detail: string;
}
/** One row of a table: one cell for every column. */
export interface TableRow extends Sourced {
  cells: string[];
}
/** One quiz question: its options, the index of the right one (from 0) and why it is right. */
export interface QuizQuestion extends Sourced {
  q: string;
  options: string[];
  answer: number;
  why: string;
}

/** One content of a "contents only" section: a Library content (its title, address and kind are the content's, as they are now) or a link that exists only in the section. */
export interface MediaItem {
  kind: "content" | "link";
  contentId?: number;
  title: string;
  link: string;
  contentType: string;
  contentSubtype: string;
  /** The cover picture shown when the content can't be framed: a library picture, an image address, or nothing for the default. A Library content brings its own thumbnail. */
  picture: string;
  /** False for a Library content that is deleted or can't be opened by the reader (only an admin is sent one, to remove it). */
  available: boolean;
}

/** A block of a section as it is drawn: one of the fixed formats the AI or an admin writes. Never HTML. */
export type JourneyBlock =
  | ({ type: "text"; heading?: string; paragraphs: Part[]; bullets: Part[] } & Sourced)
  | ({ type: "cards"; mode: "static" | "flip" | "filter"; items: CardItem[] } & Sourced)
  | ({ type: "tabs"; tabs: TabItem[] } & Sourced)
  | ({ type: "steps"; mode: "deck" | "stepper"; items: StepItem[] } & Sourced)
  | ({ type: "accordion"; items: AccordionItem[] } & Sourced)
  | ({ type: "table"; columns: string[]; rows: TableRow[] } & Sourced)
  | ({ type: "callout"; kind: "info" | "internal" | "gap"; text: string } & Sourced)
  | ({ type: "quiz"; passMark: number; questions: QuizQuestion[] } & Sourced)
  | ({ type: "media"; items: MediaItem[] } & Sourced);

const MAX_TEXT = 2000;
const MAX_ITEMS = 30;

/** A text the server sent: trimmed and cut to the longest text allowed. Anything that is not a text is an empty text. */
export const asText = (value: unknown): string => (typeof value === "string" ? value.trim().slice(0, MAX_TEXT) : "");
const asOptional = (value: unknown): string | undefined => asText(value) || undefined;
/** A list the server sent, cut to the most items allowed. Anything that is not an array is an empty list. */
export const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value.slice(0, MAX_ITEMS) : []);
const asTexts = (value: unknown): string[] => asList(value).map(asText).filter(Boolean);
/** Whether a value is a plain object: not null and not an array. */
export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function readSources(value: unknown, sourceCount: number): number[] {
  const numbers = asList(value).filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= sourceCount);
  return [...new Set(numbers)].sort((a, b) => a - b);
}

/** Texts and the sources of each, which the server sends as two lists of the same length. */
function readParts(texts: unknown, sources: unknown, count: number): Part[] {
  const sourceLists = asList(sources);
  return asList(texts).flatMap((text, i): Part[] => {
    const t = asText(text);
    return t ? [{ text: t, sources: readSources(sourceLists[i], count) }] : [];
  });
}

const union = (lists: number[][]): number[] => [...new Set(lists.flat())].sort((a, b) => a - b);

/** One block as the server sent it, made safe to draw, or null when it can't be drawn. Nothing here trusts the shape: a wrong one is left out, never a crash. */
export function readBlock(raw: unknown, count: number): JourneyBlock | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case "text": {
      const paragraphs = readParts(raw.paragraphs, raw.paragraphSources, count);
      const bullets = readParts(raw.bullets, raw.bulletSources, count);
      if (!paragraphs.length && !bullets.length) return null;
      return { type: "text", heading: asOptional(raw.heading), paragraphs, bullets, sources: union([...paragraphs, ...bullets].map((p) => p.sources)) };
    }
    case "cards": {
      const items = asList(raw.items).filter(isRecord).map((c): CardItem => ({ title: asText(c.title), body: asText(c.body), tag: asOptional(c.tag), bigNumber: asOptional(c.bigNumber), back: asOptional(c.back), sources: readSources(c.sources, count) })).filter((c) => c.title);
      if (!items.length) return null;
      let mode: "static" | "flip" | "filter" = raw.mode === "flip" || raw.mode === "filter" ? raw.mode : "static";
      if (mode === "flip" && !items.every((c) => c.back)) mode = "static";
      if (mode === "filter" && new Set(items.map((c) => c.tag).filter(Boolean)).size < 2) mode = "static";
      return { type: "cards", mode, items, sources: union(items.map((c) => c.sources)) };
    }
    case "tabs": {
      const tabs = asList(raw.tabs).filter(isRecord).map((t): TabItem => ({ label: asText(t.label), paragraphs: asTexts(t.paragraphs), bullets: asTexts(t.bullets), sources: readSources(t.sources, count) })).filter((t) => t.label && (t.paragraphs.length || t.bullets.length));
      return tabs.length >= 2 ? { type: "tabs", tabs: tabs.slice(0, 6), sources: union(tabs.map((t) => t.sources)) } : null;
    }
    case "steps": {
      const items = asList(raw.items).filter(isRecord).map((s): StepItem => ({ title: asText(s.title), body: asText(s.body), sources: readSources(s.sources, count) })).filter((s) => s.title);
      return items.length >= 2 ? { type: "steps", mode: raw.mode === "deck" ? "deck" : "stepper", items, sources: union(items.map((s) => s.sources)) } : null;
    }
    case "accordion": {
      const items = asList(raw.items).filter(isRecord).map((i): AccordionItem => ({ label: asText(i.label), detail: asText(i.detail), sources: readSources(i.sources, count) })).filter((i) => i.label && i.detail);
      return items.length ? { type: "accordion", items, sources: union(items.map((i) => i.sources)) } : null;
    }
    case "table": {
      const columns = asList(raw.columns).map(asText);
      if (columns.length < 2 || columns.some((c) => !c)) return null;
      const rowSources = asList(raw.rowSources);
      const rows = asList(raw.rows).flatMap((r, i): TableRow[] => {
        const cells = Array.isArray(r) ? (r as unknown[]).map(asText) : [];
        return cells.length === columns.length && cells.some(Boolean) ? [{ cells, sources: readSources(rowSources[i], count) }] : [];
      });
      return rows.length ? { type: "table", columns, rows, sources: union(rows.map((r) => r.sources)) } : null;
    }
    case "callout": {
      const text = asText(raw.text);
      const kind = raw.kind === "internal" || raw.kind === "gap" ? raw.kind : "info";
      return text ? { type: "callout", kind, text, sources: readSources(raw.sources, count) } : null;
    }
    case "quiz": {
      const questions = asList(raw.questions).filter(isRecord).flatMap((q): QuizQuestion[] => {
        const options = asTexts(q.options).slice(0, 4);
        const answer = Number.isInteger(q.answer) ? (q.answer as number) : -1;
        const text = asText(q.q);
        const why = asText(q.why);
        return text && why && options.length >= 2 && answer >= 0 && answer < options.length ? [{ q: text, options, answer, why, sources: readSources(q.sources, count) }] : [];
      });
      if (!questions.length) return null;
      const passMark = Number.isInteger(raw.passMark) ? Math.min(Math.max(raw.passMark as number, 0), questions.length) : questions.length;
      return { type: "quiz", passMark, questions, sources: union(questions.map((q) => q.sources)) };
    }
    case "media": {
      const items = asList(raw.items).filter(isRecord).flatMap((i): MediaItem[] => {
        const title = asText(i.title);
        const link = asText(i.link);
        if (i.kind === "link") return title && link ? [{ kind: "link", title, link, contentType: "", contentSubtype: "", picture: asText(i.picture), available: true }] : [];
        const id = typeof i.contentId === "string" ? Number(i.contentId) : typeof i.contentId === "number" ? i.contentId : NaN;
        if (i.kind !== "content" || !Number.isInteger(id) || id < 1) return [];
        return [{ kind: "content", contentId: id, title: title || `Content ${id}`, link, contentType: asText(i.contentType), contentSubtype: asText(i.contentSubtype), picture: asText(i.picture), available: i.available !== false }];
      });
      return items.length ? { type: "media", items, sources: [] } : null;
    }
    default:
      return null;
  }
}

/** The blocks of a section, in order, as many as can be drawn. */
export function readBlocks(raw: unknown, count: number): JourneyBlock[] {
  return asList(raw).map((b) => readBlock(b, count)).filter((b): b is JourneyBlock => b !== null);
}
