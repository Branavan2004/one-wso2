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
import { Box, Typography } from "@wso2/oxygen-ui";

/** The no-refunds rule, in a warning colour, where the shopper commits to paying. */
export default function FinalSaleNote(): JSX.Element {
  return (
    <Typography
      variant="body2"
      // Not `warning.main`: that yellow is about 1.9:1 on white. `warning.dark` (#8A5A00) is about 5.9:1 in light mode,
      // and `warning.light` at least 9:1 on the dark surfaces.
      sx={(theme) => ({ color: "warning.dark", ...theme.applyStyles("dark", { color: "warning.light" }) })}
    >
      <Box component="strong" sx={{ fontWeight: 600 }}>
        Note:
      </Box>{" "}
      Paid orders are final. There are no cancellations, returns or refunds.
    </Typography>
  );
}
