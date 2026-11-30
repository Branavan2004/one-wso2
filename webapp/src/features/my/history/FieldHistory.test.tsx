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

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { HistoryEvent } from "../api/types";
import FieldHistory from "./FieldHistory";

const event = (overrides: Partial<HistoryEvent> = {}): HistoryEvent => ({
  employeePkId: 1,
  field: "team_id",
  sourceTable: "employee_audit",
  previousValue: "Platform",
  currentValue: "Runtime",
  occurredOn: "2022-04-01 10:15:00",
  isSystem: false,
  actionBy: "admin@example.com",
  ...overrides,
});

// The People App's per-field history: an icon beside a field that opens just
// that field's changes, read from the history already fetched for the page.
describe("FieldHistory", () => {
  // An icon that always opens "no changes" teaches people not to click it.
  it("shows nothing for a field that has never changed", () => {
    const { container } = render(<FieldHistory events={[event({ field: "epf" })]} field="team_id" label="Team" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("lists the field's changes: old struck through, new, when and by whom", async () => {
    render(
      <FieldHistory
        events={[event(), event({ previousValue: "Runtime", currentValue: "Gateway", occurredOn: "2023-01-09 08:00:00" })]}
        field="team_id"
        label="Team"
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Team history" }));
    expect(screen.getByText("Team · 2 changes")).toBeInTheDocument();
    expect(screen.getByText("Platform")).toHaveStyle({ textDecoration: "line-through" });
    expect(screen.getByText("Gateway")).toBeInTheDocument();
    expect(screen.getByText("1 Apr 2022 · by admin@example.com")).toBeInTheDocument();
  });

  it("shows a dash for a value that was cleared", async () => {
    render(<FieldHistory events={[event({ currentValue: null })]} field="team_id" label="Team" />);
    await userEvent.click(screen.getByRole("button", { name: "Team history" }));
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  // Designation shows three columns at once, so each change says which moved.
  it("names which part of a combined field changed", async () => {
    render(
      <FieldHistory
        events={[event({ field: "job_role", previousValue: "Dev", currentValue: "Lead" })]}
        field={["designation_id", "secondary_job_title", "job_role"]}
        label="Designation"
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Designation history" }));
    expect(screen.getByText("Job role · 1 Apr 2022 · by admin@example.com")).toBeInTheDocument();
  });

  it("opens the full history on request", async () => {
    const onViewAll = vi.fn();
    render(<FieldHistory events={[event()]} field="team_id" label="Team" onViewAll={onViewAll} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Team history" }));
    await user.click(screen.getByRole("button", { name: "View full history" }));
    expect(onViewAll).toHaveBeenCalled();
  });
});
