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

// The changes recorded for one field, opened from beside the field itself —
// the People App's per-field history.
//
// It reads the history already fetched for the record rather than asking per
// field: the endpoint returns every event for the person at once, so twenty
// icons cost one request, not twenty. And it renders nothing for a field with
// no changes — an icon that always opens "nothing here" teaches people that
// it isn't worth clicking, which costs the fields that do have history.

import { Fragment, useMemo, useState } from "react";
import { Box, Button, Divider, IconButton, Popover, Tooltip, Typography } from "@wso2/oxygen-ui";
import { HistoryIcon } from "@wso2/oxygen-ui-icons-react";
import type { HistoryEvent } from "../api/types";
import { formatEventDate } from "./historyRows";

// Only the columns a combined field shows need naming: a single-column field's
// popover is already headed with that field's label.
const PART_LABELS: Record<string, string> = {
  designation_id: "Designation",
  secondary_job_title: "Secondary job title",
  job_role: "Job role",
};

export default function FieldHistory({
  events,
  field,
  label,
  onViewAll,
}: {
  events: readonly HistoryEvent[];
  /** The audit column(s) behind the field — several for a combined one. */
  field: string | readonly string[];
  /** The field's label on the record; heads the popover. */
  label: string;
  /** Opens the full timeline; omitted when there's nowhere to send the reader. */
  onViewAll?: () => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const fields = useMemo(() => (Array.isArray(field) ? field : [field]) as string[], [field]);
  const combined = fields.length > 1;
  const mine = useMemo(() => events.filter((e) => fields.includes(e.field)), [events, fields]);

  if (mine.length === 0) return null;

  return (
    <>
      <Tooltip title={`${label} history`}>
        <IconButton
          size="small"
          aria-label={`${label} history`}
          onClick={(e) => {
            e.stopPropagation();
            setAnchor(e.currentTarget);
          }}
          sx={{ p: 0.25, ml: 0.25, color: anchor ? "primary.main" : "text.disabled", "&:hover": { color: "primary.main" } }}
        >
          <HistoryIcon size={13} />
        </IconButton>
      </Tooltip>

      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{ paper: { sx: { width: 340, maxHeight: 360, p: 1.75 } } }}
      >
        <Typography
          sx={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary", mb: 1 }}
        >
          {`${label} · ${mine.length} ${mine.length === 1 ? "change" : "changes"}`}
        </Typography>

        {mine.map((e, i) => (
          <Fragment key={`${e.occurredOn}-${e.field}-${i}`}>
            {i > 0 && <Divider sx={{ my: 1 }} />}
            <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 0.85, fontSize: 13.5, fontWeight: 600 }}>
              {e.previousValue && (
                <>
                  <Box component="span" sx={{ color: "text.secondary", fontWeight: 500, textDecoration: "line-through" }}>
                    {e.previousValue}
                  </Box>
                  <Box component="span" sx={{ color: "text.disabled" }}>
                    →
                  </Box>
                </>
              )}
              <Box component="span">{e.currentValue || "—"}</Box>
            </Box>
            <Typography sx={{ fontSize: 11.5, color: "text.disabled", mt: 0.25 }}>
              {[combined ? PART_LABELS[e.field] : null, formatEventDate(e.occurredOn), e.actionBy ? `by ${e.actionBy}` : null]
                .filter(Boolean)
                .join(" · ")}
            </Typography>
          </Fragment>
        ))}

        {onViewAll && (
          <Button
            size="small"
            onClick={() => {
              setAnchor(null);
              onViewAll();
            }}
            sx={{ mt: 1, px: 0 }}
          >
            View full history
          </Button>
        )}
      </Popover>
    </>
  );
}
