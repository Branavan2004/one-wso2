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

// A lead type's Salesforce source: chosen from Salesforce's values, saved with the rest
// of the lead type, and put back by Discard.

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { MemberStatus } from "../eventsTypes";
import StatusEditor from "./StatusEditor";

const CS: MemberStatus = {
  name: "Content Syndication", score: 3, enabled: true, sf_member_status: "Responded", touch_source: "Lists",
};

const SEVEN = ["Lists", "Events", "Contact us", "Direct", "Partner Portal", "Product Download", "Cloud Providers"];

/** `touchSources` left out is SEVEN; given as undefined, the values are still loading. */
function renderEditor(
  status: MemberStatus,
  onSaveStatus = vi.fn().mockResolvedValue(undefined),
  ...rest: [touchSources?: string[] | undefined]
) {
  const touchSources = rest.length ? rest[0] : SEVEN;
  render(
    <StatusEditor
      status={status}
      fields={[]}
      touchSources={touchSources}
      onSaveStatus={onSaveStatus}
      onSaveFields={vi.fn()}
      onDuplicate={vi.fn()}
      onDelete={vi.fn()}
      onError={vi.fn()}
    />,
  );
  return onSaveStatus;
}

const source = () => screen.getByRole("combobox", { name: "Salesforce source" });
// The lead type's own Save: the column editor below has one of its own.
const save = () => screen.getAllByRole("button", { name: "Save" })[0];

describe("StatusEditor: Salesforce source", () => {
  it("shows the stored source", () => {
    renderEditor(CS);
    expect(source().textContent).toBe("Lists");
  });

  it("offers Salesforce's seven values and saves the one chosen", async () => {
    const onSave = renderEditor(CS);
    expect(save()).toHaveProperty("disabled", true);
    fireEvent.mouseDown(source());
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(SEVEN);
    fireEvent.click(screen.getByRole("option", { name: "Events" }));
    fireEvent.click(save());
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        name: "Content Syndication", score: 3, enabled: true, sf_member_status: "Responded",
        touch_source: "Events",
      }),
    );
  });

  it("puts the stored source back on Discard", () => {
    renderEditor(CS);
    fireEvent.mouseDown(source());
    fireEvent.click(screen.getByRole("option", { name: "Direct" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(source().textContent).toBe("Lists");
  });

  it("starts a lead type without one on Events", () => {
    renderEditor({ name: "Workshop", score: 3, enabled: true });
    expect(source().textContent).toBe("Events");
  });

  it("offers the values synced from Salesforce, and keeps a stored one it no longer has", () => {
    renderEditor({ ...CS, touch_source: "Webinar" }, undefined, ["Lists", "Events"]);
    expect(source().textContent).toBe("Webinar");
    fireEvent.mouseDown(source());
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Lists", "Events", "Webinar"]);
  });

  it("shows the stored source while the values load", () => {
    renderEditor(CS, undefined, undefined);
    expect(source().textContent).toBe("Lists");
    fireEvent.mouseDown(source());
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Lists"]);
  });

  it("doesn't count a lead type without a source as a change", () => {
    renderEditor({ name: "Workshop", score: 3, enabled: true });
    expect(save()).toHaveProperty("disabled", true);
  });

  it("saves a lead type without a source on Events once something else changes", async () => {
    const onSave = renderEditor({ name: "Workshop", score: 3, enabled: true });
    fireEvent.change(screen.getByRole("textbox", { name: "Salesforce member status" }), {
      target: { value: "Attended" },
    });
    fireEvent.click(save());
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ touch_source: "Events" })),
    );
  });

  it("keeps a stored source Salesforce no longer has when something else is saved", async () => {
    const onSave = renderEditor({ ...CS, touch_source: "Webinar" }, undefined, ["Lists", "Events"]);
    fireEvent.change(screen.getByRole("textbox", { name: "Salesforce member status" }), {
      target: { value: "Attended" },
    });
    fireEvent.click(save());
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ touch_source: "Webinar" })),
    );
  });
});
