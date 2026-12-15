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

import type { JSX } from "react";
import { Typography } from "@wso2/oxygen-ui";
import type { RewardsApprovalEmployee } from "@features/rewards/api/rewardsTypes";
import { employeeLabel } from "../util/approvalsView";

interface EmployeeNameProps {
  readonly employee: RewardsApprovalEmployee;
}

/**
 * The claimant as an approver reads them: their name, then their email under it as text, unless the email is the
 * name already (the token gave none). The email is shown here and nowhere in a title, key or toast.
 */
export default function EmployeeName({ employee }: EmployeeNameProps): JSX.Element {
  const label = employeeLabel(employee);
  return (
    <>
      <Typography variant="body2" sx={{ fontWeight: 500 }}>
        {label}
      </Typography>
      {label !== employee.email ? (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
          {employee.email}
        </Typography>
      ) : null}
    </>
  );
}
