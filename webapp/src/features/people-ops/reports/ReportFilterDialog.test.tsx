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
import ReportFilterDialog, { type ReportFilterDialogProps } from "./ReportFilterDialog";
import { EmployeeStatus } from "../api/peopleOpsTypes";
import type { OrgMasterData } from "../api/useOrgMasterData";

const masterData: OrgMasterData = {
  businessUnits: [],
  teams: [],
  subTeams: [],
  units: [],
  careerFunctions: [],
  designations: [{ id: 1, label: "Software Engineer" }],
  companies: [],
  offices: [],
  employmentTypes: [],
  leadershipGroups: [
    { id: 7, label: "Business Leadership" },
    { id: 8, label: "Senior Leadership" },
  ],
  isLoading: false,
  isError: false,
};

const show = (props: Partial<ReportFilterDialogProps> = {}) =>
  render(
    <ReportFilterDialog
      open
      onClose={vi.fn()}
      applied={{ employeeStatus: EmployeeStatus.Active }}
      onApply={vi.fn()}
      onClearAll={vi.fn()}
      masterData={masterData}
      managerEmails={[]}
      {...props}
    />,
  );

describe("ReportFilterDialog", () => {
  // The backend stores "Not Specified" (its column default); "Other" matched
  // nobody, and nobody could filter on Not Specified.
  it("offers the genders the backend stores", async () => {
    show();
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Gender" }));
    const options = (await screen.findAllByRole("option")).map((o) => o.textContent);
    expect(options).toEqual(["Male", "Female", "Not Specified"]);
  });

  // It filters on the designation, and the People App calls it that.
  it("labels the designation filter as the People App does", () => {
    show();
    expect(screen.getByRole("combobox", { name: "Designation" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Job role" })).toBeNull();
  });

  // The People App's "Leadership Attribute (has all selected)": the backend
  // keeps only people holding every attribute chosen.
  it("filters on leadership attributes, keeping people who hold all of them", async () => {
    const onApply = vi.fn();
    show({ onApply });
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox", { name: /Leadership attributes/ }));
    await user.click(await screen.findByRole("option", { name: "Senior Leadership" }));
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ leadershipGroupIds: [8] }));
  });

  it("says so when the manager list couldn't be loaded", () => {
    show({ managersError: true });
    expect(screen.getByText(/manager list couldn't be loaded/i)).toBeInTheDocument();
  });
});
