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

// The three resignation details as inputs — the Resign dialog stacks them,
// the Resignation details editor lays them out across the card.

import { Box, TextField } from "@wso2/oxygen-ui";
import ResignationReasonField from "./ResignationReasonField";
import type { ResignationDraft, ResignationProblems } from "./resignation";

// Without a max, Chrome's date box takes a six-digit year, so typing a date
// runs on into "202612-…".
const LATEST_DATE = "9999-12-31";

export default function ResignationFields({
  draft,
  onChange,
  errors,
  disabled,
  layout = "stacked",
}: {
  draft: ResignationDraft;
  onChange: (patch: Partial<ResignationDraft>) => void;
  /** The problems to show now — the caller decides when each one is due. */
  errors: ResignationProblems;
  disabled?: boolean;
  layout?: "stacked" | "row";
}) {
  return (
    <Box
      sx={{
        display: "grid",
        gap: 2,
        gridTemplateColumns: layout === "row" ? { xs: "1fr", sm: "1fr 1fr", md: "1fr 1fr 2fr" } : "1fr",
        alignItems: "start",
      }}
    >
      <TextField
        type="date"
        size="small"
        label="Last day in office *"
        value={draft.finalDayInOffice}
        onChange={(e) => onChange({ finalDayInOffice: e.target.value })}
        error={Boolean(errors.finalDayInOffice)}
        helperText={errors.finalDayInOffice}
        disabled={disabled}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: LATEST_DATE } }}
      />
      <TextField
        type="date"
        size="small"
        label="Final day of employment *"
        value={draft.finalDayOfEmployment}
        onChange={(e) => onChange({ finalDayOfEmployment: e.target.value })}
        error={Boolean(errors.finalDayOfEmployment)}
        helperText={errors.finalDayOfEmployment}
        disabled={disabled}
        slotProps={{
          inputLabel: { shrink: true },
          // The impossible half of the calendar can't be picked.
          htmlInput: { min: draft.finalDayInOffice || undefined, max: LATEST_DATE },
        }}
      />
      <ResignationReasonField
        value={draft.reason}
        onChange={(reason) => onChange({ reason })}
        error={errors.reason}
        disabled={disabled}
      />
    </Box>
  );
}
