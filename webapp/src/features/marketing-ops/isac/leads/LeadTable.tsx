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

import {
  Avatar,
  Box,
  Checkbox,
  Chip,
  IconButton,
  Link,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { WandSparkles } from "@wso2/oxygen-ui-icons-react";
import { isacUrl } from "@config/apiConfig";
import type { IsacLeadRow } from "../api/isacTypes";
import { formatLocation, leadInitials, leadName } from "../lib/leadFormat";
import { stageMeta, stagePaletteColor } from "./leadStages";

// ISAC's lead and company pages aren't hosted here yet, so a lead or company name
// opens ISAC's own page in a new tab when its address is configured, and is plain
// text otherwise. Only an http(s) address is ever written into a link.
function isacPageUrl(path: string): string | null {
  return /^https?:\/\//i.test(isacUrl) ? `${isacUrl.replace(/\/+$/, "")}${path}` : null;
}

const NO_WRAP = { whiteSpace: "nowrap" } as const;

export default function LeadTable({
  rows,
  selected,
  selectionDisabled = false,
  onToggle,
  onToggleAll,
  onEnrich,
}: {
  rows: IsacLeadRow[];
  selected: ReadonlySet<number>;
  /** True while these rows are the previous list's, shown as the next one loads. */
  selectionDisabled?: boolean;
  onToggle: (id: number) => void;
  onToggleAll: () => void;
  onEnrich: (lead: IsacLeadRow) => void;
}) {
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someOnPage = rows.some((r) => selected.has(r.id));

  return (
    // Wide: scrolls sideways inside its own container rather than the page.
    <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: 1.5 }}>
      <Table size="small" sx={{ minWidth: 900 }}>
        <TableHead>
          <TableRow>
            <TableCell padding="checkbox">
              <Checkbox
                size="small"
                checked={allOnPage}
                indeterminate={someOnPage && !allOnPage}
                disabled={selectionDisabled}
                onChange={onToggleAll}
                slotProps={{ input: { "aria-label": "Select every lead on this page" } }}
              />
            </TableCell>
            <TableCell>Lead</TableCell>
            <TableCell>Company</TableCell>
            <TableCell>Region / Location</TableCell>
            <TableCell>Stage</TableCell>
            <TableCell>Type</TableCell>
            <TableCell sx={NO_WRAP}>Enriched</TableCell>
            <TableCell padding="checkbox">
              <Box component="span" sx={VISUALLY_HIDDEN}>
                Actions
              </Box>
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((lead) => (
            <LeadRow
              key={lead.id}
              lead={lead}
              selected={selected.has(lead.id)}
              selectionDisabled={selectionDisabled}
              onToggle={() => onToggle(lead.id)}
              onEnrich={() => onEnrich(lead)}
            />
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function LeadRow({
  lead,
  selected,
  selectionDisabled,
  onToggle,
  onEnrich,
}: {
  lead: IsacLeadRow;
  selected: boolean;
  selectionDisabled: boolean;
  onToggle: () => void;
  onEnrich: () => void;
}) {
  const name = leadName(lead);
  const stage = stageMeta(lead.lead_stage);
  const location = formatLocation(lead.city, lead.state, lead.country);
  const leadUrl = isacPageUrl(`/leads/${lead.id}`);
  const companyUrl = lead.company_id ? isacPageUrl(`/companies/${lead.company_id}`) : null;
  const enriched = lead.enrichment_status === "enriched";

  return (
    <TableRow hover selected={selected}>
      <TableCell padding="checkbox">
        <Checkbox
          size="small"
          checked={selected}
          disabled={selectionDisabled}
          onChange={onToggle}
          slotProps={{ input: { "aria-label": `Select ${name}` } }}
        />
      </TableCell>
      <TableCell sx={{ maxWidth: 280 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
          <Avatar
            variant="rounded"
            sx={{ width: 30, height: 30, fontSize: 12, fontWeight: 600 }}
            aria-hidden
          >
            {leadInitials(lead)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            {leadUrl ? (
              <Link
                href={leadUrl}
                target="_blank"
                rel="noopener noreferrer"
                variant="body2"
                underline="hover"
                sx={{ fontWeight: 600, display: "block" }}
                noWrap
                title="Open in ISAC"
              >
                {name}
              </Link>
            ) : (
              <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                {name}
              </Typography>
            )}
            <Typography variant="caption" color="text.secondary" noWrap component="div">
              {lead.job_title || lead.email || "—"}
            </Typography>
          </Box>
        </Box>
      </TableCell>
      <TableCell sx={{ maxWidth: 220 }}>
        {companyUrl ? (
          <Link href={companyUrl} target="_blank" rel="noopener noreferrer" variant="body2" underline="hover" noWrap sx={{ display: "block" }} title="Open in ISAC">
            {lead.raw_company_name || `Company #${lead.company_id}`}
          </Link>
        ) : (
          <Typography variant="body2" color={lead.raw_company_name ? "text.primary" : "text.disabled"} noWrap>
            {lead.raw_company_name || "—"}
          </Typography>
        )}
      </TableCell>
      <TableCell sx={{ maxWidth: 200 }}>
        {lead.region && (
          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
            {lead.region}
          </Typography>
        )}
        {location && (
          <Tooltip title={location} enterDelay={500}>
            <Typography variant="caption" color="text.secondary" noWrap component="div">
              {location}
            </Typography>
          </Tooltip>
        )}
        {!lead.region && !location && (
          <Typography variant="body2" color="text.disabled">
            —
          </Typography>
        )}
      </TableCell>
      <TableCell>
        {lead.lead_stage ? (
          <Chip size="small" variant="outlined" color={stage.color} label={stage.label} />
        ) : (
          <Typography variant="body2" color="text.disabled">
            —
          </Typography>
        )}
      </TableCell>
      <TableCell sx={{ maxWidth: 140 }}>
        {lead.lead_type ? (
          <Tooltip title={lead.lead_type} enterDelay={500}>
            <Typography variant="body2" noWrap>
              {lead.lead_type}
            </Typography>
          </Tooltip>
        ) : (
          <Typography variant="body2" color="text.disabled">
            —
          </Typography>
        )}
      </TableCell>
      <TableCell>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
          <Box
            sx={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              bgcolor: enriched ? stagePaletteColor("success") : "action.disabled",
            }}
            aria-hidden
          />
          <Typography variant="caption" color="text.secondary" sx={NO_WRAP}>
            {enriched ? "Yes" : "No"}
          </Typography>
        </Box>
      </TableCell>
      <TableCell padding="checkbox">
        <Tooltip title="Enrich this lead" arrow>
          <IconButton size="small" color="primary" onClick={onEnrich} aria-label={`Enrich ${name}`}>
            <WandSparkles size={16} />
          </IconButton>
        </Tooltip>
      </TableCell>
    </TableRow>
  );
}

// Out of the layout, still read by screen readers.
const VISUALLY_HIDDEN = {
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;
