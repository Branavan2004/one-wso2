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
import { alpha, Chip } from "@wso2/oxygen-ui";

/**
 * The "App" tag next to an app's name in the search: in the dropdown's Best
 * Match row (`dense`) and in the results page's Apps section.
 */
export default function AppChip({ dense = false }: { dense?: boolean }): JSX.Element {
  return (
    <Chip
      label="App"
      size="small"
      sx={{
        height: dense ? 18 : 20,
        fontSize: dense ? 10.5 : 11,
        fontWeight: 600,
        borderRadius: 0.5,
        bgcolor: (t) => alpha(t.palette.primary.main, t.palette.mode === "dark" ? 0.2 : 0.12),
        color: "primary.main",
      }}
    />
  );
}
