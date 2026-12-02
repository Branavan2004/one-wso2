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

import { Box, Chip, Skeleton } from "@wso2/oxygen-ui";

/** A list's count beside its toolbar, such as "Total 923": a small label and the number. */
export default function CountChip({
  label,
  value,
  loading,
}: {
  label: string;
  value: number | undefined;
  loading: boolean;
}) {
  return (
    <Chip
      size="small"
      variant="outlined"
      label={
        <Box component="span" sx={{ display: "inline-flex", gap: 0.75, alignItems: "center" }}>
          <Box component="span" sx={{ fontSize: 11, color: "text.secondary", fontWeight: 600 }}>
            {label}
          </Box>
          {loading ? <Skeleton variant="text" width={28} /> : <Box component="span">{value ?? "—"}</Box>}
        </Box>
      }
    />
  );
}
