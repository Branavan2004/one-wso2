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

import { useState } from "react";
import {
  Box,
  Button,
  InputAdornment,
  ListItemText,
  Menu,
  MenuItem,
  TextField,
} from "@wso2/oxygen-ui";
import { ChevronDown, Download, Search } from "@wso2/oxygen-ui-icons-react";
import type { IsacGeoMap, IsacLeadFacets } from "../api/isacTypes";
import { countryInRegion, countryOptions, stateOptions } from "../lib/geo";
import type { LeadFilterKey, LeadFilters } from "./leadFilters";
import { hasAnyLeadFilter } from "./leadFilters";

// The canonical WSO2 regions, offered until ISAC's facets arrive.
const DEFAULT_REGIONS = ["APAC", "Europe", "North America", "Latin America", "Africa", "Middle East"];

const SELECT_SX = { minWidth: 150 } as const;

export default function LeadFilterBar({
  filters,
  facets,
  regionMap,
  subdivisions,
  onChange,
  onClear,
  canExport,
  exporting,
  onExport,
}: {
  filters: LeadFilters;
  facets: IsacLeadFacets | undefined;
  regionMap: IsacGeoMap | undefined;
  subdivisions: IsacGeoMap | undefined;
  /** Set some filters (and go back to page 1). */
  onChange: (patch: Partial<Record<LeadFilterKey, string>>) => void;
  onClear: () => void;
  canExport: boolean;
  exporting: boolean;
  onExport: (format: "isac" | "linkedin") => void;
}) {
  const countries = countryOptions(regionMap, filters.region);
  const states = stateOptions(subdivisions, regionMap, filters.region, filters.country);

  // A state the new region or country no longer offers matches nothing; drop it.
  const keepState = (region: string, country: string) =>
    filters.state && !stateOptions(subdivisions, regionMap, region, country).includes(filters.state)
      ? ""
      : filters.state;

  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", mb: 2 }}>
      {/* Remounted when the committed search changes (a cleared filter, the back
          button), so the box always starts from what the list is filtered by. */}
      <SearchBox key={filters.search} value={filters.search} onCommit={(search) => onChange({ search })} />
      <TextField
        select
        size="small"
        label="Status"
        value={filters.enrichment}
        onChange={(e) => onChange({ enrichment: e.target.value })}
        sx={SELECT_SX}
      >
        <MenuItem value="">Any status</MenuItem>
        <MenuItem value="none">Not enriched</MenuItem>
        <MenuItem value="enriched">Enriched</MenuItem>
      </TextField>
      <TextField
        select
        size="small"
        label="Region"
        value={filters.region}
        onChange={(e) => {
          const region = e.target.value;
          // A country outside the new region matches nothing; drop it too. Until the
          // region map has loaded (or if it failed), membership is unknown, so a
          // picked region drops the country rather than keep one that may not belong.
          const country =
            filters.country && region && (!regionMap || !countryInRegion(regionMap, region, filters.country))
              ? ""
              : filters.country;
          onChange({ region, country, state: keepState(region, country) });
        }}
        sx={SELECT_SX}
      >
        <MenuItem value="">All regions</MenuItem>
        {(facets?.regions ?? DEFAULT_REGIONS).map((r) => (
          <MenuItem key={r} value={r}>
            {r}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        select
        size="small"
        label="Country"
        value={filters.country}
        onChange={(e) => {
          const country = e.target.value;
          onChange({ country, state: keepState(filters.region, country) });
        }}
        sx={SELECT_SX}
        slotProps={{ select: { MenuProps: { slotProps: { paper: { sx: { maxHeight: 360 } } } } } }}
      >
        <MenuItem value="">Any country</MenuItem>
        {/* Keeps a country from the URL selectable even before the map loads. */}
        {filters.country && !countries.includes(filters.country) && (
          <MenuItem value={filters.country}>{filters.country}</MenuItem>
        )}
        {countries.map((c) => (
          <MenuItem key={c} value={c}>
            {c}
          </MenuItem>
        ))}
      </TextField>
      {(states.length > 0 || filters.state) && (
        <TextField
          select
          size="small"
          label="State"
          value={filters.state}
          onChange={(e) => onChange({ state: e.target.value })}
          sx={SELECT_SX}
          slotProps={{ select: { MenuProps: { slotProps: { paper: { sx: { maxHeight: 360 } } } } } }}
        >
          <MenuItem value="">Any state</MenuItem>
          {filters.state && !states.includes(filters.state) && (
            <MenuItem value={filters.state}>{filters.state}</MenuItem>
          )}
          {states.map((s) => (
            <MenuItem key={s} value={s}>
              {s}
            </MenuItem>
          ))}
        </TextField>
      )}
      <TextField
        select
        size="small"
        label="Source"
        value={filters.source}
        onChange={(e) => onChange({ source: e.target.value })}
        sx={SELECT_SX}
      >
        <MenuItem value="">Any source</MenuItem>
        {filters.source && !facets?.sources.some((s) => s.value === filters.source) && (
          <MenuItem value={filters.source}>{filters.source}</MenuItem>
        )}
        {(facets?.sources ?? []).map((s) => (
          <MenuItem key={s.value} value={s.value}>
            {s.value} ({s.count.toLocaleString()})
          </MenuItem>
        ))}
      </TextField>
      <TextField
        type="date"
        size="small"
        label="Created from"
        value={filters.createdFrom}
        onChange={(e) => onChange({ createdFrom: e.target.value })}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: filters.createdTo || undefined } }}
      />
      <TextField
        type="date"
        size="small"
        label="Created to"
        value={filters.createdTo}
        onChange={(e) => onChange({ createdTo: e.target.value })}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: filters.createdFrom || undefined } }}
      />
      {hasAnyLeadFilter(filters) && (
        <Button size="small" variant="text" onClick={onClear}>
          Clear filters
        </Button>
      )}
      <Box sx={{ flex: 1 }} />
      <ExportMenu disabled={!canExport} busy={exporting} onExport={onExport} />
    </Box>
  );
}

