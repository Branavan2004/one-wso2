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

import { useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from "@wso2/oxygen-ui";
import type { JourneyStage } from "./journeyTypes";
import { stageKeyFrom } from "./stageKey";

export interface StageDraft { key: string; number: string; title: string; question: string }

/** Add a stage, or change a stage's number, title and question. A stage's key is its address and stays as it was made. */
export default function StageDialog({ stage, taken, saving, error, onSave, onClose }: { stage: JourneyStage | null; taken: string[]; saving: boolean; error: string | null; onSave: (d: StageDraft) => void; onClose: () => void }) {
  const [title, setTitle] = useState(stage?.title ?? "");
  const [number, setNumber] = useState(stage?.number ?? "");
  const [question, setQuestion] = useState(stage?.question ?? "");
  const key = stage?.key ?? stageKeyFrom(title);
  const clash = !stage && (taken.includes(key) || key === "order");
  const ready = title.trim() !== "" && number.trim() !== "" && key.length >= 2 && !clash;
  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="stage-dialog-title">
      <DialogTitle id="stage-dialog-title">{stage ? "Stage details" : "Add a stage"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <TextField autoFocus fullWidth size="small" label="Title" value={title} onChange={(e) => setTitle(e.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }} />
          <TextField fullWidth size="small" label="Number shown on the path" helperText="For example 1.1 or 4" value={number} onChange={(e) => setNumber(e.target.value)} slotProps={{ htmlInput: { maxLength: 10 } }} />
          <TextField fullWidth size="small" label="The question this stage answers (optional)" value={question} onChange={(e) => setQuestion(e.target.value)} slotProps={{ htmlInput: { maxLength: 300 } }} />
          {clash && <Alert severity="warning">A stage with this name already exists. Use a different title.</Alert>}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" disabled={!ready || saving} onClick={() => onSave({ key, number: number.trim(), title: title.trim(), question: question.trim() })}>{saving ? "Saving…" : "Save"}</Button>
      </DialogActions>
    </Dialog>
  );
}
