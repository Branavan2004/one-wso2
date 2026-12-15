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

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@api/http";
import type { Journey } from "../journey/journeyTypes";

// Stand-ins for the data hooks: they pull Asgardeo in, which does not resolve under vitest's ESM loader.
const mocks = vi.hoisted(() => ({
  gate: { isAdmin: false, isError: false, retry: vi.fn() },
  contents: { isPending: false, isError: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn(), refetch: vi.fn(), data: { pages: [{ items: [] as unknown[], total: 0 }] } },
  query: { isPending: false, isError: false, data: null as unknown, refetch: () => undefined },
  editor: {
    pending: false, error: null as Error | null, reset: () => undefined,
    saveSections: vi.fn(() => Promise.resolve()), addStage: vi.fn(() => Promise.resolve()), updateStage: vi.fn(() => Promise.resolve()),
    removeStage: vi.fn(() => Promise.resolve()), orderStages: vi.fn(() => Promise.resolve()), setMaterials: vi.fn(() => Promise.resolve()), setStatus: vi.fn(() => Promise.resolve()),
  },
}));
vi.mock("../admin/useFlightDeckAdminGate", () => ({ useFlightDeckAdminGate: () => mocks.gate }));
vi.mock("../api/useJourney", () => ({ useJourney: () => mocks.query, useJourneyEditor: () => mocks.editor, useProductContents: () => mocks.contents }));
vi.mock("../admin/useAdminContent", () => ({ useAdminContentPicker: () => ({ isPending: false, isError: false, data: { pages: [{ items: [{ contentId: 7, description: "Sample deck", contentType: "slides" }] }] }, hasNextPage: false }) }));

import JourneyPage from "./JourneyPage";

const stage = (key: string, over = {}) => ({ key, number: "1", title: key, question: null, summary: null, internalOnly: false, materials: [], sections: [], sectionsRevision: `rev-${key}`, ...over });
const journey: Journey = {
  code: "sample", name: "Sample product", status: "PUBLISHED",
  stages: [
    stage("overview", { title: "Overview", number: "1.1", question: "What is it?", materials: [{ contentId: 7, name: "Sample deck", contentType: "slides", contentLink: "https://x.test/d", note: null }],
      sections: [{ id: 1, title: "In brief", block: { type: "text", paragraphs: ["Short."] } }, { id: 2, title: "Check", block: { type: "callout", kind: "gap", text: "No pricing yet." } }] }),
    stage("pricing", { title: "Pricing", number: "8" }),
  ],
};

const ui = (url: string) => (
  <MemoryRouter initialEntries={[url]}><Routes><Route path="/journey/:product/:stage?" element={<JourneyPage />} /><Route path="/sales/flight-deck/journey/:product/:stage?" element={<JourneyPage />} /></Routes></MemoryRouter>
);
const at = (url: string) => render(ui(url));

beforeEach(() => {
  mocks.gate.isAdmin = false;
  mocks.gate.isError = false;
  mocks.contents.data = { pages: [{ items: [], total: 0 }] };
  mocks.query = { isPending: false, isError: false, data: journey, refetch: () => undefined };
  mocks.editor.pending = false;
  mocks.editor.error = null;
  for (const f of [mocks.editor.saveSections, mocks.editor.addStage, mocks.editor.removeStage, mocks.editor.orderStages, mocks.editor.setMaterials]) f.mockClear();
});

