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

import { Box, Typography } from "@wso2/oxygen-ui";
import { PartSources } from "../SourceLinks";

const KINDS = {
  info: { label: "Note", color: "#0369A1", dark: "#7DD3FC" },
  internal: { label: "Internal only", color: "#B45309", dark: "#FFB547" },
  gap: { label: "Gap in the sources", color: "#B91C1C", dark: "#FCA5A5" },
} as const;

/** A short note: general, internal only, or a gap (something the linked contents don't cover). */
export default function CalloutBlockView({ kind, text, sources }: { kind: "info" | "internal" | "gap"; text: string; sources: number[] }) {
  const k = KINDS[kind];
  const ink = `light-dark(${k.color}, ${k.dark})`;
  return (
    <Box role="note" aria-label={k.label} sx={{ p: 2, borderRadius: "10px", border: 1, borderLeft: 4, borderStyle: kind === "gap" ? "dashed" : "solid", borderColor: ink, bgcolor: "action.hover" }}>
      <Typography className="hud-eyebrow" variant="caption" sx={{ display: "block", mb: 0.5, fontWeight: 700, color: ink }}>{k.label}</Typography>
      <Typography sx={{ lineHeight: 1.6, overflowWrap: "anywhere" }}>{text}</Typography>
      <PartSources numbers={sources} />
    </Box>
  );
}
