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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.setConfig({ testTimeout: 30_000 });

const mocks = vi.hoisted(() => ({
  sizes: { data: undefined as unknown, isPending: false, isError: false, error: null as unknown, refetch: vi.fn() },
  summarize: vi.fn(),
  summarizePending: false,
  signatures: [] as string[],
  onWrite: vi.fn(),
  onNotice: vi.fn(),
  onClose: vi.fn(),
}));
vi.mock("../useJourney", () => ({
  useJourneySizePlan: (_id: number, signature: string) => { mocks.signatures.push(signature); return mocks.sizes; },
  useSummarizeJourneyContents: () => ({ mutateAsync: mocks.summarize, isPending: mocks.summarizePending }),
}));

import { HttpError } from "@api/http";
import JourneySizeDialog from "./JourneySizeDialog";
import { readAdminSection, type AdminSection, type SizePlan } from "../journeyTypes";

const content = (contentId: number, title: string, chars: number, over: Record<string, unknown> = {}) => ({ contentId, title, chars, state: "full", effectiveChars: chars, minChars: 3000, canSummarize: true, ...over });
const sizePlan = (contents: ReturnType<typeof content>[], over: Partial<SizePlan> = {}): SizePlan => {
  const fullTotal = contents.reduce((n, c) => n + c.chars, 0);
  return { limit: 400000, fullTotal, effectiveTotal: contents.reduce((n, c) => n + c.effectiveChars, 0), usesSummaries: fullTotal > 400000, fits: false, contents: contents as SizePlan["contents"], ...over };
};
const THREE = [content(1, "Pricing Guide", 100000), content(2, "Product Deck", 300000), content(3, "Security Whitepaper", 500000)];
const section = (summaries: unknown[] = []): AdminSection => readAdminSection({ sectionId: 5, stage: "product", title: "What it is", sortOrder: 0, contents: THREE.map((c) => ({ contentId: c.contentId, title: c.title })), status: "empty", draft: null, published: null, summaries }) as AdminSection;

const show = (s: AdminSection = section()) => render(<JourneySizeDialog section={s} onWrite={mocks.onWrite} onNotice={mocks.onNotice} onClose={mocks.onClose} />);

beforeEach(() => {
  [mocks.summarize, mocks.onWrite, mocks.onNotice, mocks.onClose, mocks.sizes.refetch].forEach((m) => m.mockReset());
  mocks.summarize.mockResolvedValue(undefined);
  mocks.summarizePending = false;
  mocks.signatures = [];
  Object.assign(mocks.sizes, { data: sizePlan(THREE), isPending: false, isError: false, error: null });
});