// What is being typed vs. what the list is filtered by: committed on Search or
// Enter, so a half-typed name never fires a query. Emptying the box clears the
// search at once, so a blank box never hides a filter.
function SearchBox({ value, onCommit }: { value: string; onCommit: (search: string) => void }) {
  const [draft, setDraft] = useState(value);
  const commit = () => onCommit(draft.trim());
  return (
    <Box sx={{ display: "flex", gap: 1, flex: "1 1 280px", maxWidth: 420 }}>
      <TextField
        size="small"
        fullWidth
        placeholder="Search name, email, job title or company"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          if (e.target.value === "" && value) onCommit("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        slotProps={{
          htmlInput: { "aria-label": "Search leads" },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <Search size={16} />
              </InputAdornment>
            ),
          },
        }}
      />
      <Button variant="contained" size="small" onClick={commit}>
        Search
      </Button>
    </Box>
  );
}

function ExportMenu({
  disabled,
  busy,
  onExport,
}: {
  disabled: boolean;
  busy: boolean;
  onExport: (format: "isac" | "linkedin") => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const pick = (format: "isac" | "linkedin") => {
    setAnchor(null);
    onExport(format);
  };
  return (
    <>
      <Button
        size="small"
        variant="outlined"
        startIcon={<Download size={16} />}
        endIcon={<ChevronDown size={16} />}
        disabled={disabled || busy}
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
      >
        {busy ? "Exporting…" : "Export"}
      </Button>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        <MenuItem onClick={() => pick("isac")}>
          <ListItemText primary="CSV" secondary="Every matching lead, not just this page" />
        </MenuItem>
        <MenuItem onClick={() => pick("linkedin")}>
          <ListItemText primary="LinkedIn CSV" secondary="Campaign Manager contact match template" />
        </MenuItem>
      </Menu>
    </>
  );
}
