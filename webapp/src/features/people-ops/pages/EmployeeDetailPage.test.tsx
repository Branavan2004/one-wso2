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

// An employee's record as People Ops sees it — the People App's profile view
// for admin, Employee View and Resignation. The profile cards are the real
// ones; only the network edges are faked.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Employee } from "@features/my/api/types";

const viewer = vi.hoisted(() => ({ privileges: [987, 989], employeeId: "LK999999" }));
vi.mock("@api/useUserInfo", () => ({
  useUserInfo: () => ({
    data: viewer,
    isPending: false,
    isError: false,
    refetch: () => {},
  }),
}));
vi.mock("../api/useEmployeeReport", () => ({ isPeopleBackendConfigured: () => true }));

const record = vi.hoisted(() => ({ employee: {} as Employee }));
const personal = vi.hoisted(() => ({ useMePersonalInfo: vi.fn() }));
vi.mock("@features/my/api/useMeProfile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/my/api/useMeProfile")>()),
  useMeProfile: () => ({ data: { employee: record.employee }, isLoading: false, isError: false, error: null }),
  useMePersonalInfo: personal.useMePersonalInfo,
}));
const history = vi.hoisted(() => ({ useEmployeeHistory: vi.fn() }));
vi.mock("@features/my/api/useEmployeeHistory", () => ({ useEmployeeHistory: history.useEmployeeHistory }));
vi.mock("../api/useOrgChartEntities", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/useOrgChartEntities")>()),
  useEmployeesBasicInfo: () => ({ data: [], isPending: false, isLoading: false, isError: false }),
}));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("../api/useScheduledChanges", () => ({
  useScheduledChanges: () => ({
    data: [
      {
        id: 7,
        employeeId: 1,
        effectiveDate: "2026-12-01",
        changes: { team_id: 12 },
        expected: {},
        status: "PENDING",
        appliedOn: null,
        failureReason: null,
        createdBy: "admin@example.com",
        createdOn: "2026-11-20T10:00:00",
      },
    ],
    isError: false,
  }),
  useCancelScheduledChange: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: EmployeeDetailPage } = await import("./EmployeeDetailPage");

const employee = (overrides: Partial<Employee> = {}): Employee =>
  ({
    employeeId: "LK100003",
    firstName: "Jane",
    lastName: "Perera",
    workEmail: "jane@example.com",
    employeeStatus: "Active",
    employeeThumbnail: null,
    startDate: "2021-03-07",
    house: "Phoenix",
    managerEmail: "",
    additionalManagerEmails: null,
    leadershipGroups: null,
    resignationReason: null,
    finalDayInOffice: null,
    finalDayOfEmployment: null,
    ...overrides,
  }) as Employee;

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NotificationsProvider>
        <MemoryRouter initialEntries={["/people-ops/employees/LK100003"]}>
          <Routes>
            <Route path="/people-ops/employees/:employeeId" element={<EmployeeDetailPage />} />
          </Routes>
        </MemoryRouter>
      </NotificationsProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  viewer.privileges = [987, 989];
  viewer.employeeId = "LK999999";
  record.employee = employee();
  personal.useMePersonalInfo.mockReset();
  personal.useMePersonalInfo.mockImplementation(() => ({
    data: undefined,
    isPending: true,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }));
  history.useEmployeeHistory.mockReset();
  history.useEmployeeHistory.mockReturnValue({ data: undefined, isPending: true, isError: false, refetch: vi.fn() });
});

