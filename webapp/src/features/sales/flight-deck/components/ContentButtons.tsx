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

import { Box, Button, Tooltip } from "@wso2/oxygen-ui";
import { DownloadIcon } from "@wso2/oxygen-ui-icons-react";
import { useContentButtons } from "../api/useContentButtons";
import type { FlightDeckCustomButton } from "../api/flightDeckTypes";
import { ADMIN_INK, ADMIN_LINE, ADMIN_PANEL } from "../admin/adminLook";
import { BUTTON_ICON, downloadUrlOf, webLinkOf } from "../util/buttonActions";

export function runButton(button: FlightDeckCustomButton): void {
  const link = webLinkOf(button.actionValue);
  if (!link) return;
  if (button.action === "download") {
    const target = downloadUrlOf(link);
    if (target !== link) {
      window.open(target, "_blank", "noopener,noreferrer");
      return;
    }
    const a = document.createElement("a");
    a.href = link;
    a.download = link.split("/").pop() || "download";
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }
  window.open(link, "_blank", "noopener,noreferrer");
}

export default function ContentButtons({ contentId, compact = false }: { contentId: number; compact?: boolean }) {
  const buttons = useContentButtons(contentId);
  const shown = (buttons.data ?? []).filter((b) => b.isVisible && webLinkOf(b.actionValue) !== null && (b.label.trim() !== "" || BUTTON_ICON[b.icon ?? "none"]));
  if (shown.length === 0) return null;
  return (
    <Box role="group" aria-label="Buttons" sx={{ display: "flex", gap: compact ? 0.75 : 1, flexWrap: "wrap", mb: compact ? 0 : 2, ...(compact ? { px: 1.75, pt: 0.5, pb: 1.75, mt: "auto" } : {}) }}>
      {shown.map((b) => {
        const Icon = BUTTON_ICON[b.icon ?? "none"] ?? (b.action === "download" ? DownloadIcon : null);
        const name = b.label.trim() || (b.action === "download" ? "Download" : "Open link");
        return (
          <Tooltip key={b.id} title={b.action === "download" ? `${name} (download)` : name}>
            <Button variant="outlined" size="small" aria-label={name} startIcon={Icon ? <Icon size={compact ? 13 : 15} aria-hidden /> : undefined} onClick={() => runButton(b)} sx={{ "&&&": { minWidth: 0, minHeight: compact ? 32 : 40, px: compact ? 1.5 : 2, py: 0, borderRadius: "999px", fontSize: compact ? 12 : 13, fontWeight: 500, textTransform: "none", letterSpacing: "normal", boxShadow: "none", border: `1px solid ${ADMIN_LINE}`, color: ADMIN_INK, background: ADMIN_PANEL, "&:hover": { background: "var(--fd-panel-hover)", borderColor: "var(--fd-line-strong)" } } }}>
              {b.label.trim()}
            </Button>
          </Tooltip>
        );
      })}
    </Box>
  );
}
