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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Employee } from "../api/types";
import ResignationDetails from "./ResignationDetails";

const leaver = (overrides: Partial<Employee> = {}): Employee =>
  ({
    employeeId: "LK0123",
    employeeStatus: "Marked leaver",
    finalDayInOffice: null,
    finalDayOfEmployment: null,
    resignationReason: null,
    resignationDate: "2026-10-01",
    ...overrides,
  }) as Employee;

// Only Date is faked, so nothing else that keeps time is disturbed.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T09:00:00"));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("ResignationDetails field history", () => {
  it("offers each detail's history beside it, as the People App does", () => {
    const fields: unknown[] = [];
    render(
      <ResignationDetails
        employee={leaver({ finalDayInOffice: "2026-12-01", finalDayOfEmployment: "2026-12-31", resignationReason: "Studies" })}
        fieldHistory={(field, label) => {
          fields.push(field);
          return <span>{`history for ${label}`}</span>;
        }}
      />,
    );
    expect(screen.getByText("history for Resignation reason")).toBeInTheDocument();
    expect(fields).toEqual(["final_day_in_office", "final_day_of_employment", "reason"]);
  });
});

describe("ResignationDetails", () => {
  it("shows a marked leaver's last day in office, final day of employment and reason", () => {
    render(
      <ResignationDetails
        employee={leaver({
          finalDayInOffice: "2026-11-28",
          finalDayOfEmployment: "2026-11-30",
          resignationReason: "Higher studies",
        })}
      />,
    );

    expect(screen.getByText("Resignation details")).toBeInTheDocument();
    expect(screen.getByText("Last day in office")).toBeInTheDocument();
    expect(screen.getByText("28 Nov 2026")).toBeInTheDocument();
    expect(screen.getByText("Final day of employment")).toBeInTheDocument();
    expect(screen.getByText("30 Nov 2026")).toBeInTheDocument();
    expect(screen.getByText("Resignation reason")).toBeInTheDocument();
    expect(screen.getByText("Higher studies")).toBeInTheDocument();
  });

  it("says how far off an upcoming date is", () => {
    render(<ResignationDetails employee={leaver({ finalDayInOffice: "2026-11-15" })} />);

    expect(screen.getByText("in 5 days")).toBeInTheDocument();
  });

  it("calls a date that falls today or tomorrow by those names", () => {
    render(
      <ResignationDetails
        employee={leaver({ finalDayInOffice: "2026-11-10", finalDayOfEmployment: "2026-11-11" })}
      />,
    );

    expect(screen.getByText("today")).toBeInTheDocument();
    expect(screen.getByText("tomorrow")).toBeInTheDocument();
  });

  it("adds nothing after a date that has passed", () => {
    render(<ResignationDetails employee={leaver({ employeeStatus: "Left", finalDayInOffice: "2026-11-01" })} />);

    expect(screen.getByText("1 Nov 2026")).toBeInTheDocument();
    expect(screen.queryByText(/days?$|today|tomorrow/)).not.toBeInTheDocument();
  });

  it("shows a dash for a detail that has not been set", () => {
    render(<ResignationDetails employee={leaver({ resignationReason: "Relocating" })} />);

    expect(screen.getAllByText("—")).toHaveLength(2);
  });

  it("shows nothing for an active employee", () => {
    const { container } = render(
      <ResignationDetails employee={leaver({ employeeStatus: "Active", finalDayInOffice: "2026-11-28" })} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  // The record exists from the moment someone is marked a leaver, before any
  // of the three details is entered — there is nothing to show yet.
  it("shows nothing for a leaver none of whose details are set", () => {
    const { container } = render(<ResignationDetails employee={leaver()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing before the employee record has loaded", () => {
    const { container } = render(<ResignationDetails employee={undefined} />);

    expect(container).toBeEmptyDOMElement();
  });
});
