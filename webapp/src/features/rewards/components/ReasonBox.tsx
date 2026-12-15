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
import { alpha, Box, Typography } from "@wso2/oxygen-ui";

interface ReasonBoxProps {
  /** Why the claim was rejected, as the approver wrote it. Shown as text. */
  readonly reason: string;
  /** The look My Claims' list gives it (an error tint, a small gap above); false is the drawer's (paper). */
  readonly tinted?: boolean;
}

/** "Reason: ..." in a box outlined in the error colour, for a rejection's reason. */
export default function ReasonBox({ reason, tinted = false }: ReasonBoxProps): JSX.Element {
  return (
    <Box
      sx={(theme) => ({
        ...(tinted ? { mt: 0.75 } : {}),
        px: 1.25,
        py: 1,
        borderRadius: 1,
        border: 1,
        borderColor: alpha(theme.palette.error.main, 0.4),
        bgcolor: tinted ? alpha(theme.palette.error.main, 0.08) : "background.paper",
      })}
    >
      <Typography variant="body2" component="div">
        <strong>Reason:</strong> {reason}
      </Typography>
    </Box>
  );
}
