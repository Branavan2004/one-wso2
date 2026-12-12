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
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import JourneyBlocks from "./JourneyBlocks";
import { readBlock, type JourneyBlock } from "./blockShapes";
import type { JourneySource } from "./journeyTypes";
import { sourceHref } from "./SourceLinks";

vi.setConfig({ testTimeout: 20_000 });

const SOURCES: JourneySource[] = [
  { contentId: "12", title: "Guide", truncated: false, path: "/products/apim", sectionId: 7 },
  { contentId: "13", title: "Sheet", truncated: false },
];
const block = (raw: unknown): JourneyBlock => readBlock(raw, 2) as JourneyBlock;
const show = (blocks: JourneyBlock[], showSources = true, sources = SOURCES) =>
  render(<MemoryRouter><JourneyBlocks blocks={blocks} sources={sources} showSources={showSources} idPrefix="t" /></MemoryRouter>);

describe("every format is drawn", () => {
  it("text: heading, paragraphs and bullets", () => {
    show([block({ type: "text", heading: "Why", paragraphs: ["Para one"], paragraphSources: [[1]], bullets: ["A point"], bulletSources: [[2]] })]);
    expect(screen.getByRole("heading", { name: "Why" })).toBeInTheDocument();
    expect(screen.getByText("Para one")).toBeInTheDocument();
    expect(screen.getByText("A point")).toBeInTheDocument();
  });

  it("cards: shown, flipped and filtered", async () => {
    const user = userEvent.setup();
    const { unmount } = show([block({ type: "cards", mode: "flip", items: [{ title: "Speed", body: "Fast", back: "Weeks", sources: [1] }] })]);
    await user.click(screen.getByRole("button", { name: /Speed: show the back/ }));
    expect(screen.getByText("Weeks")).toBeInTheDocument();
    unmount();
    show([block({ type: "cards", mode: "filter", items: [{ title: "One", tag: "bank", sources: [1] }, { title: "Two", tag: "retail", sources: [1] }] })]);
    await user.click(screen.getByRole("button", { name: "retail" }));
    expect(screen.queryByText("One")).not.toBeInTheDocument();
    expect(screen.getByText("Two")).toBeInTheDocument();
  });

  it("tabs: the first tab, then the one chosen", async () => {
    show([block({ type: "tabs", tabs: [{ label: "A", paragraphs: ["First tab"], sources: [1] }, { label: "B", paragraphs: ["Second tab"], sources: [2] }] })]);
    expect(screen.getByText("First tab")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "B" }));
    expect(screen.getByText("Second tab")).toBeInTheDocument();
  });

  it("steps: a stepper and a deck move on and back", async () => {
    show([block({ type: "steps", mode: "deck", items: [{ title: "First", sources: [1] }, { title: "Second", sources: [1] }] })]);
    expect(screen.getByText("First")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Second")).toBeInTheDocument();
    expect(screen.queryByText("First")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("First")).toBeInTheDocument();
    expect(screen.queryByText("Second")).not.toBeInTheDocument();
  });

  it("steps: a stepper opens the step that is chosen, and its tab controls the panel it opens", async () => {
    show([block({ type: "steps", mode: "stepper", items: [{ title: "First", sources: [1] }, { title: "Second", sources: [1] }, { title: "Third", sources: [1] }] })]);
    expect(screen.getByText("First")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Step 3: Third" }));
    expect(screen.getByText("Third")).toBeInTheDocument();
    expect(screen.queryByText("First")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Step 3: Third" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", screen.getByRole("tab", { name: "Step 3: Third" }).id);
    await userEvent.click(screen.getByRole("tab", { name: "Step 1: First" }));
    expect(screen.getByText("First")).toBeInTheDocument();
    expect(screen.queryByText("Third")).not.toBeInTheDocument();
  });

  it("steps: the stepper is one Tab stop, the arrows move focus without opening a step, and Enter opens it", async () => {
    show([block({ type: "steps", mode: "stepper", items: [{ title: "First", sources: [1] }, { title: "Second", sources: [1] }, { title: "Third", sources: [1] }] })]);
    const step = (n: number, title: string) => screen.getByRole("tab", { name: `Step ${n}: ${title}` });
    expect(screen.getAllByRole("tab").filter((t) => t.getAttribute("tabindex") === "0")).toEqual([step(1, "First")]);
    step(1, "First").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(step(2, "Second")).toHaveFocus();
    expect(screen.getByText("First")).toBeInTheDocument();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(step(1, "First")).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(step(3, "Third")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByText("Third")).toBeInTheDocument();
    expect(step(3, "Third")).toHaveAttribute("tabindex", "0");
  });

  it("accordion, table and callout", async () => {
    show([
      block({ type: "accordion", items: [{ label: "Heard", detail: "Means this", sources: [1] }] }),
      block({ type: "table", columns: ["Say", "Instead"], rows: [["a", "b"]], rowSources: [[1]] }),
      block({ type: "callout", kind: "gap", text: "Pricing is missing" }),
    ]);
    expect(screen.getByText("Heard")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Say" })).toBeInTheDocument();
    expect(screen.getByRole("note", { name: "Gap in the sources" })).toHaveTextContent("Pricing is missing");
  });
});

describe("a section whose content is replaced", () => {
  const draw = (blocks: JourneyBlock[]) => <MemoryRouter><JourneyBlocks blocks={blocks} sources={SOURCES} showSources={false} idPrefix="admin-5-draft" /></MemoryRouter>;

  it("starts its tabs again, instead of showing the chosen tab of the old content", async () => {
    const old = block({ type: "tabs", tabs: [{ label: "A", paragraphs: ["Old first"], sources: [1] }, { label: "B", paragraphs: ["Old second"], sources: [2] }] });
    const replaced = block({ type: "tabs", tabs: [{ label: "X", paragraphs: ["New first"], sources: [1] }, { label: "Y", paragraphs: ["New second"], sources: [2] }, { label: "Z", paragraphs: ["New third"], sources: [1] }] });
    const { rerender } = render(draw([old]));
    await userEvent.click(screen.getByRole("tab", { name: "B" }));
    rerender(draw([replaced]));
    expect(screen.getByRole("tab", { name: "X" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("New first")).toBeInTheDocument();
  });

  it("forgets the answers of a knowledge check that was written again, so a missing answer is never counted as given", async () => {
    const one = block({ type: "quiz", passMark: 1, questions: [{ q: "First?", options: ["Right", "Wrong"], answer: 0, why: "w", sources: [1] }] });
    const two = block({ type: "quiz", passMark: 1, questions: [{ q: "First?", options: ["Right", "Wrong"], answer: 0, why: "w", sources: [1] }, { q: "Second?", options: ["Yes", "No"], answer: 1, why: "w", sources: [1] }] });
    const { rerender } = render(draw([one]));
    await userEvent.click(screen.getByRole("radio", { name: "Right" }));
    rerender(draw([two]));
    expect(screen.getByRole("button", { name: "Check my answers" })).toBeDisabled();
    screen.getAllByRole("radio").forEach((r) => expect(r).not.toBeChecked());
  });

  it("keeps what the reader did while the same content is drawn again", async () => {
    const tabs = block({ type: "tabs", tabs: [{ label: "A", paragraphs: ["First"], sources: [1] }, { label: "B", paragraphs: ["Second"], sources: [2] }] });
    const { rerender } = render(draw([tabs]));
    await userEvent.click(screen.getByRole("tab", { name: "B" }));
    rerender(draw([block({ type: "tabs", tabs: [{ label: "A", paragraphs: ["First"], sources: [1] }, { label: "B", paragraphs: ["Second"], sources: [2] }] })]));
    expect(screen.getByRole("tab", { name: "B" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("the knowledge check", () => {
  const quiz = block({ type: "quiz", passMark: 1, questions: [{ q: "Which?", options: ["Right", "Wrong"], answer: 0, why: "Because it is.", sources: [1] }] });

  it("can't be checked until every question is answered, then says how it went and why", async () => {
    show([quiz], false);
    const check = screen.getByRole("button", { name: "Check my answers" });
    expect(check).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: "Wrong" }));
    await userEvent.click(check);
    expect(screen.getByText("Not quite. The answer is: Right")).toBeInTheDocument();
    expect(screen.getByText("Because it is.")).toBeInTheDocument();
    expect(screen.getByText(/You got 0 of 1 right\. You need 1 to pass\./)).toBeInTheDocument();
  });

  it("passes with the right answer, and can be tried again", async () => {
    show([quiz], false);
    await userEvent.click(screen.getByRole("radio", { name: "Right" }));
    await userEvent.click(screen.getByRole("button", { name: "Check my answers" }));
    expect(screen.getByText(/You got 1 of 1 right\. You passed\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("button", { name: "Check my answers" })).toBeDisabled();
  });
});

describe("the sources", () => {
  const text = block({ type: "text", heading: "Why", paragraphs: ["Para one", "Para two"], paragraphSources: [[1], [2]] });

  it("are shown under each part, and again as a list at the bottom, when they are on", () => {
    show([text]);
    expect(screen.getAllByRole("group", { name: "Sources" })).toHaveLength(2);
    const list = screen.getByRole("region", { name: "Sources of this section" });
    expect(within(list).getByText("Guide")).toBeInTheDocument();
    expect(within(list).getByText("Sheet")).toBeInTheDocument();
  });

  it("are not shown at all when they are off", () => {
    show([text], false);
    expect(screen.queryByRole("group", { name: "Sources" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Sources of this section" })).not.toBeInTheDocument();
  });

  it("link to the content on its page, and are plain text when its place is not known", () => {
    show([text]);
    const link = screen.getAllByRole("link", { name: /Guide/ })[0];
    expect(link.getAttribute("href")).toBe("/sales/flight-deck/library/page?path=%2Fproducts%2Fapim&contentId=12&sectionId=7");
    expect(screen.queryByRole("link", { name: /Sheet/ })).not.toBeInTheDocument();
  });

  it("names no source that does not exist", () => {
    show([block({ type: "callout", kind: "info", text: "A note", sources: [1] })], true, []);
    expect(screen.queryByRole("group", { name: "Sources" })).not.toBeInTheDocument();
  });

  it("make a link only from a plain content id", () => {
    expect(sourceHref({ contentId: "12", title: "x", truncated: false })).toBeNull();
    expect(sourceHref({ contentId: "x", title: "x", truncated: false, path: "/p" })).toBe("/sales/flight-deck/library/page?path=%2Fp");
    expect(sourceHref({ contentId: "5", title: "x", truncated: false, path: "/p" })).toBe("/sales/flight-deck/library/page?path=%2Fp&contentId=5");
  });
});
