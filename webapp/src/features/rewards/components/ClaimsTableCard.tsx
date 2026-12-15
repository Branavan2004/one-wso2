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

import type { JSX, ReactNode } from "react";
import { Card, Table } from "@wso2/oxygen-ui";

interface ClaimsTableCardProps {
  /** Names the box and the table in it. */
  readonly label: string;
  /** The width below which the box scrolls sideways instead of squeezing the columns. */
  readonly minWidth: number;
  /** True while another filter's claims are on their way and these are the last ones shown. */
  readonly busy: boolean;
  /** The table's head and body. */
  readonly children: ReactNode;
}

/**
 * A list of claims as a table inside a flat card that scrolls sideways, and that a keyboard can scroll. The one frame
 * of My Claims, of the Approvals tabs and of the catalog's History: it is marked busy and dimmed while the rows shown
 * are the last filter's.
 */
export default function ClaimsTableCard({ label, minWidth, busy, children }: ClaimsTableCardProps): JSX.Element {
  return (
    <Card
      variant="outlined"
      role="region"
      aria-label={label}
      aria-busy={busy}
      tabIndex={0}
      sx={{ borderRadius: 1.5, overflowX: "auto", opacity: busy ? 0.6 : 1 }}
    >
      <Table size="small" aria-label={label} sx={{ minWidth }}>
        {children}
      </Table>
    </Card>
  );
}
