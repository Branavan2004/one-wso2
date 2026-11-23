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

import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const table = vi.hoisted(() => ({ props: null as Record<string, unknown> | null }));
vi.mock("../reports/EmployeeReportTable", () => ({
  default: (props: Record<string, unknown>) => {
    table.props = props;
    return null;
  },
}));
vi.mock("../components/PeopleOpsShell", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

const { default: ResignationsReportPage } = await import("./ResignationsReportPage");

describe("ResignationsReportPage", () => {
  // The People App's Resignations report counts people serving notice by
  // default, so its total and its CSV include them (decision, 2026-11-23).
  it("includes people serving notice by default, as the People App does", () => {
    render(<ResignationsReportPage />);
    expect(table.props).toMatchObject({
      showIncludeMarkedLeaversFilter: true,
      defaultIncludeMarkedLeavers: true,
    });
  });
});
