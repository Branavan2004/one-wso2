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

import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readBlock, type JourneyBlock } from "../blockShapes";
import JourneyBlockEditorDialog from "./JourneyBlockEditorDialog";

vi.setConfig({ testTimeout: 30_000 });

const sources = [{ contentId: "1", title: "Guide", truncated: false }, { contentId: "2", title: "FAQ", truncated: false }];
const block = (raw: unknown): JourneyBlock => readBlock(raw, 2) as JourneyBlock;

describe("editing a draft by hand", () => {
  it("saves a changed card, with its sources kept and one added by tick", async () => {
    const onSubmit = vi.fn().mockResolvedValue(null);
    render(<JourneyBlockEditorDialog block={block({ type: "cards", mode: "static", items: [{ title: "Fast", body: "Two days", sources: [1] }] })} sources={sources} onSubmit={onSubmit} onClose={vi.fn()} />);
    const title = screen.getByRole("textbox", { name: "Title" });
    await userEvent.clear(title);
    await userEvent.type(title, "Quick setup");
    await userEvent.click(screen.getByRole("button", { name: "FAQ" }));
    await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ type: "cards", items: [expect.objectContaining({ title: "Quick setup", body: "Two days", sources: [1, 2] })] })));
  });

  describe("tabs that are moved or removed", () => {
    const tabs = () => block({ type: "tabs", tabs: [{ label: "One", paragraphs: ["P1"], bullets: [], sources: [1] }, { label: "Two", paragraphs: ["P2"], bullets: [], sources: [1] }, { label: "Three", paragraphs: ["P3"], bullets: [], sources: [1] }] });
    const paragraphs = () => screen.getAllByRole("textbox", { name: "Paragraphs" }).map((t) => (t as HTMLTextAreaElement).value);

    it("shows each tab its own text after another tab is removed", async () => {
      render(<JourneyBlockEditorDialog block={tabs()} sources={sources} onSubmit={vi.fn()} onClose={vi.fn()} />);
      expect(paragraphs()).toEqual(["P1", "P2", "P3"]);
      await userEvent.click(screen.getByRole("button", { name: "Remove tab 1" }));
      expect(paragraphs()).toEqual(["P2", "P3"]);
    });

    it("shows each tab its own text after tabs are moved, and saves what is shown", async () => {
      const onSubmit = vi.fn().mockResolvedValue(null);
      render(<JourneyBlockEditorDialog block={tabs()} sources={sources} onSubmit={onSubmit} onClose={vi.fn()} />);
      await userEvent.click(screen.getByRole("button", { name: "Move tab 3 up" }));
      expect(paragraphs()).toEqual(["P1", "P3", "P2"]);
      await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ tabs: [expect.objectContaining({ label: "One", paragraphs: ["P1"] }), expect.objectContaining({ label: "Three", paragraphs: ["P3"] }), expect.objectContaining({ label: "Two", paragraphs: ["P2"] })] })));
    });

    it("keeps what is being typed, even a new line that is not a paragraph yet", async () => {
      render(<JourneyBlockEditorDialog block={tabs()} sources={sources} onSubmit={vi.fn()} onClose={vi.fn()} />);
      const first = screen.getAllByRole("textbox", { name: "Paragraphs" })[0];
      await userEvent.type(first, "{Enter}");
      expect((first as HTMLTextAreaElement).value).toBe("P1\n");
      await userEvent.type(first, "more");
      expect((first as HTMLTextAreaElement).value).toBe("P1\nmore");
    });

    it("edits one tab without touching the others", async () => {
      const onSubmit = vi.fn().mockResolvedValue(null);
      render(<JourneyBlockEditorDialog block={tabs()} sources={sources} onSubmit={onSubmit} onClose={vi.fn()} />);
      await userEvent.click(screen.getByRole("button", { name: "Remove tab 1" }));
      await userEvent.type(screen.getAllByRole("textbox", { name: "Paragraphs" })[0], " changed");
      await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ tabs: [expect.objectContaining({ label: "Two", paragraphs: ["P2 changed"] }), expect.objectContaining({ label: "Three", paragraphs: ["P3"] })] })));
    });
  });

  it("will not save while something is missing, and says what", async () => {
    render(<JourneyBlockEditorDialog block={block({ type: "cards", mode: "flip", items: [{ title: "T", body: "B", back: "Back", sources: [1] }] })} sources={sources} onSubmit={vi.fn()} onClose={vi.fn()} />);
    await userEvent.clear(screen.getByRole("textbox", { name: "Back of the card" }));
    expect(screen.getByText(/Every card needs a back/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save as the new draft" })).toBeDisabled();
  });

  it("shows the reason when the server refuses", async () => {
    const onSubmit = vi.fn().mockResolvedValue("The draft changed.");
    render(<JourneyBlockEditorDialog block={block({ type: "callout", kind: "info", text: "Note", sources: [1] })} sources={sources} onSubmit={onSubmit} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
    expect(await screen.findByText("The draft changed.")).toBeInTheDocument();
  });

  it("picks the right answer of a quiz question", async () => {
    const onSubmit = vi.fn().mockResolvedValue(null);
    render(<JourneyBlockEditorDialog block={block({ type: "quiz", passMark: 1, questions: [{ q: "Q?", options: ["a", "b"], answer: 0, why: "w", sources: [1] }] })} sources={sources} onSubmit={onSubmit} onClose={vi.fn()} />);
    await userEvent.click(screen.getAllByRole("radio")[1]);
    await userEvent.click(screen.getByRole("button", { name: "Save as the new draft" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ questions: [expect.objectContaining({ answer: 1 })] })));
  });
});
