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

// The earlier employment a relocation would carry service from, opened from
// an ⓘ beside the Relocation option: what it was, so the right one is linked.
// The People App's "Continuous Service Record" panel, with the same fields.

import { useState } from "react";
import { Box, IconButton, Popover, Tooltip, Typography } from "@wso2/oxygen-ui";
import { InfoIcon } from "@wso2/oxygen-ui-icons-react";
import type { ServiceRecord } from "../api/useEditorLists";
import { priorEmploymentFields } from "./priorEmployment";

export default function PriorEmploymentDetails({ record }: { record: ServiceRecord }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const label = `Details of earlier employment ${record.employeeId}`;

  return (
    <>
      <Tooltip title="Earlier employment details" describeChild>
        <IconButton size="small" aria-label={label} onClick={(e) => setAnchor(e.currentTarget)}>
          <InfoIcon size={16} />
        </IconButton>
      </Tooltip>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{ paper: { role: "dialog", "aria-label": label, sx: { p: 2, minWidth: 300, maxWidth: 400 } } }}
      >
        <Typography
          sx={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "text.secondary",
            mb: 1,
          }}
        >
          Earlier employment
        </Typography>
        <Box
          component="dl"
          sx={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 2, rowGap: 0.75, m: 0 }}
        >
          {priorEmploymentFields(record).map(([name, value]) => (
            <Box key={name} sx={{ display: "contents" }}>
              <Typography component="dt" sx={{ fontSize: 12.5, color: "text.secondary" }}>
                {name}
              </Typography>
              <Typography component="dd" sx={{ fontSize: 13, fontWeight: 500, m: 0, wordBreak: "break-word" }}>
                {value}
              </Typography>
            </Box>
          ))}
        </Box>
      </Popover>
    </>
  );
}
