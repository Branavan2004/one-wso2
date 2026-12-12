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
import { Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, TextField, Typography } from "@wso2/oxygen-ui";
import { FORMATS, isMediaFormat, MEDIA_FORMAT, PROMPT_MAX, SECTION_TITLE_MAX, type SectionFormat } from "../journeyTypes";

/** What an admin sets for a section: its title, format, instruction and whether the sources show. */
export interface SectionSettings {
  title: string;
  format: SectionFormat;
  prompt: string;
  showSources: boolean;
}

/** The settings of a section: its title, how it is shown, what to ask the AI, and whether the sources show. Used to add a section and to change one. */
export default function JourneySectionDialog({ heading, initial, submitLabel, kindLocked = false, onSubmit, onClose }: { heading: string; initial: SectionSettings; submitLabel: string; /** An existing section can't change between AI text and contents only, so it is only offered formats of its own kind. */ kindLocked?: boolean; onSubmit: (settings: SectionSettings) => Promise<string | null>; onClose: () => void }) {
  const [title, setTitle] = useState(initial.title);
  const [format, setFormat] = useState<SectionFormat>(initial.format);
  const [prompt, setPrompt] = useState(initial.prompt);
  const [showSources, setShowSources] = useState(initial.showSources);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sending = useRef(false);
  const clean = title.trim();
  const media = isMediaFormat(format);
  const options = kindLocked ? (isMediaFormat(initial.format) ? [MEDIA_FORMAT] : FORMATS) : [...FORMATS, MEDIA_FORMAT];
  const hint = options.find((f) => f.value === format)?.hint;

  const submit = async () => {
    if (sending.current || !clean) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const failure = await onSubmit({ title: clean, format, prompt: media ? "" : prompt.trim(), showSources: media ? false : showSources });
    sending.current = false;
    setBusy(false);
    if (failure) setProblem(failure);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="journey-section-dialog-title">
      <DialogTitle id="journey-section-dialog-title">{heading}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField autoFocus fullWidth size="small" label="Section title" value={title} onChange={(e) => setTitle(e.target.value.slice(0, SECTION_TITLE_MAX))} />
          <TextField select fullWidth size="small" label="How should it be shown?" value={format} onChange={(e) => setFormat(e.target.value as SectionFormat)} helperText={hint} disabled={kindLocked && options.length === 1}>
            {options.map((f) => <MenuItem key={f.value} value={f.value}>{f.label}</MenuItem>)}
          </TextField>
          {!media && <TextField fullWidth multiline minRows={3} size="small" label="What should the AI write? (optional)" value={prompt} onChange={(e) => setPrompt(e.target.value.slice(0, PROMPT_MAX))}
            helperText={`${prompt.length} of ${PROMPT_MAX}. It guides what to stress and the tone. It can't change the format or the look, and the AI still only uses the linked contents.`} />}
          {!media && <FormControlLabel control={<Checkbox checked={showSources} onChange={(e) => setShowSources(e.target.checked)} />} label="Show the sources under each part" />}
          {!media && <Typography variant="caption" color="text.secondary" sx={{ mt: -1 }}>When ticked, readers see which content each part came from and can open it on its page.</Typography>}
          {problem && <Alert severity="error">{problem}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={() => void submit()} disabled={busy || !clean}>{busy ? "Saving…" : submitLabel}</Button>
      </DialogActions>
    </Dialog>
  );
}
