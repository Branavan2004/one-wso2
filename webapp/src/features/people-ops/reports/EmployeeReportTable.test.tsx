/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { EmployeeStatus } from "../api/peopleOpsTypes";
import { localIsoDate } from "@utils/localDate";

const saveCsv = vi.fn();
const searchPayloads: { filters: Record<string, unknown>; searchString?: string; pagination?: unknown }[] = [];
const result = vi.hoisted(() => ({
  employees: [] as Record<string, unknown>[],
  total: undefined as number | undefined,
  state: "ok" as "ok" | "loading" | "failed",
}));
const downloadMutate = vi.fn((_vars: unknown, opts: { onSuccess: (csv: string) => void }) =>
  opts.onSuccess("a,b\n1,2"),
);

vi.mock("../api/useEmployeeReport", () => ({
  isPeopleBackendConfigured: () => true,
  saveCsv: (...args: unknown[]) => saveCsv(...args),
  useEmployeeSearch: (payload: { filters: Record<string, unknown>; searchString?: string }) => {
    searchPayloads.push(payload);
    if (result.state === "loading") return { data: undefined, isPending: true, isError: false, error: null };
    if (result.state === "failed") {
      return { data: undefined, isPending: false, isError: true, error: new Error("Search failed") };
    }
    return {
      data: { employees: result.employees, totalCount: result.total ?? result.employees.length },
      isLoading: false,
      isError: false,
      error: null,
    };
  },
  useEmployeeReportDownload: () => ({ mutate: downloadMutate, isPending: false }),
}));

const { default: EmployeeReportTable } = await import("./EmployeeReportTable");

