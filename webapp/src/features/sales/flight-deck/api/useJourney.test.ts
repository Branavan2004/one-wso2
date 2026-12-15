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

import { describe, expect, it } from "vitest";
import { readJourney, readProductContents } from "./useJourney";

describe("readJourney", () => {
  it("reads a journey as the backend sends it", () => {
    const j = readJourney({
      product: { code: "sample", name: "Sample", status: "PUBLISHED" },
      stages: [{ key: "overview", number: "1.1", title: "Overview", question: "Why?", items: [{ item: { contentId: 3, name: "Deck", contentType: "slides", contentLink: "https://x.test" } }], sections: [{ id: 5, title: "Brief", block: { type: "text", paragraphs: ["a"] } }], sectionsRevision: "r7" }],
    });
    expect(j?.stages[0].materials[0].name).toBe("Deck");
    expect(j?.stages[0].sections[0]).toEqual({ id: 5, title: "Brief", block: { type: "text", paragraphs: ["a"] } });
    expect(j?.stages[0].sectionsRevision).toBe("r7");
    expect(j?.status).toBe("PUBLISHED");
  });
  it("skips entries it can't use instead of failing", () => {
    const j = readJourney({ product: { code: "s" }, stages: [{ nope: 1 }, { key: "a", items: [{ item: {} }], sections: [{ title: "no id" }] }] });
    expect(j?.stages).toHaveLength(1);
    expect(j?.stages[0].materials).toEqual([]);
    expect(j?.stages[0].sections).toEqual([]);
    expect(j?.status).toBe("DRAFT");
  });
  it("returns nothing for an answer that is not a journey", () => {
    expect(readJourney(null)).toBeNull();
    expect(readJourney({ message: "Product not found" })).toBeNull();
  });
});

describe("readProductContents", () => {
  it("reads a page of items and the total", () => {
    const page = readProductContents({ items: [{ contentId: 1, name: "A", contentType: "slides", contentLink: "https://x.test", tags: ["t", 5] }], total: 9 });
    expect(page.total).toBe(9);
    expect(page.items[0]).toEqual({ contentId: 1, name: "A", contentType: "slides", contentLink: "https://x.test", tags: ["t"] });
  });
  it("skips entries it can't use and falls back to what it has for the total", () => {
    expect(readProductContents({ items: [{ name: "no id" }] })).toEqual({ items: [], total: 0 });
    expect(readProductContents(null)).toEqual({ items: [], total: 0 });
  });
});

