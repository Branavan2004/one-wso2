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

// Adding or changing something that is a name and a status — a career
// function, a leadership attribute — in the People App's words for each, and
// in the look of Org Structure's dialog.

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
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { XIcon } from "@wso2/oxygen-ui-icons-react";
import { describeError } from "@api/errors";

export interface NameStatusDialogProps {
  /** "Add career function", "Edit leadership attribute: Mentor" … */
  title: string;
  nameLabel: string;
  nameMaxLength: number;
  initialName: string;
  /** Only an edit has a status to change — a new one starts active. */
  initialActive?: boolean;
  /** How the off state reads: "Inactive", or "Retired" for an attribute. */
  offLabel: string;
  nameProblem: (name: string) => string | undefined;
  /** Why it can't be switched off as things stand; null when it can. */
  blockedReason: (activeNow: boolean) => string | null;
  /** Said under the name on an edit — what a rename touches. */
  renameHint?: string;
  onSave: (name: string, isActive: boolean) => Promise<void>;
  onClose: () => void;
}

export default function NameStatusDialog(props: NameStatusDialogProps) {
  // Mounted per open, so each one starts from the record as it is.
  return (
    <Dialog open onClose={props.onClose} maxWidth="sm" fullWidth>
      <Form {...props} />
    </Dialog>
  );
}

function Form({
  title,
  nameLabel,
  nameMaxLength,
  initialName,
  initialActive,
  offLabel,
  nameProblem,
  blockedReason,
  renameHint,
  onSave,
  onClose,
}: NameStatusDialogProps) {
  const isEdit = initialActive !== undefined;
  const [name, setName] = useState(initialName);
  const [isActive, setIsActive] = useState(initialActive ?? true);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const problem = nameProblem(name);
  const blocked = isEdit ? blockedReason(isActive) : null;
  const changed = name.trim() !== initialName || (isEdit && isActive !== initialActive);
  const canSave = !problem && changed && !saving;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!canSave) return;
    setSaving(true);
    setFailure(null);
    try {
      await onSave(name.trim(), isActive);
      onClose();
    } catch (err) {
      setFailure(describeError(err));
      setSaving(false);
    }
  };

  // A clash with another name is said at once; a missing one once it's been left.
  const shownProblem = problem && (touched || name.trim() !== "") ? problem : undefined;

  return (
    <form onSubmit={(e) => void submit(e)}>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pb: 1 }}>
        <Typography component="span" variant="h6">
          {title}
        </Typography>
        <IconButton size="small" onClick={onClose} disabled={saving} aria-label="Close">
          <XIcon size={18} />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5, pt: 0.5 }}>
          {failure && <Alert severity="error">{failure}</Alert>}
          <TextField
            label={nameLabel}
            required
            autoFocus
            size="small"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setTouched(true)}
            error={Boolean(shownProblem)}
            helperText={shownProblem ?? (isEdit && renameHint ? renameHint : `${name.trim().length}/${nameMaxLength}`)}
            disabled={saving}
          />
          {isEdit && (
            <Box>
              <Tooltip title={blocked ?? ""} arrow placement="top">
                {/* A span: a disabled control gives the tooltip nothing to hover. */}
                <Box component="span" sx={{ display: "inline-block" }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={isActive}
                        disabled={saving || Boolean(blocked)}
                        onChange={(e) => setIsActive(e.target.checked)}
                      />
                    }
                    label={<Typography variant="body2">{isActive ? "Active" : offLabel}</Typography>}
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
