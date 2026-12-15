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

import { useId, type JSX, type ReactNode } from "react";
import { Box, Drawer, IconButton, Skeleton, Typography } from "@wso2/oxygen-ui";
import { XIcon } from "@wso2/oxygen-ui-icons-react";
import type { RewardsClaimStatus } from "../api/rewardsTypes";
import ClaimStatusChip from "./ClaimStatusChip";

const ICON_SIZE = 18;

interface DrawerFrameProps {
  /** The claim number shown above the title, such as "RW-0012". None is shown when it is absent. */
  readonly claimNo?: string | null;
  /** The claim's state, shown as a chip beside the number. None is shown when it is absent. */
  readonly status?: RewardsClaimStatus | null;
  /** The drawer's heading, which names the dialog. */
  readonly title: string;
  /** One line of text under the title. */
  readonly subtitle?: string | null;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/**
 * The right-hand drawer a claim opens in, over My Claims and over the approval lists: a labelled, modal dialog (500
 * px wide on a wide screen, the whole width on a narrow one) with a header (the claim number and its state, the
 * title, a line under it, and Close) and a body that scrolls on its own, so the page behind keeps its place.
 */
export default function DrawerFrame({
  claimNo,
  status,
  title,
  subtitle,
  onClose,
  children,
}: DrawerFrameProps): JSX.Element {
  const titleId = useId();
  return (
    <Drawer
      anchor="right"
      open
      onClose={onClose}
      slotProps={{
        paper: {
          sx: { width: { xs: "100%", sm: 500 }, maxWidth: "100%" },
          role: "dialog",
          "aria-modal": true,
          "aria-labelledby": titleId,
        },
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-start",
          gap: 1.5,
          pt: 2.5,
          pb: 2,
          pl: 3,
          pr: 2.5,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.25 }}>
            {claimNo ? (
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                {claimNo}
              </Typography>
            ) : null}
            {status ? <ClaimStatusChip status={status} /> : null}
          </Box>
          <Typography id={titleId} component="h2" variant="h6" sx={{ m: 0, overflowWrap: "anywhere" }}>
            {title}
          </Typography>
          {subtitle ? (
            <Typography variant="body2" color="text.secondary">
              {subtitle}
            </Typography>
          ) : null}
        </Box>
        <IconButton aria-label="Close" onClick={onClose} sx={{ width: 44, height: 44, flexShrink: 0 }}>
          <XIcon size={ICON_SIZE} aria-hidden="true" />
        </IconButton>
      </Box>
      <Box
        sx={{ flex: 1, overflowY: "auto", px: 3, pt: 2.5, pb: 3.5, display: "flex", flexDirection: "column", gap: 2.5 }}
      >
        {children}
      </Box>
    </Drawer>
  );
}

/** Placeholders shaped like the standing box, the details and a section, while a claim is on its way. */
export function DrawerLoading(): JSX.Element {
  return (
    <Box
      role="status"
      aria-busy="true"
      aria-label="Loading the claim"
      sx={{ display: "flex", flexDirection: "column", gap: 2 }}
    >
      <Skeleton variant="rounded" height={72} />
      <Skeleton variant="rounded" height={140} />
      <Skeleton variant="rounded" height={96} />
    </Box>
  );
}
