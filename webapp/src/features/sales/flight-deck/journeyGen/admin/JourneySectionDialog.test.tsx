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

import JourneySectionDialog from "./JourneySectionDialog";

const onSubmit = vi.fn();
const onClose = vi.fn();
const initial = { title: "", format: "text" as const, prompt: "", showSources: true };

const show = (props: Partial<React.ComponentProps<typeof JourneySectionDialog>> = {}) =>
  render(<JourneySectionDialog heading="Add a section" submitLabel="Add" initial={initial} onSubmit={onSubmit} onClose={onClose} {...props} />);

beforeEach(() => {
  onSubmit.mockReset();
  onClose.mockReset();
  onSubmit.mockResolvedValue(null);
});

describe("adding a section", () => {
  it("offers the eleven AI formats and, last, contents only", async () => {
    show();
    await userEvent.click(screen.getByRole("combobox", { name: "How should it be shown?" }));
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toHaveLength(12);
    expect(options[11]).toBe("Contents only (no AI)");
  });

  it("sends an AI section with its instruction and the sources tick", async () => {
    show();
    await userEvent.type(screen.getByRole("textbox", { name: "Section title" }), "  Why us ");
    await userEvent.type(screen.getByRole("textbox", { name: /What should the AI write/ }), "Keep it short");
    await userEvent.click(screen.getByRole("checkbox", { name: /Show the sources/ }));
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ title: "Why us", format: "text", prompt: "Keep it short", showSources: false }));
  });

  it("hides the instruction and the sources for contents only, and sends neither", async () => {
    show();
    await userEvent.type(screen.getByRole("textbox", { name: "Section title" }), "Customer videos");
    await userEvent.type(screen.getByRole("textbox", { name: /What should the AI write/ }), "Typed before choosing");
    await userEvent.click(screen.getByRole("combobox", { name: "How should it be shown?" }));
    await userEvent.click(screen.getByRole("option", { name: "Contents only (no AI)" }));
    expect(screen.queryByRole("textbox", { name: /What should the AI write/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /Show the sources/ })).not.toBeInTheDocument();
    expect(screen.getByText(/The AI is not used/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ title: "Customer videos", format: "media", prompt: "", showSources: false }));
  });

  it("needs a title", () => {
    show();
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
  });

  it("shows why it could not be saved, and stays open", async () => {
    onSubmit.mockResolvedValue("A stage can have at most 20 sections.");
    show({ initial: { ...initial, title: "Why us" } });
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText("A stage can have at most 20 sections.")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("the settings of a section that exists", () => {
  it("lets an AI section choose among the AI formats only", async () => {
    show({ kindLocked: true, initial: { ...initial, title: "Why us" } });
    await userEvent.click(screen.getByRole("combobox", { name: "How should it be shown?" }));
    expect(screen.getAllByRole("option")).toHaveLength(11);
    expect(within(screen.getByRole("listbox")).queryByText("Contents only (no AI)")).not.toBeInTheDocument();
  });

  it("keeps a contents-only section contents only, with its title the only thing to change", async () => {
    show({ kindLocked: true, initial: { title: "Videos", format: "media", prompt: "", showSources: false } });
    expect(screen.getByRole("combobox", { name: "How should it be shown?" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByRole("textbox", { name: /What should the AI write/ })).not.toBeInTheDocument();
    await userEvent.clear(screen.getByRole("textbox", { name: "Section title" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Section title" }), "Customer videos");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ title: "Customer videos", format: "media", prompt: "", showSources: false }));
  });
});