describe("the contents that are too long together", () => {
  it("says how long they are and that they are too long, and lists them longest first", () => {
    show();
    expect(screen.getByText(/Together the linked contents have 900,000 characters, and the AI can read 400,000 at most/)).toBeInTheDocument();
    const names = within(screen.getByRole("list", { name: "Linked contents, longest first" })).getAllByRole("listitem").map((li) => li.textContent);
    expect(names[0]).toMatch(/Security Whitepaper.*500,000 characters · about 167 pages/);
    expect(names[1]).toMatch(/Product Deck/);
    expect(names[2]).toMatch(/Pricing Guide/);
  });

  it("starts with nothing chosen and nothing to start", () => {
    show();
    screen.getAllByRole("checkbox").forEach((box) => expect(box).not.toBeChecked());
    expect(screen.getByRole("button", { name: "Summarise selected" })).toBeDisabled();
  });

  it("shows what each chosen content would become, before anything is sent", async () => {
    show();
    await userEvent.click(screen.getByRole("checkbox", { name: /Product Deck/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Security Whitepaper/ }));
    expect(screen.getByText(/Product Deck: from 300,000 to about 150,000 characters \(about 25,000 words\)/)).toBeInTheDocument();
    expect(screen.getByText(/Security Whitepaper: from 500,000 to about 150,000 characters/)).toBeInTheDocument();
    expect(screen.getByText(/Afterwards the AI reads about 400,000 of 400,000 characters/)).toBeInTheDocument();
    expect(screen.getByText(/It reads about 800,000 characters of text to do this/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Summarise 2 selected" })).toBeEnabled();
    expect(mocks.summarize).not.toHaveBeenCalled();
  });

  it("says why a choice cannot work and keeps the button off", async () => {
    show();
    await userEvent.click(screen.getByRole("checkbox", { name: /Security Whitepaper/ }));
    expect(screen.getByText(/already use all 400,000 characters/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Summarise 1 selected" })).toBeDisabled();
  });

  it("sends the chosen contents, and tells the admin it carries on without them", async () => {
    show();
    await userEvent.click(screen.getByRole("checkbox", { name: /Product Deck/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Security Whitepaper/ }));
    await userEvent.click(screen.getByRole("button", { name: "Summarise 2 selected" }));
    await waitFor(() => expect(mocks.summarize).toHaveBeenCalledWith({ sectionId: 5, contentIds: [2, 3] }));
    expect(mocks.onNotice).toHaveBeenCalledWith(expect.stringMatching(/carries on in the background/), "success");
  });

  it("shows the reason when summarising cannot be started", async () => {
    mocks.summarize.mockRejectedValue(new HttpError("https://x", 409, JSON.stringify({ message: "The AI is writing this section. Wait for it to finish." })));
    show();
    await userEvent.click(screen.getByRole("checkbox", { name: /Product Deck/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Security Whitepaper/ }));
    await userEvent.click(screen.getByRole("button", { name: "Summarise 2 selected" }));
    expect(await screen.findByText("The AI is writing this section. Wait for it to finish.")).toBeInTheDocument();
  });

  it("does not let a content that is too long to summarise be chosen, and says so", () => {
    mocks.sizes.data = sizePlan([content(1, "Huge Archive", 2500000, { canSummarize: false }), content(2, "Product Deck", 300000)]);
    show();
    expect(screen.getByRole("checkbox", { name: /Huge Archive/ })).toBeDisabled();
    expect(screen.getByText(/Too long to summarise: split it into smaller contents/)).toBeInTheDocument();
  });

  it("shows the progress of a summary being made, and turns choosing off", () => {
    show(section([{ contentId: 3, status: "summarizing", sourceChars: 500000, targetChars: 150000, partsDone: 3, partsTotal: 8, errorMessage: null }]));
    expect(screen.getByText("Summarising: 3 of 8 parts")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Summarising Security Whitepaper" })).toHaveAttribute("aria-valuenow", "38");
    expect(screen.getByText(/You can close this window: it carries on in the background/)).toBeInTheDocument();
    screen.getAllByRole("checkbox").forEach((box) => expect(box).toBeDisabled());
    expect(screen.getByRole("button", { name: "Summarise selected" })).toBeDisabled();
  });

  it("asks for a new size check when a summary starts or finishes, not at every part", () => {
    const { rerender } = show(section([{ contentId: 3, status: "summarizing", partsDone: 1, partsTotal: 8 }]));
    rerender(<JourneySizeDialog section={section([{ contentId: 3, status: "summarizing", partsDone: 5, partsTotal: 8 }])} onWrite={mocks.onWrite} onNotice={mocks.onNotice} onClose={mocks.onClose} />);
    rerender(<JourneySizeDialog section={section([{ contentId: 3, status: "ready", summaryChars: 150000, partsDone: 8, partsTotal: 8 }])} onWrite={mocks.onWrite} onNotice={mocks.onNotice} onClose={mocks.onClose} />);
    expect([...new Set(mocks.signatures)]).toEqual(["3:summarizing:0", "3:ready:150000"]);
  });

  it("says when it fits with the summaries, and offers to write", async () => {
    mocks.sizes.data = sizePlan([content(1, "Pricing Guide", 100000), content(2, "Product Deck", 300000, { state: "summarized", effectiveChars: 150000 }), content(3, "Security Whitepaper", 500000, { state: "summarized", effectiveChars: 150000 })], { effectiveTotal: 400000, fits: true });
    show(section([{ contentId: 2, status: "ready", sourceChars: 300000, summaryChars: 150000, partsDone: 3, partsTotal: 3 }, { contentId: 3, status: "ready", sourceChars: 500000, summaryChars: 150000, partsDone: 5, partsTotal: 5 }]));
    expect(screen.getByText(/Everything fits now: the AI will read about 400,000 of 400,000 characters, using the summaries below/)).toBeInTheDocument();
    expect(screen.getAllByText("Summary of 150,000 characters")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Write it with AI" }));
    expect(mocks.onClose).toHaveBeenCalled();
    expect(mocks.onWrite).toHaveBeenCalledTimes(1);
  });

  it("says when nothing needs to be summarised", () => {
    mocks.sizes.data = sizePlan([content(1, "Pricing Guide", 100000)], { fits: true });
    show();
    expect(screen.getByText(/These contents fit whole: 100,000 of 400,000 characters. Nothing needs to be summarised/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Summarise/ })).not.toBeInTheDocument();
  });

  it("says why a summary could not be made, and shows that a summary is out of date", () => {
    mocks.sizes.data = sizePlan([content(1, "Pricing Guide", 100000, { state: "stale" }), content(2, "Product Deck", 300000), content(3, "Security Whitepaper", 500000)]);
    show(section([{ contentId: 3, status: "failed", partsDone: 2, partsTotal: 8, errorMessage: "The AI is busy with other sections." }]));
    expect(screen.getByText("Security Whitepaper: The AI is busy with other sections.")).toBeInTheDocument();
    expect(screen.getByText("Summary out of date")).toBeInTheDocument();
    expect(screen.getByText("Not summarised")).toBeInTheDocument();
  });

  it("waits while the sizes are being checked, and offers a retry when they cannot be", async () => {
    mocks.sizes.data = undefined;
    mocks.sizes.isPending = true;
    const { unmount } = show();
    expect(screen.getByLabelText("Checking how long the contents are")).toBeInTheDocument();
    unmount();
    Object.assign(mocks.sizes, { isPending: false, isError: true, error: new HttpError("https://x", 503, JSON.stringify({ message: "Couldn't check how long the contents are. Try again in a moment." })) });
    show();
    expect(screen.getByText("Couldn't check how long the contents are. Try again in a moment.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.sizes.refetch).toHaveBeenCalled();
  });

  it("closes", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(mocks.onClose).toHaveBeenCalled();
  });
});
