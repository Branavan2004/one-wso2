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

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const save = vi.hoisted(() => ({ mutateAsync: vi.fn() }));
vi.mock("../api/useRecordResignation", () => ({
  useRecordResignation: () => ({ mutateAsync: save.mutateAsync, isPending: false }),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: ResignEmployeeDialog } = await import("./ResignEmployeeDialog");

const onClose = vi.fn();
const show = () =>
  render(
    <NotificationsProvider>
      <ResignEmployeeDialog open employeeId="LK100003" employeeName="Jane Perera" onClose={onClose} />
    </NotificationsProvider>,
  );

const setDate = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  save.mutateAsync.mockReset();
  save.mutateAsync.mockResolvedValue(undefined);
  onClose.mockReset();
});

describe("ResignEmployeeDialog", () => {
  it("says what recording it does, as the People App does", () => {
    show();
    expect(screen.getByText("Resign employee")).toBeInTheDocument();
    expect(screen.getByText("Recording these details marks Jane Perera as a leaver.")).toBeInTheDocument();
  });

  it("says what's missing once Resign is pressed, and sends nothing", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "Resign" }));
    expect(screen.getByText("Last day in office is required")).toBeInTheDocument();
    expect(screen.getByText("Final day of employment is required")).toBeInTheDocument();
    expect(screen.getByText("Resignation reason is required")).toBeInTheDocument();
    expect(save.mutateAsync).not.toHaveBeenCalled();
  });

  it("won't resign with the final day before the last day in office", () => {
    show();
    setDate(/Last day in office/, "2026-12-10");
    setDate(/Final day of employment/, "2026-12-01");
    expect(screen.getByText("Final day of employment cannot be before the last day in office")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resign" })).toBeDisabled();
  });

  it("records the resignation, with the listed reason's own spelling", async () => {
    show();
    const user = userEvent.setup();
    setDate(/Last day in office/, "2026-12-01");
    setDate(/Final day of employment/, "2026-12-31");
    await user.type(screen.getByRole("combobox", { name: /Resignation reason/ }), "retirement");
    await user.click(screen.getByRole("button", { name: "Resign" }));
    expect(save.mutateAsync).toHaveBeenCalledWith({
      finalDayInOffice: "2026-12-01",
      finalDayOfEmployment: "2026-12-31",
      resignationReason: "Retirement",
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await screen.findByText(/Jane Perera is now a marked leaver/)).toBeInTheDocument();
  });

  it("offers to add a reason that isn't on the list", async () => {
    show();
    await userEvent.type(screen.getByRole("combobox", { name: /Resignation reason/ }), "Family move");
    expect(await screen.findByRole("option", { name: 'Add "Family move"' })).toBeInTheDocument();
  });

  it("keeps the dialog open and says why when saving fails", async () => {
    save.mutateAsync.mockRejectedValue(new Error("Employee not found"));
    show();
    const user = userEvent.setup();
    setDate(/Last day in office/, "2026-12-01");
    setDate(/Final day of employment/, "2026-12-31");
    await user.type(screen.getByRole("combobox", { name: /Resignation reason/ }), "Retirement");
    await user.click(screen.getByRole("button", { name: "Resign" }));
    expect(await screen.findByText(/Couldn't record the resignation/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});
