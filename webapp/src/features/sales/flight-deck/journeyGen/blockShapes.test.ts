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
import { readBlock, readBlocks } from "./blockShapes";

const GOOD: Record<string, unknown> = {
  text: { type: "text", heading: "Why", paragraphs: ["a", "b"], paragraphSources: [[1], [2]], bullets: ["c"], bulletSources: [[1, 2]] },
  cards: { type: "cards", mode: "static", items: [{ title: "One", body: "x", bigNumber: "40%", sources: [1] }] },
  tabs: { type: "tabs", tabs: [{ label: "A", paragraphs: ["p"], sources: [1] }, { label: "B", bullets: ["q"], sources: [2] }] },
  steps: { type: "steps", mode: "deck", items: [{ title: "First", body: "a", sources: [1] }, { title: "Second", sources: [2] }] },
  accordion: { type: "accordion", items: [{ label: "Heard", detail: "Means", sources: [1] }] },
  table: { type: "table", columns: ["Say", "Instead of"], rows: [["a", "b"]], rowSources: [[1]] },
  callout: { type: "callout", kind: "internal", text: "Not for customers.", sources: [1] },
  quiz: { type: "quiz", passMark: 1, questions: [{ q: "Which?", options: ["Right", "Wrong"], answer: 0, why: "Because.", sources: [1] }] },
};

describe("reading a block", () => {
  it.each(Object.keys(GOOD))("reads a %s block", (type) => {
    const block = readBlock(GOOD[type], 2);
    expect(block?.type).toBe(type);
    expect(block?.sources.length).toBeGreaterThan(0);
  });

  it("keeps the sources of each part, and the block's are all of them once and in order", () => {
    const block = readBlock(GOOD.text, 2);
    expect(block).toMatchObject({ paragraphs: [{ text: "a", sources: [1] }, { text: "b", sources: [2] }], bullets: [{ text: "c", sources: [1, 2] }], sources: [1, 2] });
  });

  it("leaves out a source number that points at no linked content", () => {
    expect(readBlock(GOOD.accordion, 0)?.sources).toEqual([]);
    expect(readBlock({ ...(GOOD.accordion as object), items: [{ label: "a", detail: "b", sources: [1, 9, 1.5, "x"] }] }, 2)).toMatchObject({ items: [{ sources: [1] }] });
  });

  it.each([null, "x", 5, [], {}, { type: "script" }, { type: "text", paragraphs: [] }, { type: "cards", items: [] }, { type: "tabs", tabs: [{ label: "A", paragraphs: ["p"] }] }, { type: "steps", items: [{ title: "a" }] }, { type: "table", columns: ["a"], rows: [["x"]] }, { type: "callout", text: "" }, { type: "quiz", questions: [] }])("can't draw %j", (raw) => {
    expect(readBlock(raw, 2)).toBeNull();
  });

  it("falls back to plain cards when a flip has no back on every card, or a filter has fewer than two tags", () => {
    expect(readBlock({ type: "cards", mode: "flip", items: [{ title: "a", back: "b" }, { title: "c" }] }, 1)).toMatchObject({ mode: "static" });
    expect(readBlock({ type: "cards", mode: "filter", items: [{ title: "a", tag: "x" }, { title: "c", tag: "x" }] }, 1)).toMatchObject({ mode: "static" });
    expect(readBlock({ type: "cards", mode: "flip", items: [{ title: "a", back: "b" }] }, 1)).toMatchObject({ mode: "flip" });
  });

  it("drops a table row with the wrong number of cells, and a question whose answer is not one of its options", () => {
    expect(readBlock({ type: "table", columns: ["a", "b"], rows: [["x", "y"], ["only"]], rowSources: [[1], [1]] }, 1)).toMatchObject({ rows: [{ cells: ["x", "y"] }] });
    expect(readBlock({ type: "quiz", questions: [{ q: "a", options: ["x", "y"], answer: 2, why: "w" }, { q: "b", options: ["x", "y"], answer: 1, why: "w" }] }, 1)).toMatchObject({ questions: [{ q: "b" }] });
  });

  it("keeps the pass mark within the number of questions", () => {
    expect(readBlock({ ...(GOOD.quiz as object), passMark: 99 }, 1)).toMatchObject({ passMark: 1 });
  });

  it("treats html as plain text, and cuts a very long text", () => {
    const block = readBlock({ type: "callout", kind: "info", text: `<script>alert(1)</script>${"x".repeat(5000)}`, sources: [1] }, 1);
    expect(block).toMatchObject({ type: "callout" });
    expect((block as { text: string }).text).toHaveLength(2000);
  });

  it("reads a list of blocks, leaving out the ones that can't be drawn", () => {
    expect(readBlocks([GOOD.text, { type: "script" }, GOOD.callout], 2)).toHaveLength(2);
    expect(readBlocks("x", 2)).toEqual([]);
  });
});

