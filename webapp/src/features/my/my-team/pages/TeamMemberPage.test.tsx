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

// A team member's page is people-app's own profile view, read-only — the same
// header, General information, resignation details, personal sections and
// History the Me page shows. The profile cards are the real ones; only the
// network edges are faked: the member record, /user-info, the personal-info
// and history requests, and the staff directory the lead names come from.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@api/http";
import type { Employee, EmployeePersonalInfo, ReportingLine } from "../../api/types";

const team = vi.hoisted(() => ({
  member: {} as Employee,
  error: null as Error | null,
  reportingLine: { isError: false } as { data?: ReportingLine; isError: boolean },
}));
vi.mock("../api/useTeamSearch", () => ({
  useTeamMember: () => ({
    data: team.error ? undefined : team.member,
    isLoading: false,
    isError: Boolean(team.error),
    error: team.error,
    refetch: vi.fn(),
  }),
  useTeamMemberReportingLine: () => team.reportingLine,
}));

// people-app's /user-info privileges, run through the real capability mapping.
const EMPLOYEE = 987;
const LEAD = 993;
const access = vi.hoisted(() => ({ privileges: [] as number[], employeeId: "LK999999" }));
vi.mock("@api/useUserInfo", () => ({
  useUserInfo: () => ({
    data: { privileges: access.privileges, employeeId: access.employeeId },
    isPending: false,
    isError: false,
    refetch: () => {},
  }),
}));

const personal = vi.hoisted(() => ({
  data: undefined as EmployeePersonalInfo | undefined,
  useMePersonalInfo: vi.fn(),
}));
vi.mock("../../api/useMeProfile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/useMeProfile")>()),
  useMePersonalInfo: personal.useMePersonalInfo,
}));

const history = vi.hoisted(() => ({ useEmployeeHistory: vi.fn() }));
vi.mock("../../api/useEmployeeHistory", () => ({ useEmployeeHistory: history.useEmployeeHistory }));

