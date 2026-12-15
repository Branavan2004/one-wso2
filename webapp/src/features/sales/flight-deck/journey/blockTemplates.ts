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

import type { Block, BlockType } from "./blocks";

export const BLOCK_LABEL: Record<BlockType, string> = {
  text: "Text",
  cards: "Cards",
  tabs: "Tabs",
  steps: "Steps",
  accordion: "Reveal list",
  table: "Table",
  callout: "Callout",
  quiz: "Knowledge check",
};

/** A valid starter block of each kind, for a section added by hand. */
export const BLOCK_TEMPLATE: Record<BlockType, Block> = {
  text: { type: "text", heading: "Heading", paragraphs: ["Write the text here."] },
  cards: { type: "cards", mode: "static", cards: [{ title: "Card title", body: "Card text." }] },
  tabs: { type: "tabs", tabs: [{ label: "Tab one", paragraphs: ["Tab text."] }] },
  steps: { type: "steps", mode: "stepper", steps: [{ title: "Step one", body: "Step text." }] },
  accordion: { type: "accordion", items: [{ label: "Question", detail: "Answer." }] },
  table: { type: "table", columns: ["Column one", "Column two"], rows: [["", ""]] },
  callout: { type: "callout", kind: "info", text: "Write the note here." },
  quiz: { type: "quiz", passMark: 1, questions: [{ q: "Question?", options: ["Right", "Wrong"], answer: 0, why: "Why it is right." }] },
};

export const BLOCK_TYPES = Object.keys(BLOCK_LABEL) as BlockType[];
