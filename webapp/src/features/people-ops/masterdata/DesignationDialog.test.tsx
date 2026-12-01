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

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DesignationDialog from "./DesignationDialog";
import type { CareerFunction, Designation } from "./careerFunctions";

const engineering: CareerFunction = { id: 1, careerFunction: "Engineering", isActive: true, activeEmployeeCount: 0 };
const engineer: Designation = {
  id: 7,
  designation: "Engineer",
  jobBand: 5,
  careerFunctionId: 1,
  isActive: true,
  activeEmployeeCount: 0,
};

const editEngineer = () =>
  render(
    <DesignationDialog
      designation={engineer}
      defaultCareerFunctionId={null}
      careerFunctions={[engineering]}
      designations={[engineer]}
      onSave={vi.fn()}
      onClose={vi.fn()}
    />,
  );

describe("DesignationDialog", () => {
  // The same band written another way sends nothing, so it isn't a change to
  // save: an empty update would come back from the backend as an error.
  it("keeps Save off when the job band is the same number written differently", () => {
    editEngineer();
    fireEvent.change(screen.getByLabelText(/Job band/), { target: { value: "05" } });
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("turns Save on for a different job band", () => {
    editEngineer();
    fireEvent.change(screen.getByLabelText(/Job band/), { target: { value: "6" } });
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });
});
