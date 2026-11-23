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

// The People App's "When", asked in the confirmation: apply the edit now, or
// hold it until a date. Now is the default, so the usual case still reads as
// a plain confirmation.

import { Box, FormControlLabel, Radio, RadioGroup, TextField, Typography } from "@wso2/oxygen-ui";
import { earliestEffectiveDate, type ScheduleSelection } from "./schedule";

export default function ScheduleChoice({
  value,
  onChange,
  conflicts,
  disabled,
}: {
  value: ScheduleSelection;
  onChange: (next: ScheduleSelection) => void;
  /** Fields here that already have a change queued — said, not blocked. */
  conflicts: string[];
  disabled?: boolean;
}) {
  const earliest = earliestEffectiveDate();
  return (
    <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: "divider" }}>
      <Typography
        id="schedule-when"
        sx={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary" }}
      >
        When
      </Typography>
      <RadioGroup
        aria-labelledby="schedule-when"
        value={value.mode}
        onChange={(e) => onChange({ ...value, mode: e.target.value as ScheduleSelection["mode"] })}
      >
        <FormControlLabel
          value="now"
          disabled={disabled}
          control={<Radio size="small" />}
          label={<Typography sx={{ fontSize: 14 }}>Apply now</Typography>}
        />
        <FormControlLabel
          value="later"
          disabled={disabled}
          control={<Radio size="small" />}
          label={<Typography sx={{ fontSize: 14 }}>Apply on a date</Typography>}
        />
      </RadioGroup>
      {value.mode === "later" && (
        <Box sx={{ mt: 1, ml: 3.75 }}>
          <TextField
            type="date"
            size="small"
            fullWidth
            label="Effective date"
            value={value.effectiveDate}
            onChange={(e) => onChange({ ...value, effectiveDate: e.target.value })}
            error={Boolean(value.effectiveDate) && value.effectiveDate < earliest}
            helperText={
              value.effectiveDate && value.effectiveDate < earliest
                ? "Pick tomorrow or later — to change it today, apply now"
                : "The record is unchanged until this date, when the change is applied automatically."
            }
            disabled={disabled}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: earliest, max: "9999-12-31" } }}
          />
        </Box>
      )}
      {conflicts.length > 0 && (
        <Typography sx={{ fontSize: 12.5, mt: 1.5, color: "warning.main", fontWeight: 500 }}>
          {`${conflicts.join(", ")} ${conflicts.length === 1 ? "already has" : "already have"} a change scheduled. Both will apply, in date order.`}
        </Typography>
      )}
    </Box>
  );
}
