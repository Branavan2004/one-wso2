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

// The resignation reason, as the People App takes it: one of the listed
// reasons, or someone's own — with an explicit "Add …" row so a reason that
// isn't on the list is a choice, not an accident.

import { Autocomplete, TextField, createFilterOptions } from "@wso2/oxygen-ui";
import { REASON_MAX_LENGTH, RESIGNATION_REASONS } from "./resignation";

const filter = createFilterOptions<string>();
const ADD_PREFIX = "\u0000add:";

export default function ResignationReasonField({
  value,
  onChange,
  error,
  disabled,
}: {
  value: string;
  onChange: (reason: string) => void;
  error?: string;
  disabled?: boolean;
}) {
  return (
    <Autocomplete<string, false, false, true>
      freeSolo
      options={[...RESIGNATION_REASONS]}
      value={value || null}
      inputValue={value}
      onInputChange={(_, text, reason) => {
        if (reason !== "reset") onChange(text);
      }}
      onChange={(_, chosen) => onChange((chosen ?? "").replace(ADD_PREFIX, ""))}
      filterOptions={(options, state) => {
        const shown = filter(options, state);
        const typed = state.inputValue.trim();
        const listed = options.some((o) => o.toLowerCase() === typed.toLowerCase());
        return typed && !listed ? [...shown, `${ADD_PREFIX}${typed}`] : shown;
      }}
      getOptionLabel={(option) => option.replace(ADD_PREFIX, "")}
      renderOption={(props, option) => {
        const { key, ...rest } = props as typeof props & { key: string };
        return (
          <li key={key} {...rest}>
            {option.startsWith(ADD_PREFIX) ? `Add "${option.slice(ADD_PREFIX.length)}"` : option}
          </li>
        );
      }}
      disabled={disabled}
      size="small"
      renderInput={(params) => (
        <TextField
          {...params}
          label="Resignation reason *"
          error={Boolean(error)}
          helperText={error ?? "Select a reason or type a custom one"}
          slotProps={{ htmlInput: { ...params.inputProps, maxLength: REASON_MAX_LENGTH + 1 } }}
        />
      )}
    />
  );
}