const scheduled = vi.hoisted(() => ({ useScheduledChanges: vi.fn() }));
vi.mock("@features/people-ops/api/useScheduledChanges", () => ({
  useScheduledChanges: scheduled.useScheduledChanges,
  useCancelScheduledChange: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("../../api/useUpdatePersonalInfo", () => ({
  useUpdatePersonalInfo: () => ({ mutate: vi.fn(), isPending: false }),
}));

// The lead names come from the staff directory, seeded into the cache below.
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-under-test" }, retry: () => {} }),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: TeamMemberPage } = await import("./TeamMemberPage");

const directory = [
  { employeeId: "LK100001", firstName: "John", lastName: "Smith", workEmail: "john@example.com" },
];

const member = (overrides: Partial<Employee> = {}): Employee =>
  ({
    employeeId: "LK100003",
    firstName: "Jane",
    lastName: "Perera",
    workEmail: "jane@example.com",
    epf: "4521",
    designation: "Senior Engineer",
    externalDesignation: null,
    jobBand: 6,
    businessUnit: "Engineering",
    team: "Platform",
    subTeam: null,
    unit: null,
    leadershipGroups: "Business Leadership",
    company: "WSO2 Lanka",
    office: "Colombo",
    workLocation: "Sri Lanka",
    employmentType: "Permanent",
    house: "Phoenix",
    employeeStatus: "Active",
    employeeThumbnail: null,
    startDate: "2021-03-07",
    continuousServiceDate: null,
    probationEndDate: null,
    agreementEndDate: null,
    resignationDate: null,
    resignationReason: null,
    finalDayInOffice: null,
    finalDayOfEmployment: null,
    managerEmail: "john@example.com",
    managerName: "John Smith",
    additionalManagerEmails: null,
    subordinateCount: 0,
    ...overrides,
  }) as Employee;

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["people-ops", "employees-basic-info", "user-under-test"], directory);
  render(
    <QueryClientProvider client={client}>
      <NotificationsProvider>
        <MemoryRouter initialEntries={["/me/my-team/LK100003"]}>
          <Routes>
            <Route path="/me/my-team/:employeeId" element={<TeamMemberPage />} />
          </Routes>
        </MemoryRouter>
      </NotificationsProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  team.member = member();
  team.error = null;
  team.reportingLine = { isError: false };
  access.privileges = [EMPLOYEE, LEAD];
  access.employeeId = "LK999999";
  scheduled.useScheduledChanges.mockReset();
  scheduled.useScheduledChanges.mockReturnValue({ data: undefined, isError: false });
  personal.data = undefined;
  personal.useMePersonalInfo.mockReset();
  personal.useMePersonalInfo.mockImplementation((_id?: string, enabled?: boolean) => ({
    data: enabled ? personal.data : undefined,
    isPending: !enabled,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }));
  history.useEmployeeHistory.mockReset();
  history.useEmployeeHistory.mockReturnValue({
    data: undefined,
    isPending: true,
    isError: false,
    refetch: vi.fn(),
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("TeamMemberPage reporting line", () => {
  it("says who links an indirect report into the team", () => {
    team.reportingLine = {
      isError: false,
      data: {
        relation: "INDIRECT",
        through: { employeeId: "LK100002", firstName: "Test", lastName: "Person" },
      },
    };
    renderPage();
    expect(screen.getByRole("link", { name: "Test Person" })).toBeInTheDocument();
  });

  // The note is a nicety on top of the record. A backend without the endpoint
  // answers 404, and the record must still show.
  it("shows the record without the note when the reporting line fails", () => {
    team.reportingLine = { isError: true };
    renderPage();
    expect(screen.getByRole("heading", { name: "Jane Perera" })).toBeInTheDocument();
    expect(screen.queryByText(/additional manager/)).toBeNull();
  });
});

describe("TeamMemberPage dates", () => {
  it("shows dates as people-app does", () => {
    renderPage();
    expect(screen.getByText("7 Mar 2021")).toBeInTheDocument();
  });
});

describe("TeamMemberPage General information", () => {
  it("shows everything people-app's profile shows a lead", () => {
    renderPage();
    expect(screen.getByText("Business Leadership")).toBeInTheDocument();
    expect(screen.getByText("4521")).toBeInTheDocument();
    expect(screen.getByText("Sri Lanka")).toBeInTheDocument();
    expect(screen.getByText("Phoenix")).toBeInTheDocument();
    expect(screen.getByText("Employee status")).toBeInTheDocument();
  });

  it("puts the ID and business unit in the header, as people-app does", () => {
    renderPage();
    expect(screen.getByText("ID: LK100003")).toBeInTheDocument();
    expect(screen.getByText("Engineering", { selector: ".MuiChip-label" })).toBeInTheDocument();
  });

  // The backend sends an empty string, not null, when it can't resolve the
  // manager's name, so the page has to name the lead from the directory.
  it("names the lead when the backend couldn't", () => {
    team.member = member({ managerName: "" });
    renderPage();
    expect(screen.getByText("John Smith")).toBeInTheDocument();
  });

  it("counts length of service from the continuous service date", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 0, 15));
    team.member = member({ startDate: "2024-01-15", continuousServiceDate: "2016-01-15" });
    renderPage();
    expect(screen.getByText("Continuous service date")).toBeInTheDocument();
    expect(screen.getByText(/^10 years/)).toBeInTheDocument();
  });

  it("leaves out fields that have nothing to say", () => {
    team.member = member({ externalDesignation: null, probationEndDate: "2020-01-01", agreementEndDate: null });
    renderPage();
    expect(screen.queryByText("External designation")).toBeNull();
    expect(screen.queryByText("Probation end date")).toBeNull();
    expect(screen.queryByText("Agreement end date")).toBeNull();
  });
});

describe("TeamMemberPage resignation details", () => {
  it("shows the reason for someone who is leaving", () => {
    team.member = member({
      employeeStatus: "Marked leaver",
      resignationReason: "Higher studies",
      finalDayOfEmployment: "2026-12-31",
    });
    renderPage();
    expect(screen.getByText("Higher studies")).toBeInTheDocument();
    expect(screen.getByText("Final day of employment")).toBeInTheDocument();
  });

  // resignation_date is an automatic timestamp, not the day someone resigned,
  // so people-app never shows it — and an active member has no resignation.
  it("keeps a stray resignation timestamp off an active member's record", () => {
    team.member = member({ resignationDate: "2026-01-02" });
    renderPage();
    expect(screen.queryByText("Resignation date")).toBeNull();
    expect(screen.queryByText("Final day of employment")).toBeNull();
  });
});

describe("TeamMemberPage QR code", () => {
  it("offers the member's QR code", () => {
    renderPage();
    expect(screen.getByRole("button", { name: "View QR code" })).toBeEnabled();
  });

  it("greys it out for a member with no house", () => {
    team.member = member({ house: null });
    renderPage();
    expect(screen.getByRole("button", { name: "View QR code" })).toBeDisabled();
  });
});

describe("TeamMemberPage history", () => {
  // Fetched with the page, as the People App does for a lead, because each
  // field's history icon reads it.
  it("fetches the member's history with the page, for each field's history", () => {
    renderPage();
    expect(history.useEmployeeHistory).toHaveBeenCalledWith("LK100003");
  });

  it("offers a field's history beside it", () => {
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
          },
        ],
        promotionsUnavailable: false,
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByRole("button", { name: "Team history" })).toBeInTheDocument();
  });

  // Not on your own record, as in the People App — and then nothing asks for
  // the history until the section is opened.
  it("offers no field history on the lead's own record", () => {
    access.employeeId = "LK100003";
    renderPage();
    expect(history.useEmployeeHistory).not.toHaveBeenCalledWith("LK100003");
    expect(screen.queryByRole("button", { name: /history$/ })).toBeNull();
  });

  // The backend sends a lead every change to a report's personal details,
  // with the new value — which is the current value. A lead who can't open
  // Personal information mustn't read it out of History instead.
  describe("personal-info changes", () => {
    beforeEach(() => {
      history.useEmployeeHistory.mockReturnValue({
        data: {
          periods: [
            {
              id: 1,
              employeeId: "LK100003",
              employmentType: "Permanent",
              startDate: "2021-03-07",
              endDate: null,
              workEmail: "jane@example.com",
              continuousServiceRecord: null,
              promotions: [],
            },
          ],
          events: [
            {
              employeePkId: 1,
              field: "personal_email",
              sourceTable: "personal_info_audit",
              previousValue: "jane.old@example.com",
              currentValue: "jane.new@example.com",
              occurredOn: "2025-05-01 09:00:00",
              isSystem: false,
            },
          ],
          promotionsUnavailable: false,
        },
        isPending: false,
        isError: false,
        isFetching: false,
        refetch: vi.fn(),
      });
    });

    it("are hidden from a lead without a People Ops role", () => {
      renderPage();
      fireEvent.click(screen.getByRole("button", { name: "History" }));
      expect(screen.queryByText("jane.new@example.com")).toBeNull();
      expect(screen.queryByRole("tab", { name: /Personal Info/ })).toBeNull();
    });

    it("are shown to a lead who also has Employee View", () => {
      access.privileges = [EMPLOYEE, LEAD, 989];
      renderPage();
      fireEvent.click(screen.getByRole("button", { name: "History" }));
      expect(screen.getByText("jane.new@example.com")).toBeInTheDocument();
    });
  });
});

