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
import LeadHistory from "./LeadHistory";

const EVENT = {
  id: 1,
  event_type: "sf_synced",
  actor_type: "",
  actor_email: null,
  source: "salesforce",
  run_id: null,
  batch_id: null,
  changes: [],
  detail: {},
  created_at: null,
};

const fetchNextPage = vi.fn();
vi.mock("../api/useIsac", () => ({
  useIsacLeadHistory: () => ({
    data: { pages: [{ items: [EVENT], next_before_id: 1 }] },
    isPending: false,
    isError: true,
    isFetchNextPageError: true,
    isFetching: false,
    isFetchingNextPage: false,
    hasNextPage: true,
    error: new HttpError("/history", 503, JSON.stringify({ detail: "Database unavailable" })),
    fetchNextPage,
    refetch: vi.fn(),
  }),
}));

describe("LeadHistory", () => {
  it("keeps the loaded events and says when older ones fail to load", async () => {
    render(<LeadHistory leadId={7} />);
    expect(screen.getByText("Updated in Salesforce")).toBeInTheDocument();
    expect(screen.getByText(/Couldn't load older history\. Database unavailable/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(fetchNextPage).toHaveBeenCalled();
  });
});
