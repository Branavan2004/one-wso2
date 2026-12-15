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

import { useEffect, useMemo, useState } from "react";
import type { JSX } from "react";
import { Box, Button, Checkbox, Divider, Popover, TextField, Typography } from "@wso2/oxygen-ui";
import type { Audit } from "@features/security/grc/modules/audit/types/audit";
import { normalizeSelection, pruneSelection } from "@features/security/grc/modules/audit/utils/assigneeProgress";
import { auditDisplayName } from "@features/security/grc/modules/audit/utils/format";

interface AuditProgramFilterProps {
  audits: Audit[];
  /** Selected audit ids; an empty array means "All programs". */
  value: string[];
  onChange: (value: string[]) => void;
}

const ALL_LABEL = "All programs";

// Multi-select audit-program filter shared by the dashboard sections. An audit
// is the program (e.g. "SOC 2 External"); an empty selection ("All programs")
// is the unfiltered default. Only ACTIVE audits are listed: the dashboard
// counts active audits only, so a completed or archived audit would always show
// an empty view. Ticks are staged in a draft and applied together, so picking
// several audits fires one dashboard request instead of one per tick.
export default function AuditProgramFilter({ audits, value, onChange }: AuditProgramFilterProps): JSX.Element {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  const sorted = useMemo(
    () => audits.filter((a) => a.status === "ACTIVE").sort((a, b) => auditDisplayName(a).localeCompare(auditDisplayName(b))),
    [audits],
  );
  const nameById = useMemo(() => new Map(sorted.map((a) => [String(a.id), auditDisplayName(a)])), [sorted]);
  const visible = sorted.filter((a) => auditDisplayName(a).toLowerCase().includes(query.trim().toLowerCase()));

  const activeIds = useMemo(() => sorted.map((a) => String(a.id)), [sorted]);

  // Drop selected audits that are no longer active, so the label, the count and
  // the request the parent builds from `value` never refer to audits not listed.
  const effective = useMemo(() => pruneSelection(value, activeIds), [value, activeIds]);
  useEffect(() => {
    if (effective.length !== value.length) onChange(effective);
  }, [effective, value, onChange]);

  const label = effective.length === 0 ? ALL_LABEL : effective.length === 1 ? (nameById.get(effective[0]) ?? ALL_LABEL) : `${effective.length} programs`;

  const open = (e: React.MouseEvent<HTMLElement>): void => {
    setDraft(effective);
    setQuery("");
    setAnchor(e.currentTarget);
  };
  const close = (): void => setAnchor(null);
  const toggle = (id: string): void => setDraft((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
  const apply = (): void => {
    // Everything ticked is the same as no filter; ids are sorted for a stable query key.
    onChange(normalizeSelection(draft, activeIds));
    close();
  };

  return (
    <>
      <Button
        variant="outlined"
        size="small"
        color="inherit"
        onClick={open}
        aria-label="Filter by audit program"
        aria-haspopup="dialog"
        sx={{ width: 180, justifyContent: "space-between", textTransform: "none", fontSize: "0.8rem", fontWeight: 400 }}
      >
        <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</Box>
        <Box component="span" aria-hidden sx={{ ml: 1, fontSize: "0.7rem" }}>▾</Box>
      </Button>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { role: "dialog", "aria-label": "Filter by audit program", sx: { width: 340, mt: 0.5 } } }}
      >
        <Box sx={{ p: 1.5, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Typography variant="subtitle2">{draft.length === 0 ? ALL_LABEL : `${draft.length} selected`}</Typography>
          <Box>
            <Button size="small" onClick={() => setDraft(sorted.map((a) => String(a.id)))}>Select all</Button>
            <Button size="small" onClick={() => setDraft([])}>Clear</Button>
          </Box>
        </Box>
        <Box sx={{ px: 1.5, pb: 1 }}>
          <TextField
            size="small"
            fullWidth
            placeholder="Search programs..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </Box>
        <Box sx={{ maxHeight: 280, overflowY: "auto" }}>
          {visible.map((a) => {
            const id = String(a.id);
            return (
              <Box
                key={id}
                component="label"
                sx={{ display: "flex", alignItems: "center", px: 1, py: 0.25, cursor: "pointer", "&:hover": { bgcolor: "action.hover" } }}
              >
                <Checkbox size="small" checked={draft.includes(id)} onChange={() => toggle(id)} />
                <Typography variant="body2">{auditDisplayName(a)}</Typography>
              </Box>
            );
          })}
          {visible.length === 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: "center" }}>No programs match</Typography>
          )}
        </Box>
        <Divider />
        <Box sx={{ p: 1.5, display: "flex", gap: 1 }}>
          <Button variant="contained" size="small" onClick={apply}>Apply</Button>
          <Button size="small" color="inherit" onClick={close}>Cancel</Button>
        </Box>
      </Popover>
    </>
  );
}