describe("a contents-only section", () => {
  const item = (over: Record<string, unknown> = {}) => ({ kind: "content", contentId: "12", title: "Intro video", link: "https://www.youtube.com/watch?v=abcdefghijk", contentType: "youtube", contentSubtype: "", available: true, ...over });

  it("reads Library contents and links, in order", () => {
    const block = readBlock({ type: "media", items: [item(), { kind: "link", title: "Demo", link: "https://vimeo.com/123456", picture: "scene:radar" }] }, 0);
    expect(block).toEqual({
      type: "media",
      sources: [],
      items: [
        { kind: "content", contentId: 12, title: "Intro video", link: "https://www.youtube.com/watch?v=abcdefghijk", contentType: "youtube", contentSubtype: "", picture: "", available: true },
        { kind: "link", title: "Demo", link: "https://vimeo.com/123456", contentType: "", contentSubtype: "", picture: "scene:radar", available: true },
      ],
    });
  });

  it("reads a content that is not available any more as one, so an admin can remove it", () => {
    const block = readBlock({ type: "media", items: [item({ available: false, link: "", contentType: "" })] }, 0);
    expect(block).toMatchObject({ items: [{ available: false, link: "" }] });
  });

  it("names a content with no title by its number", () => {
    expect(readBlock({ type: "media", items: [item({ title: "" })] }, 0)).toMatchObject({ items: [{ title: "Content 12" }] });
  });

  it("leaves out an item that is not one: no id, a link with no address or title, an unknown kind", () => {
    const block = readBlock({ type: "media", items: [item({ contentId: "x" }), item({ contentId: 0 }), { kind: "link", title: "No address" }, { kind: "link", link: "https://a.example.com" }, { kind: "film", title: "x", link: "https://a.example.com" }, null, item()] }, 0);
    expect(block).toMatchObject({ items: [{ contentId: 12 }] });
    expect((block as { items: unknown[] }).items).toHaveLength(1);
  });

  it("is nothing to draw when no item can be read", () => {
    expect(readBlock({ type: "media", items: [] }, 0)).toBeNull();
    expect(readBlock({ type: "media" }, 0)).toBeNull();
    expect(readBlock({ type: "media", items: "oops" }, 0)).toBeNull();
  });

  it("reads the cover picture of a link and of a Library content, and none as the default", () => {
    const block = readBlock({ type: "media", items: [{ kind: "link", title: "A", link: "https://a.example.com", picture: "https://img.example.com/a.png" }, { kind: "link", title: "B", link: "https://b.example.com" }, item({ picture: "scene:deck" })] }, 0);
    expect((block as { items: { picture: string }[] }).items.map((i) => i.picture)).toEqual(["https://img.example.com/a.png", "", "scene:deck"]);
  });

  it("takes a number as the id too", () => {
    expect(readBlock({ type: "media", items: [item({ contentId: 12 })] }, 0)).toMatchObject({ items: [{ contentId: 12 }] });
  });
});
