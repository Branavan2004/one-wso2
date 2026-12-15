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

import { useRef, useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, TextField } from "@wso2/oxygen-ui";
import { PROMPT_MAX } from "../journeyTypes";

/** Asks what to change in the current draft. The AI revises that draft as asked, from the linked contents only. */
export default function JourneyPromptDialog({ title, text, onSubmit, onClose }: { title: string; text: string; onSubmit: (prompt: string) => Promise<string | null>; onClose: () => void }) {
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sending = useRef(false);
  const clean = prompt.trim();

  const submit = async () => {
    if (sending.current || !clean) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const failure = await onSubmit(clean);
    sending.current = false;
    setBusy(false);
    if (failure) setProblem(failure);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="journey-prompt-dialog-title">
      <DialogTitle id="journey-prompt-dialog-title">{title}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>{text}</DialogContentText>
        <TextField autoFocus fullWidth multiline minRows={3} size="small" label="What should change?" value={prompt} onChange={(e) => setPrompt(e.target.value.slice(0, PROMPT_MAX))} helperText={`${prompt.length} of ${PROMPT_MAX}`} />
        {problem && <Alert severity="error" sx={{ mt: 2 }}>{problem}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={() => void submit()} disabled={busy || !clean}>{busy ? "Starting…" : "Change it"}</Button>
      </DialogActions>
    </Dialog>
  );
}