describe("EmployeeDetailPage", () => {
  // The People App's record shows a leaver's dates and reason; this page had
  // no resignation section at all.
  it("shows a leaver's resignation details", () => {
    record.employee = employee({
      employeeStatus: "Marked leaver",
      resignationReason: "Higher studies",
      finalDayOfEmployment: "2026-12-31",
    });
    show();
    expect(screen.getByText("Higher studies")).toBeInTheDocument();
  });

  // Fetched with the page, as the People App does, because each field's
  // history icon reads it; the History section shares the same request.
  it("fetches the employee's history with the record, for each field's history", () => {
    show();
    expect(history.useEmployeeHistory).toHaveBeenCalledWith("LK100003");
    expect(screen.getByRole("button", { name: "History" })).toHaveAttribute("aria-expanded", "false");
  });

  it("offers a field's history beside it, and the whole timeline from there", async () => {
    history.useEmployeeHistory.mockReturnValue({
      data: {
        periods: [],
        events: [
          {
            employeePkId: 1,
            field: "team_id",
            sourceTable: "employee_audit",
            previousValue: "Platform",
            currentValue: "Runtime",
            occurredOn: "2022-04-01 10:15:00",
            isSystem: false,
            actionBy: "admin@example.com",
          },
        ],
        promotionsUnavailable: false,
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    Element.prototype.scrollIntoView = vi.fn();
    show();
    fireEvent.click(screen.getByRole("button", { name: "Team history" }));
    fireEvent.click(await screen.findByRole("button", { name: "View full history" }));
    expect(screen.getByRole("button", { name: "History" })).toHaveAttribute("aria-expanded", "true");
  });

  // A change queued for a later date is shown above the record, so nobody
  // works from a value about to change. Employee View can see it, not cancel it.
  it("shows changes scheduled for later, without a cancel for Employee View", () => {
    show();
    expect(screen.getByText("Team changes on 1 Dec 2026")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  // The backend refuses Employee View a colleague's QR code; the People App
  // offered a button that failed.
  it("offers the QR code only to those the backend serves it to", () => {
    show();
    expect(screen.queryByRole("button", { name: "View QR code" })).toBeNull();
  });

  it("offers admin the QR code", () => {
    viewer.privileges = [987, 999];
    show();
    expect(screen.getByRole("button", { name: "View QR code" })).toBeInTheDocument();
  });

  // Collapsed, as the People App has them, and not requested until opened.
  it("asks for personal details only once they're opened", () => {
    show();
    const enabledCalls = () => personal.useMePersonalInfo.mock.calls.filter(([, enabled]) => enabled);
    expect(enabledCalls()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Personal information" }));
    expect(personal.useMePersonalInfo).toHaveBeenLastCalledWith("LK100003", true);
    expect(screen.getByRole("button", { name: "Emergency contacts" })).toBeInTheDocument();
  });

  // Admin changes a colleague's personal details, as in the People App; one
  // section at a time.
  describe("Personal information", () => {
    const withDetails = () =>
      personal.useMePersonalInfo.mockImplementation(() => ({
        data: {
          id: 1,
          nicOrPassport: "N12345",
          firstName: "Jane",
          lastName: "Perera",
          fullName: "Jane Perera",
          title: "Ms",
          dob: "1990-01-01",
          gender: "Female",
          nationality: "Sri Lankan",
          personalEmail: null,
          personalPhone: null,
          residentNumber: null,
          addressLine1: null,
          addressLine2: null,
          city: "Colombo",
          stateOrProvince: null,
          postalCode: null,
          country: null,
          emergencyContacts: null,
        },
        isPending: false,
        isError: false,
        isFetching: false,
        refetch: vi.fn(),
      }));
    const personalCard = () => {
      fireEvent.click(screen.getByRole("button", { name: "Personal information" }));
      return screen.getByRole("button", { name: "Personal information" }).closest("section") ?? document.body;
    };

    it("can be edited by admin", () => {
      viewer.privileges = [987, 999];
      withDetails();
      show();
      personalCard();
      expect(screen.getAllByRole("button", { name: "Edit" }).length).toBeGreaterThanOrEqual(2);
    });

    it("can't be edited by Employee View", () => {
      withDetails();
      show();
      personalCard();
      expect(screen.getByText("Colombo")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    });

    // As the People App has them, on anyone's record but your own.
    it("offers each personal field's history", () => {
      withDetails();
      const change = (field: string) => ({
        employeePkId: 1,
        field,
        sourceTable: "personal_info_audit",
        previousValue: "a",
        currentValue: "b",
        occurredOn: "2024-04-01 10:15:00",
        isSystem: false,
        actionBy: "admin@example.com",
      });
      history.useEmployeeHistory.mockReturnValue({
        data: { periods: [], events: [change("city"), change("nic_or_passport")], promotionsUnavailable: false },
        isPending: false,
        isError: false,
        refetch: vi.fn(),
      });
      show();
      personalCard();
      expect(screen.getByRole("button", { name: "City history" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "NIC history" })).toBeInTheDocument();
    });

    it("waits while another section is being edited", () => {
      viewer.privileges = [987, 999];
      withDetails();
      show();
      personalCard();
      const [general, personalEdit] = screen.getAllByRole("button", { name: "Edit" });
      fireEvent.click(general);
      expect(personalEdit).toBeDisabled();
    });

    // Closing it would unmount the editor and lose the changes unasked.
    it("stays open while being edited", () => {
      viewer.privileges = [987, 999];
      withDetails();
      show();
      personalCard();
      const header = screen.getByRole("button", { name: "Personal information" });
      fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[1]);
      fireEvent.click(header);
      expect(header).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByDisplayValue("Colombo")).toBeInTheDocument();
    });
  });

  // A recorded departure is corrected in place by admin and Resignation;
  // Employee View only reads it.
  describe("Resignation details", () => {
    const leaving = { employeeStatus: "Marked leaver", resignationReason: "Retirement", finalDayOfEmployment: "2026-12-31" };

    it("can be edited by Resignation", () => {
      viewer.privileges = [987, 985];
      record.employee = employee(leaving);
      show();
      expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    });

    it("can't be edited by Employee View", () => {
      record.employee = employee(leaving);
      show();
      expect(screen.getByText("Retirement")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    });

    it("can't be edited on your own record", () => {
      viewer.privileges = [987, 999];
      viewer.employeeId = "LK100003";
      record.employee = employee(leaving);
      show();
      expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    });
  });

  // The People App's Resign: admin and Resignation, on an active employee's
  // record — never a leaver's, and never your own.
  describe("Resign", () => {
    it("is offered to Resignation on an active employee", () => {
      viewer.privileges = [987, 985];
      show();
      fireEvent.click(screen.getByRole("button", { name: "Resign" }));
      expect(screen.getByRole("dialog", { name: "Resign employee" })).toBeInTheDocument();
      expect(screen.getByText("Recording these details marks Jane Perera as a leaver.")).toBeInTheDocument();
    });

    // An open General information editor keeps the record as it was; saved
    // after a resignation, it would set the status back to Active.
    it("waits while a section is being edited", () => {
      viewer.privileges = [987, 999];
      show();
      const resign = screen.getByRole("button", { name: "Resign" });
      fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
      expect(resign).toBeDisabled();
      fireEvent.click(screen.getByRole("button", { name: "Cancel edit" }));
      expect(resign).toBeEnabled();
    });

    it("is not offered to Employee View", () => {
      show();
      expect(screen.queryByRole("button", { name: "Resign" })).toBeNull();
    });

    it("is not offered for someone already leaving", () => {
      viewer.privileges = [987, 999];
      record.employee = employee({ employeeStatus: "Marked leaver" });
      show();
      expect(screen.queryByRole("button", { name: "Resign" })).toBeNull();
    });

    it("is not offered on your own record", () => {
      viewer.privileges = [987, 999];
      viewer.employeeId = "LK100003";
      show();
      expect(screen.queryByRole("button", { name: "Resign" })).toBeNull();
    });
  });
});
