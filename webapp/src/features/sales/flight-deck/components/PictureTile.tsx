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

import { Link } from "react-router";
import { Box } from "@wso2/oxygen-ui";
import { FlightScene, type Scene } from "../flight/art";
import FallbackImage from "./FallbackImage";
import type { Picture } from "../util/contentPicture";

const SHADOW = "var(--fd-shadow)";

/** A page or link as a picture card: a flight picture (or the admin's choice) with the name under it. A link to a page when `to` is given, else a button. */
export default function PictureTile({ label, picture, fallbackScene, pick, to, onClick }: { label: string; picture: Picture; fallbackScene: Scene; pick: string; to?: string; onClick?: () => void }) {
  const sx = {
    display: "block", width: "100%", height: "100%", boxSizing: "border-box", textAlign: "left", textDecoration: "none", cursor: "pointer", p: 0, font: "inherit",
    borderRadius: "18px", overflow: "hidden", color: "var(--fd-ink)", bgcolor: "var(--fd-panel)", border: "1px solid var(--fd-line)", boxShadow: SHADOW,
    transition: "transform .22s cubic-bezier(.4,0,.2,1)", "&:hover": { transform: "translateY(-3px)" },
    "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
  } as const;
  const body = (
    <>
      <Box sx={{ position: "relative", height: 200, overflow: "hidden" }}>
        {picture.kind === "image" ? (
          <FallbackImage src={picture.url} fallback={<FlightScene scene={fallbackScene} pick={pick} />} />
        ) : (
          <FlightScene scene={picture.kind === "scene" ? picture.scene : fallbackScene} pick={pick} />
        )}
      </Box>
      <Box component="span" sx={{ display: "block", p: "16px 18px", fontSize: 16, fontWeight: 600, lineHeight: 1.3, overflowWrap: "anywhere" }}>{label}</Box>
    </>
  );
  return to !== undefined ? (
    <Box component={Link} to={to} aria-label={label} sx={sx}>{body}</Box>
  ) : (
    <Box component="button" type="button" onClick={onClick} aria-label={label} sx={{ ...sx, border: "1px solid var(--fd-line)" }}>{body}</Box>
  );
}
