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
import { HttpError } from "@api/http";
import { BulkEnrichProgress } from "./BulkEnrich";

const RUNNING = { status: "running", done: 40, total: 100, counts: {} };
const GONE = new HttpError("/lead-enrichment/bulk/r1", 404, JSON.stringify({ detail: "Run not found" }));

function renderProgress(props: Partial<Parameters<typeof BulkEnrichProgress>[0]> = {}) {
  const handlers = { onRetry: vi.fn(), onDismiss: vi.fn() };
  render(<BulkEnrichProgress run={RUNNING} error={null} retrying={false} {...handlers} {...props} />);
  return handlers;
}

describe("BulkEnrichProgress", () => {
  it("shows progress, without Dismiss, while the run is running", () => {
    renderProgress();
    expect(screen.getByText("Enriching…")).toBeInTheDocument();
    expect(screen.getByText("40/100")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();
  });

  it("shows a failed poll beside the last progress, with Retry and Dismiss", async () => {
    const { onRetry, onDismiss } = renderProgress({ error: GONE });
    expect(screen.getByText("40/100")).toBeInTheDocument();
    expect(screen.getByText(/Couldn't read the bulk run's latest progress\. Run not found/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onRetry).toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalled();
  });

  it("shows Enriching… while the first read is still on its way", () => {
    renderProgress({ run: undefined, error: null });
    expect(screen.getByText("Enriching…")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();
  });

  it("shows the error alone when no progress was ever read", () => {
    renderProgress({ run: undefined, error: GONE });
    expect(screen.getByText(/Couldn't read the bulk run's progress\. Run not found/)).toBeInTheDocument();
    expect(screen.queryByText("Enriching…")).not.toBeInTheDocument();
  });
});