describe("TeamMemberPage personal information", () => {
  it("is neither shown nor requested for a lead without a People Ops role", () => {
    renderPage();
    expect(screen.queryByRole("button", { name: "Personal information" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Emergency contacts" })).toBeNull();
    const enabledCalls = personal.useMePersonalInfo.mock.calls.filter(([, enabled]) => enabled);
    expect(enabledCalls).toEqual([]);
  });

  it.each([
    ["admin", 999],
    ["Employee View", 989],
    ["Resignation", 985],
  ])("is shown read-only to a lead who also has %s, once opened", (_role, privilege) => {
    access.privileges = [EMPLOYEE, LEAD, privilege];
    personal.data = {
      personalEmail: "jane.personal@example.com",
      emergencyContacts: [],
    } as unknown as EmployeePersonalInfo;
    renderPage();

    const enabledBefore = personal.useMePersonalInfo.mock.calls.filter(([, enabled]) => enabled);
    expect(enabledBefore).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Personal information" }));
    expect(personal.useMePersonalInfo).toHaveBeenLastCalledWith("LK100003", true);
    expect(screen.getByText("jane.personal@example.com")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /edit/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Emergency contacts" })).toBeInTheDocument();
  });

  // The reporting-line note links straight to a colleague's page. Opening a
  // section for one person must not open it — and fetch it — for the next.
  // A lead can be in their own chain (their own row in My Team). That's
  // their own record, which they may read — the People App treats it as the
  // self view and shows it.
  it("is shown to a lead opening their own record", () => {
    access.employeeId = "LK100003";
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Personal information" }));
    expect(personal.useMePersonalInfo).toHaveBeenLastCalledWith("LK100003", true);
  });

  it("starts closed again on the next member's page", () => {
    access.privileges = [EMPLOYEE, LEAD, 989];
    team.reportingLine = {
      isError: false,
      data: {
        relation: "INDIRECT",
        through: { employeeId: "LK100002", firstName: "Test", lastName: "Person" },
      },
    };
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Personal information" }));
    expect(personal.useMePersonalInfo).toHaveBeenLastCalledWith("LK100003", true);

    fireEvent.click(screen.getByRole("link", { name: "Test Person" }));

    expect(screen.getByRole("button", { name: "Personal information" })).toHaveAttribute("aria-expanded", "false");
    expect(personal.useMePersonalInfo).toHaveBeenLastCalledWith("LK100002", false);
  });
});

// As in the People App: a lead who also holds admin, Employee View or
// Resignation sees what's scheduled for their report — never with a cancel,
// since nothing is edited from My Team. A plain lead is refused the list by
// the backend, so it isn't asked for.
describe("TeamMemberPage scheduled changes", () => {
  beforeEach(() => {
    scheduled.useScheduledChanges.mockReset();
    scheduled.useScheduledChanges.mockImplementation((_id: string, enabled: boolean) => ({
      data: enabled
        ? [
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
          ]
        : undefined,
      isError: false,
    }));
  });

  it("are shown, without a cancel, to a lead who also has admin", () => {
    access.privileges = [EMPLOYEE, LEAD, 999];
    renderPage();
    expect(screen.getByText("Team changes on 1 Dec 2026")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("aren't asked for by a plain lead", () => {
    renderPage();
    expect(screen.queryByText(/changes on/)).toBeNull();
    const enabledCalls = scheduled.useScheduledChanges.mock.calls.filter(([, enabled]) => enabled);
    expect(enabledCalls).toEqual([]);
  });
});

describe("TeamMemberPage errors", () => {
  it("says so when the record is refused", () => {
    team.error = new HttpError("/employees/LK100003", 403, "");
    renderPage();
    expect(screen.getByText("You don't have access to this employee's record.")).toBeInTheDocument();
  });
});
