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
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { IsacPreview } from "../api/isacTypes";
import EnrichLeadDialog from "./EnrichLeadDialog";

// The preview proposes one value for an empty field and one that would replace an
// existing value. Only the first starts ticked, and Apply sends exactly what is ticked.

const PREVIEW: IsacPreview = {
  fields: [
    {
      field: "job_title",
      label: "Job title",
      current_value: null,
      new_value: "CTO",
      source: "apollo",
      has_new: true,
      is_conflict: false,
      all_proposals: [{ source: "apollo", value: "CTO" }],
    },
    {
      field: "country",
      label: "Country",
      current_value: "Germany",
      new_value: "France",
      source: "zoominfo",
      has_new: true,
      is_conflict: true,
      all_proposals: [{ source: "zoominfo", value: "France" }],
    },
    {
      field: "city",
      label: "City",
      current_value: "Berlin",
      new_value: "Berlin",
      source: "apollo",
      has_new: false,
      is_conflict: false,
    },
  ],
  source_errors: [],
};

// Stable functions, as TanStack Query's real hooks return: the dialog's effect
// depends on `mutate` and `reset`, so a new function per render would loop.
const m = vi.hoisted(() => {
  const noop = () => {};
  return {
    noop,
    applyMutate: vi.fn(),
    previewMutate: (_leadId: number, opts?: { onSuccess?: (data: unknown) => void }) =>
      opts?.onSuccess?.(m.preview),
    preview: undefined as unknown,
  };
});
m.preview = PREVIEW;
const apply = { mutate: m.applyMutate };
const PREVIEW_HOOK = { data: PREVIEW, isPending: false, isError: false, error: null, reset: m.noop, mutate: m.previewMutate };
const APPLY_HOOK = { mutate: m.applyMutate, reset: m.noop, isPending: false, isError: false, error: null };
vi.mock("../api/useIsac", () => ({
  useIsacLeadPreview: () => PREVIEW_HOOK,
  useApplyIsacLeadEnrichment: () => APPLY_HOOK,
}));

function renderDialog() {
  apply.mutate.mockClear();
  render(<EnrichLeadDialog leadId={7} leadName="Ada Lovelace" onClose={() => {}} />);
}

const checkbox = (label: string) => screen.getByRole("checkbox", { name: new RegExp(label) });

describe("EnrichLeadDialog", () => {
  it("ticks values for empty fields and leaves values that would overwrite unticked", () => {
    renderDialog();
    expect(checkbox("Job title")).toBeChecked();
    expect(checkbox("Country")).not.toBeChecked();
    // A field with nothing new is not offered at all.
    expect(screen.queryByRole("checkbox", { name: /City/ })).not.toBeInTheDocument();
  });

  it("applies exactly the ticked fields with their value and source", async () => {
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Apply selected (1)" }));
    expect(apply.mutate).toHaveBeenCalledWith(
      { lead_id: 7, selections: [{ field: "job_title", value: "CTO", source: "apollo" }] },
      expect.anything(),
    );
  });

  it("sends an overwrite only once it is ticked", async () => {
    renderDialog();
    await userEvent.click(checkbox("Country"));
    await userEvent.click(screen.getByRole("button", { name: "Apply selected (2)" }));
    expect(apply.mutate).toHaveBeenCalledWith(
      {
        lead_id: 7,
        selections: [
          { field: "job_title", value: "CTO", source: "apollo" },
          { field: "country", value: "France", source: "zoominfo" },
        ],
      },
      expect.anything(),
    );
  });
});
