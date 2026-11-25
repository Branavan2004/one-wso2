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

// Adding or changing a designation, as the People App does: a name, an
// optional job band, the career function it belongs to — required — and,
// on an edit, whether it's still active.

import { useState, type FormEvent } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { XIcon } from "@wso2/oxygen-ui-icons-react";
import { describeError } from "@api/errors";
import {
  NAME_MAX_LENGTH,
  designationDeactivationBlocked,
  designationNameProblem,
  jobBandProblem,
  selectableCareerFunctions,
  type CareerFunction,
  type Designation,
  type DesignationDraft,
} from "./careerFunctions";

export default function DesignationDialog(props: {
  /** The one being changed; absent when adding. */
  designation?: Designation;
  /** Where a new one goes, to start with. */
  defaultCareerFunctionId: number | null;
  careerFunctions: CareerFunction[];
  designations: Designation[];
  onSave: (draft: DesignationDraft) => Promise<void>;
  onClose: () => void;
}) {
  return (
    <Dialog open onClose={props.onClose} maxWidth="sm" fullWidth>
      <Form {...props} />
    </Dialog>
  );
}

function Form({
  designation,
  defaultCareerFunctionId,
  careerFunctions,
  designations,
  onSave,
  onClose,
}: Parameters<typeof DesignationDialog>[0]) {
  const isEdit = Boolean(designation);
  const [draft, setDraft] = useState<DesignationDraft>({
    designation: designation?.designation ?? "",
    jobBand: designation?.jobBand != null ? String(designation.jobBand) : "",
    // A designation from before every one needed a career function opens
    // with none chosen, until one is.
    careerFunctionId: designation ? designation.careerFunctionId : defaultCareerFunctionId,
    isActive: designation?.isActive ?? true,
  });
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const set = (patch: Partial<DesignationDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const nameProblem = designationNameProblem(
    draft.designation,
    draft.careerFunctionId,
    draft.isActive,
    designations,
    designation?.id,
  );
  const bandProblem = jobBandProblem(draft.jobBand);
  const careerFunctionProblem = draft.careerFunctionId == null ? "Career function is required" : undefined;
  const blocked = designation ? designationDeactivationBlocked(designation, draft.isActive) : null;
  const changed =
    !designation ||
    draft.designation.trim() !== designation.designation ||
    draft.jobBand.trim() !== (designation.jobBand != null ? String(designation.jobBand) : "") ||
    draft.careerFunctionId !== designation.careerFunctionId ||
    draft.isActive !== designation.isActive;
  const canSave = !nameProblem && !bandProblem && !careerFunctionProblem && changed && !saving;
  const options = selectableCareerFunctions(careerFunctions, designation?.careerFunctionId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!canSave) return;
    setSaving(true);
    setFailure(null);
    try {
      await onSave({ ...draft, designation: draft.designation.trim() });
      onClose();
    } catch (err) {
      setFailure(describeError(err));
      setSaving(false);
    }
  };

  const shownName = nameProblem && (touched || draft.designation.trim() !== "") ? nameProblem : undefined;

  return (
    <form onSubmit={(e) => void submit(e)}>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pb: 1 }}>
        <Typography component="span" variant="h6">
          {designation ? `Edit designation: ${designation.designation}` : "Add designation"}
        </Typography>
        <IconButton size="small" onClick={onClose} disabled={saving} aria-label="Close">
          <XIcon size={18} />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5, pt: 0.5 }}>
          {failure && <Alert severity="error">{failure}</Alert>}
          <TextField
            label="Designation name"
            required
            autoFocus
            size="small"
            value={draft.designation}
            onChange={(e) => set({ designation: e.target.value })}
            onBlur={() => setTouched(true)}
            error={Boolean(shownName)}
            helperText={shownName ?? `${draft.designation.trim().length}/${NAME_MAX_LENGTH}`}
            disabled={saving}
          />
          <TextField
            label="Job band"
            size="small"
            value={draft.jobBand}
            onChange={(e) => set({ jobBand: e.target.value })}
            error={Boolean(bandProblem)}
            helperText={bandProblem ?? "Optional. Leave blank if it has none."}
            disabled={saving}
            slotProps={{ htmlInput: { inputMode: "numeric" } }}
          />
          <TextField
            select
            label="Career function"
            required
            size="small"
            value={draft.careerFunctionId ?? ""}
            onChange={(e) => set({ careerFunctionId: e.target.value === "" ? null : Number(e.target.value) })}
            error={touched && Boolean(careerFunctionProblem)}
            helperText={touched ? careerFunctionProblem : undefined}
            disabled={saving}
          >
            {options.map((cf) => (
              <MenuItem key={cf.id} value={cf.id}>
                {cf.isActive ? cf.careerFunction : `${cf.careerFunction} (inactive)`}
              </MenuItem>
            ))}
          </TextField>
          {isEdit && (
            <Box>
              <Tooltip title={blocked ?? ""} arrow placement="top">
                <Box component="span" sx={{ display: "inline-block" }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={draft.isActive}
                        disabled={saving || Boolean(blocked)}
                        onChange={(e) => set({ isActive: e.target.checked })}
                      />
                    }
                    label={<Typography variant="body2">{draft.isActive ? "Active" : "Inactive"}</Typography>}
                  />
                </Box>
              </Tooltip>
              {blocked && (
                <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                  {blocked}
                </Typography>
              )}
            </Box>
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
        <Button variant="text" color="inherit" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={!canSave}
          startIcon={saving ? <CircularProgress size={14} color="inherit" /> : null}
        >
          {isEdit ? "Save" : "Create"}
        </Button>
      </DialogActions>
    </form>
  );
}
