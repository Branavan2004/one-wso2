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

import type { JSX, ReactNode, RefObject } from "react";
import { alpha, Box, Typography } from "@wso2/oxygen-ui";
import type { RewardsClaimStatus } from "../api/rewardsTypes";
import { STATUS_ICON, STATUS_TONE } from "./claimStatusLook";

const MARK_SIZE = 18;

interface StandingBoxProps {
  readonly status: RewardsClaimStatus;
  /** Lets the drawer give the box focus, as it does once a withdrawal has settled. */
  readonly boxRef: RefObject<HTMLDivElement | null>;
  /** What the box says, one block each: a line of text, or an element such as the reason box. */
  readonly lines: readonly ReactNode[];
}

/**
 * Where a claim stands, in words and a mark, coloured by its state: the frame of the box, and `lines` in it. A live
 * region, so a state that changes under the reader (a withdrawal, a decision found by a refetch) is announced. It
 * can be given focus (`tabIndex` -1), which a drawer does once the control the reader was on is gone.
 */
export default function StandingBox({ status, boxRef, lines }: StandingBoxProps): JSX.Element {
  const tone = STATUS_TONE[status];
  const Icon = STATUS_ICON[status];
  return (
    <Box
      ref={boxRef}
      role="status"
      aria-label="Where it stands"
      // Not in the tab order, but focusable by the drawer: it takes focus after a withdrawal.
      tabIndex={-1}
      sx={(theme) => ({
        display: "flex",
        alignItems: "flex-start",
        gap: 1.5,
        px: 2,
        py: 1.75,
        borderRadius: 1.5,
        border: 1,
        borderColor: tone === "neutral" ? "divider" : alpha(theme.palette[tone].main, 0.4),
        bgcolor: tone === "neutral" ? theme.palette.action.hover : alpha(theme.palette[tone].main, 0.08),
      })}
    >
      <Box sx={{ display: "flex", mt: 0.25, color: tone === "neutral" ? "text.secondary" : `${tone}.main` }}>
        <Icon size={MARK_SIZE} aria-hidden="true" />
      </Box>
      <Box sx={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
        {lines.map((line, i) => (
          <Typography key={i} variant="body2" component="div" sx={{ overflowWrap: "anywhere" }}>
            {line}
          </Typography>
        ))}
      </Box>
    </Box>
  );
}
