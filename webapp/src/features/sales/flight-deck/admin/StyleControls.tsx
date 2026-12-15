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

import { Box, Button, MenuItem, Stack, TextField, ToggleButton, Tooltip, Typography } from "@wso2/oxygen-ui";
import { BoldIcon, ItalicIcon } from "@wso2/oxygen-ui-icons-react";
import type { CustomStylingInfo } from "../api/flightDeckTypes";
import { cssOf, hasStyle, STYLE_FONTS, STYLE_SIZES } from "../util/pageStyle";

type Key = keyof CustomStylingInfo;

function changed(style: CustomStylingInfo, key: Key, value: string | number | undefined): CustomStylingInfo {
  const next: CustomStylingInfo = { ...style };
  if (value === undefined || value === "") delete next[key];
  else (next as Record<string, unknown>)[key] = value;
  return next;
}

export default function StyleControls({ label, sample, value, onChange }: { label: string; sample: string; value: CustomStylingInfo; onChange: (next: CustomStylingInfo) => void }) {
  const bold = value.fontWeight === "bolder" || value.fontWeight === "bold";
  const italic = value.fontStyle === "italic";
  return (
    <Box role="group" aria-label={label} sx={{ border: 1, borderColor: "divider", borderRadius: "14px", p: 1.5 }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>{label}</Typography>
        <Button size="small" disabled={!hasStyle(value)} onClick={() => onChange({})}>Clear styling</Button>
      </Stack>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
        <Tooltip title="Bold"><ToggleButton value="bold" size="small" selected={bold} aria-label={`Bold ${label}`} aria-pressed={bold} onChange={() => onChange(changed(value, "fontWeight", bold ? undefined : "bolder"))}><BoldIcon size={16} /></ToggleButton></Tooltip>
        <Tooltip title="Italic"><ToggleButton value="italic" size="small" selected={italic} aria-label={`Italic ${label}`} aria-pressed={italic} onChange={() => onChange(changed(value, "fontStyle", italic ? undefined : "italic"))}><ItalicIcon size={16} /></ToggleButton></Tooltip>
        <Box component="label" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, typography: "caption" }}>
          Text
          <input type="color" aria-label={`Text colour of ${label}`} value={value.color ?? "#000000"} onChange={(e) => onChange(changed(value, "color", e.target.value))} />
          {value.color && <Button size="small" sx={{ minWidth: 0, px: 0.5 }} onClick={() => onChange(changed(value, "color", undefined))} aria-label={`Reset the text colour of ${label}`}>Reset</Button>}
        </Box>
        <Box component="label" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, typography: "caption" }}>
          Background
          <input type="color" aria-label={`Background colour of ${label}`} value={value.background ?? "#ffffff"} onChange={(e) => onChange(changed(value, "background", e.target.value))} />
          {value.background && <Button size="small" sx={{ minWidth: 0, px: 0.5 }} onClick={() => onChange(changed(value, "background", undefined))} aria-label={`Reset the background colour of ${label}`}>Reset</Button>}
        </Box>
        <TextField select size="small" label="Size" value={value.fontSize ?? ""} onChange={(e) => onChange(changed(value, "fontSize", e.target.value === "" ? undefined : Number(e.target.value)))} sx={{ minWidth: 110 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">Default</MenuItem>
          {STYLE_SIZES.map((s) => <MenuItem key={s} value={s}>{s}px</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Font" value={value.fontFamily ?? ""} onChange={(e) => onChange(changed(value, "fontFamily", e.target.value))} sx={{ minWidth: 160 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">Default</MenuItem>
          {STYLE_FONTS.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}
        </TextField>
      </Stack>
      <Box aria-label={`Sample of ${label}`} sx={{ mt: 1.5, p: 1, borderRadius: "12px", bgcolor: "action.hover", overflowX: "auto" }}>
        <span style={cssOf(value)}>{sample || "Sample text"}</span>
      </Box>
    </Box>
  );
}
