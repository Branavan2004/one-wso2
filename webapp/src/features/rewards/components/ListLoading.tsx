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
import { Box, Skeleton } from "@wso2/oxygen-ui";

interface ListLoadingProps {
  /** What is loading, as a screen reader hears it: "Loading the claims". */
  readonly label: string;
  /** How many row placeholders to show. Default 3. */
  readonly rows?: number;
  /** The height of each row placeholder, in pixels. Default 64. */
  readonly rowHeight?: number;
  /** How many filter chip placeholders to show above the rows. Default none. */
  readonly chips?: number;
}

/** Placeholders shaped like a list's filter chips and rows, announced as busy while the first page loads. */
export default function ListLoading({ label, rows = 3, rowHeight = 64, chips = 0 }: ListLoadingProps): JSX.Element {
  return (
    <Box role="status" aria-busy="true" aria-label={label} sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {chips > 0 ? (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
          {Array.from({ length: chips }, (_, i) => (
            <Skeleton key={i} variant="rounded" width={110} height={32} />
          ))}
        </Box>
      ) : null}
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} variant="rounded" height={rowHeight} />
      ))}
    </Box>
  );
}
