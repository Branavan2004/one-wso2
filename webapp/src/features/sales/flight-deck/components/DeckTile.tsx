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
import type { LucideIcon } from "@wso2/oxygen-ui-icons-react";

/** A quick link as the Flight Deck design draws it: a dark rounded card, a tinted icon square, the label below. The pin (My Board) is orange, the rest blue. */
export default function DeckTile({ label, icon: Icon, hot, to }: { label: string; icon: LucideIcon; hot: boolean; to: string }) {
  const ink = hot ? "var(--fd-accent)" : "var(--fd-blue)";
  return (
    <Box
      component={Link}
      to={to}
      sx={{
        textDecoration: "none", color: "var(--fd-ink)", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", p: "22px 10px", borderRadius: "18px",
        bgcolor: "var(--fd-panel)", border: "1px solid var(--fd-line)", boxShadow: "var(--fd-shadow)",
        transition: "transform .22s cubic-bezier(.4,0,.2,1), box-shadow .22s",
        "&:hover": { transform: "translateY(-3px)", boxShadow: "var(--fd-shadow-lift)" },
        "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
      }}
    >
      <Box component="span" sx={{ flex: "none", width: 52, height: 52, borderRadius: "14px", bgcolor: hot ? "var(--fd-accent-tint)" : "var(--fd-blue-tint)", display: "grid", placeItems: "center", color: ink, "& .lucide:not(.lucide-logo)": { strokeWidth: "2.4px" } }}>
        <Icon size={24} aria-hidden />
      </Box>
      <Box component="span" sx={{ fontSize: 14, fontWeight: 500, textAlign: "center" }}>{label}</Box>
    </Box>
  );
}
