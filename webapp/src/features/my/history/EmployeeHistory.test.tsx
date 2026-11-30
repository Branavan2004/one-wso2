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
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EmployeeHistoryResponse, EmploymentPeriod, HistoryEvent, PromotionRecord } from "../api/types";

// The hook is the network boundary: each test sets the query state it needs.
const historyQuery = vi.hoisted(() => ({
  current: {} as {
    data?: EmployeeHistoryResponse;
    isPending: boolean;
    isError: boolean;
    error?: unknown;
    isFetching: boolean;
    refetch: () => void;
  },
}));
vi.mock("../api/useEmployeeHistory", () => ({ useEmployeeHistory: () => historyQuery.current }));

const { default: EmployeeHistory } = await import("./EmployeeHistory");

const period = (overrides: Partial<EmploymentPeriod> = {}): EmploymentPeriod => ({
  id: 1,
  employeeId: "LK0123",
  employmentType: "Permanent",
  startDate: "2020-01-06",
  endDate: null,
  workEmail: "jane@example.com",
  continuousServiceRecord: null,
  promotions: [],
  ...overrides,
});

const event = (overrides: Partial<HistoryEvent> = {}): HistoryEvent => ({
  employeePkId: 1,
  field: "designation_id",
  sourceTable: "employee_audit",
  previousValue: "Software Engineer",
  currentValue: "Senior Software Engineer",
  occurredOn: "2022-04-01 10:15:00",
  isSystem: false,
  ...overrides,
});

const promotion = (overrides: Partial<PromotionRecord> = {}): PromotionRecord => ({
  promotedDate: "2023-04-01",
  createdOn: "2023-02-15 09:00:00",
  currentJobBand: "5",
  nextJobBand: "6",
  jobRole: "Engineering",
  promotionType: "Time based",
  cycleName: "2023 Q1",
  businessUnit: "Engineering",
  department: null,
  team: null,
  subTeam: null,
  ...overrides,
});

const loaded = (data: Partial<EmployeeHistoryResponse>) => {
  historyQuery.current = {
    data: { periods: [], events: [], promotionsUnavailable: false, ...data },
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  };
};

beforeEach(() => {
  loaded({});
});

