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

// Correcting a recorded departure, as the People App lets admin and
// Resignation do: admin through job-info with what changed, Resignation
// through /resignation with all three details.

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Employee } from "@features/my/api/types";

const jobInfo = vi.hoisted(() => ({ mutateAsync: vi.fn() }));
vi.mock("../api/useUpdateJobInfo", () => ({
  useUpdateJobInfo: () => ({ mutateAsync: jobInfo.mutateAsync, isPending: false }),
}));
const resignation = vi.hoisted(() => ({ mutateAsync: vi.fn() }));
vi.mock("../api/useRecordResignation", () => ({
  useRecordResignation: () => ({ mutateAsync: resignation.mutateAsync, isPending: false }),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: EditableResignationDetails } = await import("./EditableResignationDetails");

const leaver = (overrides: Partial<Employee> = {}): Employee =>
  ({
    employeeId: "LK100003",
    firstName: "Jane",
    lastName: "Perera",
    employeeStatus: "Marked leaver",
    finalDayInOffice: "2026-12-20",
    finalDayOfEmployment: "2026-12-31",
    resignationReason: "Higher Studies - Overseas",
    ...overrides,
  }) as Employee;

const show = (employee: Employee, { canEdit = true, asAdmin = true } = {}) =>
  render(
    <NotificationsProvider>
      <EditableResignationDetails employee={employee} employeeId="LK100003" canEdit={canEdit} asAdmin={asAdmin} />
    </NotificationsProvider>,
  );

const setDate = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

// A closing dialog still hides the page behind it, so a query made too soon
// finds nothing whether the thing is there or not.
const dialogGone = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

beforeEach(() => {
  jobInfo.mutateAsync.mockReset();
  jobInfo.mutateAsync.mockResolvedValue(undefined);
  resignation.mutateAsync.mockReset();
  resignation.mutateAsync.mockResolvedValue(undefined);
});

describe("EditableResignationDetails", () => {
  it("isn't editable for someone who may only read the record", () => {
    show(leaver(), { canEdit: false });
    expect(screen.getByText("Higher Studies - Overseas")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  // The only way back in to details that were cleared — the People App keeps
  // the section for editors even then.
  it("stays on the record for an editor when every detail is empty", () => {
    const empty = { finalDayInOffice: null, finalDayOfEmployment: null, resignationReason: null };
    show(leaver(empty));
    expect(screen.getByText("Resignation details")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("starts from the recorded details, with nothing to save until one changes", async () => {
    show(leaver());
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText(/Last day in office/)).toHaveValue("2026-12-20");
    expect(screen.getByRole("combobox", { name: /Resignation reason/ })).toHaveValue("Higher Studies - Overseas");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("lists the change for confirmation, then sends admin's through job-info alone", async () => {
    show(leaver());
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    setDate(/Final day of employment/, "2027-01-15");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    const dialog = screen.getByRole("dialog", { name: "Confirm update" });
    expect(within(dialog).getByText("Update Resignation details?")).toBeInTheDocument();
    expect(within(dialog).getByText("Final day of employment")).toBeInTheDocument();
    expect(within(dialog).getByText("31 Dec 2026")).toBeInTheDocument();
    expect(within(dialog).getByText("15 Jan 2027")).toBeInTheDocument();
    expect(jobInfo.mutateAsync).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Update" }));
    expect(jobInfo.mutateAsync).toHaveBeenCalledWith({ finalDayOfEmployment: "2027-01-15" });
    expect(resignation.mutateAsync).not.toHaveBeenCalled();
    expect(await screen.findByText("Resignation details updated")).toBeInTheDocument();
    await dialogGone();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  // job-info is admin's alone; /resignation takes the whole departure.
  it("sends Resignation's through /resignation, with all three details", async () => {
    show(leaver(), { asAdmin: false });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    setDate(/Last day in office/, "2026-12-24");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Update" }));
    expect(resignation.mutateAsync).toHaveBeenCalledWith({
      finalDayInOffice: "2026-12-24",
      finalDayOfEmployment: "2026-12-31",
      resignationReason: "Higher Studies - Overseas",
    });
    expect(jobInfo.mutateAsync).not.toHaveBeenCalled();
  });

  it("says what's missing instead of asking to confirm", async () => {
    show(leaver());
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.clear(screen.getByRole("combobox", { name: /Resignation reason/ }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByText("Resignation reason is required")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the edit open and says why when the save fails", async () => {
    jobInfo.mutateAsync.mockRejectedValue(new Error("Resignation details can only be set when employee status is 'Left' or 'Marked leaver'"));
    show(leaver());
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    setDate(/Final day of employment/, "2027-01-15");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Update" }));
    expect(await screen.findByText(/Couldn't update the resignation details\./)).toBeInTheDocument();
    await dialogGone();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
  });

  it("asks before throwing an edit away", async () => {
    show(leaver());
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    setDate(/Final day of employment/, "2027-01-15");
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Discard" }));
    await dialogGone();
    expect(screen.getByText("31 Dec 2026")).toBeInTheDocument();
    expect(jobInfo.mutateAsync).not.toHaveBeenCalled();
  });
});