beforeEach(() => {
  saveCsv.mockClear();
  downloadMutate.mockClear();
  searchPayloads.length = 0;
  result.employees = [];
  result.total = undefined;
  result.state = "ok";
  vi.useFakeTimers({ toFake: ["Date"] });
  // Just past midnight UTC, which is the previous evening in the suite's zone.
  vi.setSystemTime(new Date("2026-08-31T02:00:00.000Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

const show = () =>
  render(
    <MemoryRouter>
      <EmployeeReportTable
        employeeStatus={EmployeeStatus.Active}
        previewAlertText="Preview"
        countChipLabel="employees"
        downloadFilenamePrefix="active_employees"
      />
    </MemoryRouter>,
  );

// The filename dates the export for whoever downloads it, so it has to carry
// their calendar day. Read from `toISOString()` it would stamp tomorrow on any
// evening export west of Greenwich — a file named for a day that has not
// started yet, which is confusing in a folder of dated reports.
describe("the exported filename", () => {
  it("is stamped with the local calendar day, not the UTC one", async () => {
    show();
    fireEvent.click(await screen.findByRole("button", { name: /export|download/i }));
    await waitFor(() => expect(saveCsv).toHaveBeenCalled());

    // Computed, not hardcoded: which day 02:00 UTC falls on depends on the
    // zone, and the suite is only pinned to one by default. In the pinned zone
    // this is 30 Aug while `toISOString()` would say 31 Aug.
    const [, filename] = saveCsv.mock.calls[0];
    expect(filename).toBe(`active_employees_${localIsoDate()}.csv`);
  });
});

// With future joiners not excluded, both the preview and the export must ask
// for the New joiner status too — otherwise they can never include them.
describe("future joiners on the Active report", () => {
  const showIncludingFutureJoiners = () =>
    render(
      <MemoryRouter>
        <EmployeeReportTable
          employeeStatus={EmployeeStatus.Active}
          previewAlertText="Preview"
          countChipLabel="employees"
          downloadFilenamePrefix="active_employees"
          showExcludeFutureFilter={false}
        />
      </MemoryRouter>,
    );

  it("are asked for in the preview", () => {
    showIncludingFutureJoiners();
    const last = searchPayloads[searchPayloads.length - 1];
    expect(last.filters.employeeStatuses).toContain(EmployeeStatus.NewJoiner);
  });

  it("are asked for in the export", async () => {
    showIncludingFutureJoiners();
    fireEvent.click(await screen.findByRole("button", { name: /export|download/i }));
    await waitFor(() => expect(downloadMutate).toHaveBeenCalled());
    const vars = downloadMutate.mock.calls[0][0] as { filters: Record<string, unknown> };
    expect(vars.filters.employeeStatuses).toContain(EmployeeStatus.NewJoiner);
  });
});

// The personal columns start unticked, so "fewer than all" is the default, not
// a change worth flagging — the People App badges it anyway.
describe("paging", () => {
  it("uses the standard pager, as All Employees and My Team do", () => {
    result.employees = Array.from({ length: 10 }, (_, i) => ({ employeeId: `LK${100 + i}`, firstName: "Asha" }));
    result.total = 57;
    show();
    expect(screen.getByText("Rows per page:")).toBeInTheDocument();
    expect(screen.getByText("1–10 of 57")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(searchPayloads[searchPayloads.length - 1].pagination).toEqual({ limit: 10, offset: 10 });
  });

  it("keeps the last count while the next page loads", () => {
    result.employees = Array.from({ length: 10 }, (_, i) => ({ employeeId: `LK${100 + i}`, firstName: "Asha" }));
    result.total = 57;
    show();
    result.state = "loading";
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(screen.getByText("11–20 of 57")).toBeInTheDocument();
  });

  // That count may be the last result's: a page picked from it could be past
  // the end of the new one, an empty page with no pager to leave it by.
  it("can't be used while a page loads", () => {
    result.employees = Array.from({ length: 10 }, (_, i) => ({ employeeId: `LK${100 + i}`, firstName: "Asha" }));
    result.total = 57;
    show();
    result.state = "loading";
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(screen.getByRole("button", { name: "Go to next page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Go to previous page" })).toBeDisabled();
  });

  // The count would belong to the last result, which the error has replaced.
  it("hides when a load fails, rather than showing the last result's count", () => {
    result.employees = Array.from({ length: 10 }, (_, i) => ({ employeeId: `LK${100 + i}`, firstName: "Asha" }));
    result.total = 57;
    show();
    result.state = "failed";
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(screen.getByText("Couldn't load employees")).toBeInTheDocument();
    expect(screen.queryByText(/of 57/)).toBeNull();
    expect(screen.queryByText("Rows per page:")).toBeNull();
  });
});

describe("the count", () => {
  it("is the shared count chip, at the end of the toolbar as on All Employees", () => {
    result.total = 57;
    show();
    const chip = screen.getByText("employees").closest(".MuiChip-root")!;
    expect(chip).toHaveTextContent("employees57");
    const exportCsv = screen.getByRole("button", { name: /Export CSV/ });
    expect(exportCsv.compareDocumentPosition(chip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("the preview table", () => {
  it("is on white, not the page's grey", () => {
    render(
      <MemoryRouter>
        <EmployeeReportTable
          employeeStatus={EmployeeStatus.Active}
          previewAlertText="Preview"
          countChipLabel="employees"
          downloadFilenamePrefix="active_employees"
          showExcludeFutureFilter={false}
        />
      </MemoryRouter>,
    );
    const frame = screen.getByRole("table").closest<HTMLElement>(".MuiTableContainer-root")!;
    expect(getComputedStyle(frame).backgroundColor).toBe("rgb(255, 255, 255)");
  });
});

describe("the Columns button", () => {
  it("isn't flagged as changed before anyone changes the columns", async () => {
    show();
    await userEvent.setup().hover(screen.getByRole("button", { name: /columns/i }));
    expect(await screen.findByText("Choose which columns to export")).toBeInTheDocument();
  });

  // The preview lists emails where the CSV has names; the People App's
  // heading said so.
  it("heads the preview's Additional Manager column as emails, the picker as the CSV has it", async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("button", { name: /columns/i }));
    await user.click(screen.getByRole("button", { name: "Deselect all" }));
    await user.click(screen.getByRole("checkbox", { name: "Additional Manager" }));
    await user.click(screen.getByRole("button", { name: "Apply" }));

    expect(screen.getByRole("columnheader", { name: "Additional Manager (Emails)" })).toBeInTheDocument();
  });
});

// The backend refuses search text outside its pattern with a 400, which read
// as "Couldn't load the report preview." Now the box says why, and the text
// never goes out.
describe("the search box", () => {
  it("explains text the backend would refuse, and doesn't send it", async () => {
    show();
    fireEvent.change(screen.getByLabelText("Search employees"), { target: { value: "smith (" } });
    expect(await screen.findByText("Letters, numbers, spaces and @ . _ - ' + only.")).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(searchPayloads.some((p) => p.searchString?.includes("("))).toBe(false);
  });

  it("still searches for text the backend accepts", async () => {
    show();
    fireEvent.change(screen.getByLabelText("Search employees"), { target: { value: "o'brien" } });
    await waitFor(() => expect(searchPayloads.some((p) => p.searchString === "o'brien")).toBe(true));
  });
});
