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
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from "@wso2/oxygen-ui";
import BlockEditor from "./BlockEditor";
import BlockView from "./BlockView";
import { completenessIssue, isBlock, type Block } from "./blocks";

export interface SectionDraft { title: string; block: Block }

/** Write or change one section: the form on the left, the section as it will look on the right. */
export default function SectionDialog({ initial, saving, error, actions, onSave, onClose }: { initial: SectionDraft; saving: boolean; error: string | null; actions?: { label: string; onClick: () => void }[]; onSave: (d: SectionDraft) => void; onClose: () => void }) {
  const [title, setTitle] = useState(initial.title);
  const [block, setBlock] = useState<Block>(initial.block);
  const issue = !isBlock(block) ? initial.block.type === "quiz" ? "Fill in every field and mark the right answer for each question." : "Fill in every field to save." : completenessIssue(block);
  const ready = title.trim() !== "" && issue === null;
  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="lg" aria-labelledby="section-dialog-title">
      <DialogTitle id="section-dialog-title">Section</DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1fr) minmax(0, 1fr)" }, gap: 3 }}>
          <Stack spacing={2} component="fieldset" disabled={saving} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
            <TextField fullWidth size="small" label="Section title" value={title} onChange={(e) => setTitle(e.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }} />
            <BlockEditor block={block} onChange={setBlock} />
          </Stack>
          <Box>
            <Typography variant="overline" color="text.secondary">Preview</Typography>
            <Box sx={{ mt: 1, p: 2, border: 1, borderColor: "divider", borderRadius: 1 }}>
              <Typography sx={{ fontWeight: 700, mb: 1.5 }}>{title || "Untitled section"}</Typography>
              <BlockView block={block} />
            </Box>
          </Box>
        </Box>
        {(issue || title.trim() === "") && <Alert severity="warning" sx={{ mt: 2 }}>{title.trim() === "" ? "Give the section a title to save." : issue}</Alert>}
        {error && (
          <Alert severity="error" sx={{ mt: 2 }} action={actions?.length ? <Stack direction="row" spacing={0.5}>{actions.map((a) => <Button key={a.label} color="inherit" size="small" onClick={a.onClick}>{a.label}</Button>)}</Stack> : undefined}>{error}</Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" disabled={!ready || saving} onClick={() => onSave({ title: title.trim(), block })}>{saving ? "Saving…" : "Save section"}</Button>
      </DialogActions>
    </Dialog>
  );
}
