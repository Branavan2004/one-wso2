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

import { Autocomplete, Box, TextField, Typography } from "@wso2/oxygen-ui";
import type { JSX } from "react";
import type { AdminUser } from "../api/adminApi";

interface ManagedAuditorsPickerProps {
  candidates: AdminUser[];
  loading?: boolean;
  value: number[];
  onChange: (ids: number[]) => void;
  disabled?: boolean;
}

// Multi-select of the external auditors an External Auditor Admin manages.
// Candidates are supplied by the caller (see auditorCandidates in adminApi).
export default function ManagedAuditorsPicker({
  candidates,
  loading,
  value,
  onChange,
  disabled,
}: ManagedAuditorsPickerProps): JSX.Element {
  const selected = candidates.filter((c) => value.includes(c.id));
  return (
    <Box sx={{ mt: 1.5 }}>
      <Autocomplete
        multiple
        size="small"
        options={candidates}
        loading={loading}
        disabled={disabled}
        value={selected}
        getOptionLabel={(u) => u.displayName || u.email || u.uuid}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        onChange={(_, next) => onChange(next.map((u) => u.id))}
        noOptionsText="No external auditors available"
        renderInput={(params) => <TextField {...params} label="Auditors managed by this admin" />}
      />
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5, ml: 0.5 }}>
        This admin can act on the controls assigned to these external auditors.
      </Typography>
    </Box>
  );
}