describe("journey page", () => {
  it("shows the stage, its materials and its sections", () => {
    at("/journey/sample/overview");
    expect(screen.getByRole("heading", { level: 1, name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sample deck" })).toHaveAttribute("href", "https://x.test/d");
    expect(screen.getByRole("heading", { level: 2, name: "In brief" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Pricing/ })).toHaveLength(2);
  });
  it("opens the first stage when none is in the address", () => {
    at("/journey/sample");
    expect(screen.getByRole("heading", { level: 1, name: "Overview" })).toBeInTheDocument();
  });
  it("says so when a stage has nothing in it", () => {
    at("/journey/sample/pricing");
    expect(screen.getByText("Nothing has been added to this stage yet.")).toBeInTheDocument();
  });
  it("says there is no journey when the product has none", () => {
    mocks.query = { ...mocks.query, data: null };
    at("/journey/nope/overview");
    expect(screen.getByText(/no sales journey here yet/)).toBeInTheDocument();
  });
  it("lets an admin add a stage to a journey whose last stage was removed", async () => {
    mocks.gate.isAdmin = true;
    mocks.query = { ...mocks.query, data: { ...journey, stages: [] } };
    at("/journey/sample");
    expect(screen.getByText(/Sample product has no stages yet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add a stage" }));
    await userEvent.type(screen.getByLabelText("Title"), "Overview");
    await userEvent.type(screen.getByLabelText("Number shown on the path"), "1");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.editor.addStage).toHaveBeenCalledWith({ key: "overview", number: "1", title: "Overview", question: undefined });
  });
  it("tells anyone else the journey has no stages, with nothing to edit", () => {
    mocks.query = { ...mocks.query, data: { ...journey, stages: [] } };
    at("/journey/sample");
    expect(screen.getByText(/Sample product has no stages yet/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a stage" })).toBeNull();
  });
  it("says so when the journey can't be loaded", () => {
    mocks.query = { ...mocks.query, isError: true, data: undefined };
    at("/journey/sample/overview");
    expect(screen.getByText("Couldn't load this journey.")).toBeInTheDocument();
  });
  it("marks a draft journey", () => {
    mocks.query = { ...mocks.query, data: { ...journey, status: "DRAFT" } };
    at("/journey/sample/overview");
    expect(screen.getByText(/Draft: only Sales Admins/)).toBeInTheDocument();
  });
});

describe("when the edit check fails", () => {
  it("says so and offers a retry, and keeps the journey readable", async () => {
    mocks.gate.isError = true;
    at("/journey/sample/overview");
    expect(screen.getByRole("heading", { level: 1, name: "Overview" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.gate.retry).toHaveBeenCalled();
  });
});

describe("building a journey on the page", () => {
  it("is not offered to people who are not Sales Admins", () => {
    at("/journey/sample/overview");
    expect(screen.queryByRole("button", { name: /Edit this journey/ })).toBeNull();
  });
  it("saves the whole list of sections when one is removed or moved", async () => {
    mocks.gate.isAdmin = true;
    at("/journey/sample/overview");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove In brief" }));
    expect(mocks.editor.saveSections).toHaveBeenCalledWith("overview", [{ id: 2, title: "Check", block: { type: "callout", kind: "gap", text: "No pricing yet." } }], "rev-overview");
    await userEvent.click(screen.getByRole("button", { name: "Move Check up" }));
    expect(mocks.editor.saveSections).toHaveBeenLastCalledWith("overview", [
      { id: 2, title: "Check", block: { type: "callout", kind: "gap", text: "No pricing yet." } },
      { id: 1, title: "In brief", block: { type: "text", paragraphs: ["Short."] } },
    ], "rev-overview");
  });
  it("adds a section from a starter, with a preview, and saves it at the end", async () => {
    mocks.gate.isAdmin = true;
    at("/journey/sample/pricing");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Add a section" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Callout" }));
    expect(screen.getByText("Preview")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Text"));
    await userEvent.type(screen.getByLabelText("Text"), "Pricing is internal.");
    await userEvent.click(screen.getByRole("button", { name: "Save section" }));
    expect(mocks.editor.saveSections).toHaveBeenCalledWith("pricing", [{ title: "Callout", block: { type: "callout", kind: "info", text: "Pricing is internal." } }], "rev-pricing");
  });
  it("won't save a section with a blank field", async () => {
    mocks.gate.isAdmin = true;
    at("/journey/sample/pricing");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Add a section" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Callout" }));
    await userEvent.clear(screen.getByLabelText("Text"));
    expect(screen.getByRole("button", { name: "Save section" })).toBeDisabled();
  });
  it("adds a stage with an address made from its title", async () => {
    mocks.gate.isAdmin = true;
    at("/journey/sample/pricing");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Add a stage" }));
    await userEvent.type(screen.getByLabelText("Title"), "Customer Stories");
    await userEvent.type(screen.getByLabelText(/Number shown/), "5");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.editor.addStage).toHaveBeenCalledWith({ key: "customer-stories", number: "5", title: "Customer Stories", question: undefined });
  });
  it("asks before removing a stage", async () => {
    mocks.gate.isAdmin = true;
    at("/journey/sample/pricing");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove this stage" }));
    expect(mocks.editor.removeStage).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Remove stage" }));
    await waitFor(() => expect(mocks.editor.removeStage).toHaveBeenCalledWith("pricing"));
  });
  it("saves the chosen materials", async () => {
    mocks.gate.isAdmin = true;
    at("/journey/sample/pricing");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Choose materials" }));
    await userEvent.click(screen.getByRole("button", { name: "Sample deck" }));
    await userEvent.click(screen.getByRole("button", { name: "Save materials" }));
    expect(mocks.editor.setMaterials).toHaveBeenCalledWith("pricing", [{ contentId: 7, note: null }]);
  });

  it("does not carry an open dialog to another stage, so a save can't land in the wrong stage", async () => {
    mocks.gate.isAdmin = true;
    at("/journey/sample/overview");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Edit In brief" }));
    expect(screen.getByRole("button", { name: "Save section" })).toBeInTheDocument();
    // Browser Back, or any other way to another stage, while the dialog is open.
    fireEvent.click(screen.getAllByRole("link", { name: /Pricing/, hidden: true })[0]);
    await waitFor(() => expect(screen.queryByRole("heading", { level: 1, name: "Pricing" })).not.toBeNull());
    expect(screen.queryByRole("button", { name: "Save section", hidden: true })).toBeNull();
    expect(mocks.editor.saveSections).not.toHaveBeenCalled();
  });
  it("does not carry an open dialog to another product, so a save can't land in the wrong journey", async () => {
    mocks.gate.isAdmin = true;
    const GoToOther = () => { const go = useNavigate(); return <button onClick={() => go("/journey/other/overview")}>Other product</button>; };
    render(
      <MemoryRouter initialEntries={["/journey/sample/overview"]}>
        <GoToOther />
        <Routes><Route path="/journey/:product/:stage?" element={<JourneyPage />} /></Routes>
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Edit In brief" }));
    expect(screen.getByRole("button", { name: "Save section" })).toBeInTheDocument();
    // Browser history back to another product that is already cached, on a stage with the same key.
    fireEvent.click(screen.getByRole("button", { name: "Other product", hidden: true }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save section", hidden: true })).toBeNull());
    expect(mocks.editor.saveSections).not.toHaveBeenCalled();
    // Control: a section opened and saved on this product still saves.
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Edit In brief" }));
    await userEvent.click(screen.getByRole("button", { name: "Save section" }));
    await waitFor(() => expect(mocks.editor.saveSections).toHaveBeenCalledTimes(1));
  });
  it("keeps the draft and offers a reload when someone else changed the sections", async () => {
    mocks.gate.isAdmin = true;
    const refetch = vi.fn();
    mocks.query = { ...mocks.query, refetch };
    mocks.editor.saveSections.mockImplementationOnce(() => Promise.reject(new HttpError("u", 409, JSON.stringify({ message: "Someone else changed this stage's sections." }))));
    const view = at("/journey/sample/overview");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Edit In brief" }));
    await userEvent.type(screen.getByLabelText("Section title"), " v2");
    await userEvent.click(screen.getByRole("button", { name: "Save section" }));
    mocks.editor.error = new HttpError("u", 409, JSON.stringify({ message: "Someone else changed this stage's sections." }));
    view.rerender(ui("/journey/sample/overview"));
    expect(screen.getByRole("button", { name: "Save section" })).toBeInTheDocument();
    expect(screen.getByLabelText("Section title")).toHaveValue("In brief v2");
    expect(screen.getByText(/Someone else changed this stage's sections/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reload the list" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
  it("saves an edited section by its id, so a reload that changed the list can't hit another section", async () => {
    mocks.gate.isAdmin = true;
    const view = at("/journey/sample/overview");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Edit Check" }));
    // Meanwhile another admin removed "In brief": the list reloads, and "Check" is now first.
    mocks.query = { ...mocks.query, data: { ...journey, stages: [{ ...journey.stages[0], sections: [journey.stages[0].sections[1]] }, journey.stages[1]] } };
    view.rerender(ui("/journey/sample/overview"));
    await userEvent.click(screen.getByRole("button", { name: "Save section" }));
    const saved = mocks.editor.saveSections.mock.calls[0] as unknown as [string, { title: string }[]];
    expect(saved[1]).toHaveLength(1);
    expect(saved[1][0].title).toBe("Check");
  });
  it("refuses to save a section that someone else removed meanwhile", async () => {
    mocks.gate.isAdmin = true;
    const view = at("/journey/sample/overview");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Edit Check" }));
    mocks.query = { ...mocks.query, data: { ...journey, stages: [{ ...journey.stages[0], sections: [journey.stages[0].sections[0]] }, journey.stages[1]] } };
    view.rerender(ui("/journey/sample/overview"));
    await userEvent.click(screen.getByRole("button", { name: "Save section" }));
    expect(mocks.editor.saveSections).not.toHaveBeenCalled();
    expect(screen.getByText(/Someone else deleted this section/)).toBeInTheDocument();
  });
  describe("when someone else changes the section being edited", () => {
    const withSections = (sections: unknown[]) => ({ ...journey, stages: [{ ...journey.stages[0], sectionsRevision: "rev-new", sections }, journey.stages[1]] });
    const theirCheck = { id: 2, title: "Check", block: { type: "callout", kind: "gap", text: "Pricing now set." } };
    const open = async () => {
      mocks.gate.isAdmin = true;
      const view = at("/journey/sample/overview");
      await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
      await userEvent.click(screen.getByRole("button", { name: "Edit Check" }));
      await userEvent.type(screen.getByLabelText("Section title"), " v2");
      return view;
    };
    it("does not save a draft over a section that changed meanwhile, and lets the author keep theirs", async () => {
      const view = await open();
      mocks.query = { ...mocks.query, data: withSections([journey.stages[0].sections[0], theirCheck]) };
      view.rerender(ui("/journey/sample/overview"));
      await userEvent.click(screen.getByRole("button", { name: "Save section" }));
      expect(mocks.editor.saveSections).not.toHaveBeenCalled();
      expect(screen.getByText(/Someone else changed this section/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Keep mine" }));
      await userEvent.click(screen.getByRole("button", { name: "Save section" }));
      expect(mocks.editor.saveSections).toHaveBeenCalledTimes(1);
      const saved = mocks.editor.saveSections.mock.calls[0] as unknown as [string, { id?: number; title: string }[], string];
      expect(saved[1].map((x) => x.title)).toEqual(["In brief", "Check v2"]);
      expect(saved[2]).toBe("rev-new");
    });
    it("can load their version into the dialog instead", async () => {
      const view = await open();
      mocks.query = { ...mocks.query, data: withSections([journey.stages[0].sections[0], theirCheck]) };
      view.rerender(ui("/journey/sample/overview"));
      await userEvent.click(screen.getByRole("button", { name: "Save section" }));
      await userEvent.click(screen.getByRole("button", { name: "Load their version" }));
      expect(screen.getByLabelText("Section title")).toHaveValue("Check");
      expect(screen.getByLabelText("Text")).toHaveValue("Pricing now set.");
      expect(mocks.editor.saveSections).not.toHaveBeenCalled();
    });
    it("changes to other sections do not get in the way", async () => {
      const view = await open();
      const other = { id: 1, title: "In brief (edited by someone)", block: { type: "text", paragraphs: ["New."] } };
      mocks.query = { ...mocks.query, data: withSections([other, journey.stages[0].sections[1]]) };
      view.rerender(ui("/journey/sample/overview"));
      await userEvent.click(screen.getByRole("button", { name: "Save section" }));
      const saved = mocks.editor.saveSections.mock.calls[0] as unknown as [string, { title: string }[], string];
      expect(saved[1].map((x) => x.title)).toEqual(["In brief (edited by someone)", "Check v2"]);
      expect(saved[2]).toBe("rev-new");
    });
    it("offers to save the draft as a new section when the original was deleted", async () => {
      const view = await open();
      mocks.query = { ...mocks.query, data: withSections([journey.stages[0].sections[0]]) };
      view.rerender(ui("/journey/sample/overview"));
      await userEvent.click(screen.getByRole("button", { name: "Save section" }));
      expect(screen.getByText(/Someone else deleted this section/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Reload the list" })).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: "Save as a new section" }));
      await userEvent.click(screen.getByRole("button", { name: "Save section" }));
      const saved = mocks.editor.saveSections.mock.calls[0] as unknown as [string, { id?: number; title: string }[]];
      expect(saved[1].map((x) => [x.id, x.title])).toEqual([[1, "In brief"], [undefined, "Check v2"]]);
    });
  });
  it("keeps a dialog open that was opened while a move was still being saved", async () => {
    mocks.gate.isAdmin = true;
    let finish: () => void = () => undefined;
    mocks.editor.saveSections.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    at("/journey/sample/overview");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Move Check up" }));
    await userEvent.click(screen.getByRole("button", { name: "Edit In brief" }));
    finish();
    await waitFor(() => expect(mocks.editor.saveSections).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Save section" })).toBeInTheDocument();
  });
  it("won't save a section that still has an empty answer", async () => {
    mocks.gate.isAdmin = true;
    at("/journey/sample/pricing");
    await userEvent.click(screen.getByRole("button", { name: "Edit this journey" }));
    await userEvent.click(screen.getByRole("button", { name: "Add a section" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Knowledge check" }));
    await userEvent.click(screen.getByRole("button", { name: "Add an answer" }));
    expect(screen.getByRole("button", { name: "Save section" })).toBeDisabled();
    expect(screen.getByText("Every question needs text, every answer needs text, and so does the reason the right answer is right.")).toBeInTheDocument();
  });
});

describe("the switch between the sales journey and all content", () => {
  it("shows the journey first and switches to the product's Library items and back", async () => {
    mocks.contents.data = { pages: [{ items: [{ contentId: 4, name: "Sample battlecard", contentType: "slides", contentLink: "https://x.test/b", tags: ["intro"] }], total: 1 }] };
    at("/journey/sample/overview");
    expect(screen.getByRole("link", { name: "Sales journey" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("heading", { level: 1, name: "Overview" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "All content" }));
    expect(screen.getByRole("link", { name: "Sample battlecard (opens in a new tab)" })).toHaveAttribute("href", "https://x.test/b");
    expect(screen.queryByRole("heading", { level: 1, name: "Overview" })).toBeNull();
    await userEvent.click(screen.getByRole("link", { name: "Sales journey" }));
    expect(screen.getByRole("heading", { level: 1, name: "Overview" })).toBeInTheDocument();
  });
  it("shows what the view holds in small chips, and a breadcrumb back to the Library", () => {
    at("/journey/sample/overview");
    expect(screen.getByText("2 stages")).toBeInTheDocument();
    expect(screen.getByText("2 sections")).toBeInTheDocument();
    expect(screen.getByText("1 material")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Content Library" })).toHaveAttribute("href", "/sales/flight-deck/library");
  });
  it("says when nothing is assigned to the product, and tells an admin how to add it", async () => {
    mocks.gate.isAdmin = true;
    at("/journey/sample/overview?view=content");
    expect(screen.getByText(/Nothing in the Library is assigned to Sample product yet/)).toBeInTheDocument();
    expect(screen.getByText(/Assign a product to an item/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit this journey" })).toBeNull();
  });
  it("keeps the all content view when the address has no stage", () => {
    at("/journey/sample?view=content");
    expect(screen.getByRole("link", { name: "All content" })).toHaveAttribute("aria-current", "page");
  });
});