describe("EmployeeHistory", () => {
  it("shows each change as its field, old value, new value and date", () => {
    loaded({ periods: [period()], events: [event()] });
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getByText("Designation")).toBeInTheDocument();
    expect(screen.getByText("Software Engineer")).toBeInTheDocument();
    expect(screen.getByText("Senior Software Engineer")).toBeInTheDocument();
    expect(screen.getByText("1 Apr 2022")).toBeInTheDocument();
  });

  it("heads each employment with its type, employee ID and dates, and starts it with Joined", () => {
    loaded({ periods: [period({ employmentType: "Internship", startDate: "2020-01-06", endDate: "2020-07-05" })] });
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getAllByText("Internship")).not.toHaveLength(0);
    expect(screen.getByText("LK0123")).toBeInTheDocument();
    expect(screen.getByText("6 Jan 2020 — 5 Jul 2020")).toBeInTheDocument();
    expect(screen.getByText("Joined")).toBeInTheDocument();
  });

  it("says an employment that has not ended runs to the present", () => {
    loaded({ periods: [period({ startDate: "2020-01-06", endDate: null })] });
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getByText("6 Jan 2020 — present")).toBeInTheDocument();
  });

  it("marks a cleared value as removed", () => {
    loaded({ periods: [period()], events: [event({ field: "sub_team_id", previousValue: "Identity", currentValue: null })] });
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getByText("Identity")).toBeInTheDocument();
    expect(screen.getByText("Removed")).toBeInTheDocument();
  });

  it("shows an approved promotion's bands, cycle, type and role", () => {
    loaded({ periods: [period({ promotions: [promotion()] })] });
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getByText("Approved")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();
    expect(screen.getByText("2023 Q1")).toBeInTheDocument();
    expect(screen.getByText("Time based")).toBeInTheDocument();
    expect(screen.getByText("Engineering")).toBeInTheDocument();
    expect(screen.getByText("1 Apr 2023")).toBeInTheDocument();
  });

  it("puts the cycle name in the date column for a promotion with no promoted date", () => {
    loaded({ periods: [period({ promotions: [promotion({ promotedDate: null, cycleName: "2019 Q3" })] })] });
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getAllByText("2019 Q3")).toHaveLength(1);
  });

  it("offers a tab per category that has something in it, with its count", () => {
    loaded({
      periods: [period()],
      events: [event(), event({ field: "team_id" }), event({ field: "city", sourceTable: "personal_info_audit" })],
    });
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getByRole("tab", { name: "All 3" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Employment 2" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Personal Info 1" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Promotions/ })).not.toBeInTheDocument();
  });

  it("narrows the timeline to one category, keeping each employment's Joined row", async () => {
    loaded({
      periods: [period()],
      events: [event(), event({ field: "city", sourceTable: "personal_info_audit", previousValue: "Kandy", currentValue: "Galle" })],
    });
    render(<EmployeeHistory employeeId="LK0123" />);

    await userEvent.click(screen.getByRole("tab", { name: "Personal Info 1" }));

    expect(screen.getByText("City")).toBeInTheDocument();
    expect(screen.queryByText("Designation")).not.toBeInTheDocument();
    expect(screen.getByText("Joined")).toBeInTheDocument();
  });

  // A plain lead may not see a report's personal information, and a change's
  // "new value" IS the current value — so for them the changes go entirely:
  // no tab, not in All, not in any count.
  it("leaves personal-info changes out for someone who may not see personal information", () => {
    loaded({
      periods: [period()],
      events: [event(), event({ field: "city", sourceTable: "personal_info_audit", previousValue: "Kandy", currentValue: "Galle" })],
    });
    render(<EmployeeHistory employeeId="LK0123" showPersonalInfo={false} />);

    expect(screen.getByRole("tab", { name: "All 1" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Personal Info/ })).not.toBeInTheDocument();
    expect(screen.queryByText("City")).not.toBeInTheDocument();
    expect(screen.queryByText("Galle")).not.toBeInTheDocument();
    expect(screen.getByText("Designation")).toBeInTheDocument();
  });

  it("links a relocated employment to the one it came from", () => {
    loaded({
      periods: [
        period({ id: 1, employeeId: "LK0050", startDate: "2015-01-01", endDate: "2019-12-31" }),
        period({ id: 2, employeeId: "LK0123", startDate: "2020-01-06", continuousServiceRecord: "LK0050" }),
      ],
    });
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getByText("Relocation")).toBeInTheDocument();
  });

  it("says who made a change when the backend names them", () => {
    loaded({ periods: [period()], events: [event({ actionBy: "hr@example.com" })] });
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getByText("by hr@example.com")).toBeInTheDocument();
  });

  it("explains when promotions could not be fetched, without hiding the rest", () => {
    loaded({ periods: [period()], events: [event()], promotionsUnavailable: true });
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getByText(/Promotion history is temporarily unavailable/)).toBeInTheDocument();
    expect(screen.getByText("Designation")).toBeInTheDocument();
  });

  it("says so when there is no history at all", () => {
    loaded({});
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getByText("No events recorded yet.")).toBeInTheDocument();
  });

  it("shows that the history is loading", () => {
    historyQuery.current = { isPending: true, isError: false, isFetching: true, refetch: vi.fn() };
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getByText("Loading history…")).toBeInTheDocument();
  });

  it("offers a retry when the history could not be loaded", async () => {
    const refetch = vi.fn();
    historyQuery.current = { isPending: false, isError: true, error: new Error("boom"), isFetching: false, refetch };
    render(<EmployeeHistory employeeId="LK0123" />);

    expect(screen.getByText(/Couldn't load the history/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
