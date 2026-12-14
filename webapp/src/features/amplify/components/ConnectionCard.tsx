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
import { Box, Chip, Typography } from "@wso2/oxygen-ui";
import { AMPLIFY_RADIUS } from "../util/radius";
import { CONNECTION_ACTION_WIDTH } from "../util/connectionCard";

/** A card's status chip, beside its title. */
export type ConnectionStatus = {
  /** What the chip says, for example "Connected" or "Off". */
  label: string;
  /** The chip's colour: green when on, amber when it needs attention, grey when off. */
  color: "success" | "warning" | "default";
};

/**
 * One card on Settings > My Connections (LinkedIn, Reach, Tagging): icon, then the title with its status chip and the
 * detail under it, then the action in a fixed-width column on the right. The icon and text stay together; on narrow
 * screens only the action column moves under them.
 */
export function ConnectionCard({
  label,
  icon,
  title,
  status,
  children,
  action,
}: {
  label: string;
  icon: ReactNode;
  title: string;
  status?: ConnectionStatus;
  children?: ReactNode;
  action: ReactNode;
}) {
  return (
    <Box
      component="section"
      aria-label={label}
      sx={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        columnGap: 2,
        rowGap: 1.5,
        p: 2,
        border: 1,
        borderColor: "divider",
        borderRadius: AMPLIFY_RADIUS,
      }}
    >
      <Box sx={{ flex: "1 1 220px", minWidth: 0, display: "flex", alignItems: "center", gap: 2 }}>
        <Box sx={{ color: "primary.main", display: "flex", flexShrink: 0 }}>
          {icon}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            flexWrap: "wrap",
          }}
        >
          <Typography sx={{ fontWeight: 600 }}>{title}</Typography>
          {status && (
            <Chip size="small" label={status.label} color={status.color} />
          )}
        </Box>
        {children}
        </Box>
      </Box>
      <Box
        sx={{
          width: CONNECTION_ACTION_WIDTH,
          flexShrink: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 0.5,
        }}
      >
        {action}
      </Box>
    </Box>
  );
}

/** The secondary line(s) under a card's title. */
export function ConnectionDetail({
  id,
  children,
  role,
}: {
  id?: string;
  children: ReactNode;
  role?: string;
}) {
  return (
    <Typography
      id={id}
      role={role}
      variant="body2"
      color="text.secondary"
      sx={{ mt: 0.5 }}
    >
      {children}
    </Typography>
  );
}
