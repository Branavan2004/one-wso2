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

import { useState } from "react";
import { Alert, Box, Button, Card, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Skeleton, Stack, Switch, TextField, Typography } from "@wso2/oxygen-ui";
import { PlusIcon, Trash2Icon } from "@wso2/oxygen-ui-icons-react";
import { useContentButtons } from "../api/useContentButtons";
import type { FlightDeckCustomButton } from "../api/flightDeckTypes";
import { ACTION_CHOICES, blankDraft, BUTTON_LABEL_MAX, draftFromButton, hasChanges, ICON_CHOICES, ICON_LABELS, planButtonChanges, validateButtons, type ButtonDraft } from "./buttonAdmin";
import { serverReason } from "./serverReason";
import { useSaveButtons } from "./useStructureAdmin";

export default function ButtonsDialog({ contentId, title, onClose, onDone }: { contentId: number; title: string; onClose: () => void; onDone: (message: string) => void }) {
  const buttons = useContentButtons(contentId);
  if (buttons.data) return <ButtonsForm contentId={contentId} title={title} saved={buttons.data} reload={async () => {
    const read = await buttons.refetch();
    // A failed read still carries the list from before: that is not what is saved now, so it is not given back.
    return read.isError ? null : (read.data ?? null);
  }} onClose={onClose} onDone={onDone} />;
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Buttons</DialogTitle>
      <DialogContent dividers>
        {buttons.isError ? (
          <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void buttons.refetch()}>Retry</Button>}>Couldn&apos;t load this content&apos;s buttons.</Alert>
        ) : (
          <Box aria-busy="true" aria-label="Loading the buttons"><Skeleton variant="rectangular" height={120} sx={{ borderRadius: "12px" }} /></Box>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}

function ButtonsForm({ contentId, title, saved, reload, onClose, onDone }: { contentId: number; title: string; saved: readonly FlightDeckCustomButton[]; reload: () => Promise<FlightDeckCustomButton[] | null>; onClose: () => void; onDone: (message: string) => void }) {
  const [drafts, setDrafts] = useState<ButtonDraft[]>(() => saved.map(draftFromButton));
  const [counter, setCounter] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = useSaveButtons();
  // After a failed save, the list is read again before it can be saved again: until then the edits could add a button twice.
  const [recovering, setRecovering] = useState(false);
  // Set when a save failed and the saved list could not be read again: nothing can be saved until it has been.
  const [unsure, setUnsure] = useState(false);
  const [lastReason, setLastReason] = useState("");
  const errors = showErrors ? validateButtons(drafts, saved) : {};
  const changes = planButtonChanges(saved, drafts, contentId);
  const busy = save.isPending || recovering;
  const set = (key: string, patch: Partial<ButtonDraft>) => setDrafts((all) => all.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const submit = async () => {
    setShowErrors(true);
    setProblem(null);
    if (Object.keys(validateButtons(drafts, saved)).length > 0) return;
    try {
      await save.mutateAsync(changes);
      onDone("Buttons saved.");
      onClose();
    } catch (error) {
      // Some of it may have been saved: show what is saved now, so a second try can't add the same button twice.
      await recover(serverReason(error, "Couldn't save the buttons."));
    }
  };

  // Reads the saved list again. Only a list that was really read replaces the form (and, through the page, the saved baseline).
  const recover = async (reason: string) => {
    setLastReason(reason);
    setRecovering(true);
    try {
      const fresh = await reload();
      if (fresh) {
        setDrafts(fresh.map(draftFromButton));
        setUnsure(false);
        setShowErrors(false);
        setProblem(`${reason} The list shows what is saved now: check it, then save again.`);
      } else {
        setUnsure(true);
        setProblem(`${reason} The saved list couldn't be loaded, so it may be out of date.`);
      }
    } finally {
      setRecovering(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Buttons</DialogTitle>
      <DialogContent dividers>
        {/* Nothing can be edited while it is saved, so no edit is sent without being seen or dropped when the dialog closes. */}
        <Stack spacing={2} inert={busy} aria-busy={busy} sx={{ pt: 0.5, opacity: busy ? 0.6 : 1 }}>
          <Typography variant="body2" color="text.secondary">Buttons shown with “{title}”: each opens an address or downloads a file.</Typography>
          {drafts.length === 0 && <Typography variant="body2" color="text.secondary">No buttons yet.</Typography>}
          {drafts.map((d, i) => {
            const e = errors[d.key] ?? {};
            return (
              <Card key={d.key} variant="outlined" sx={{ p: 2 }} role="group" aria-label={`Button ${i + 1}`}>
                <Stack spacing={1.5}>
                  <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
                    <Typography sx={{ fontWeight: 700 }}>Button {i + 1}</Typography>
                    <Button size="small" color="error" startIcon={<Trash2Icon size={14} />} onClick={() => setDrafts((all) => all.filter((x) => x.key !== d.key))} aria-label={`Delete button ${i + 1}`}>Delete</Button>
                  </Stack>
                  <TextField size="small" label="Words on the button" value={d.label} onChange={(ev) => set(d.key, { label: ev.target.value })} error={Boolean(e.label)} helperText={e.label ?? `${d.label.trim().length}/${BUTTON_LABEL_MAX} · leave empty for an icon only`} />
                  <Stack direction="row" spacing={1.5}>
                    <TextField select size="small" fullWidth label="Icon" value={d.icon} onChange={(ev) => set(d.key, { icon: ev.target.value })}>
                      {ICON_CHOICES.map((n) => <MenuItem key={n} value={n}>{ICON_LABELS[n]}</MenuItem>)}
                    </TextField>
                    <TextField select size="small" fullWidth label="What it does" value={d.action} onChange={(ev) => set(d.key, { action: ev.target.value })}>
                      {ACTION_CHOICES.map((a) => <MenuItem key={a.value} value={a.value}>{a.label}</MenuItem>)}
                    </TextField>
                  </Stack>
                  <TextField size="small" label={d.action === "download" ? "Download address" : "Address"} value={d.actionValue} onChange={(ev) => set(d.key, { actionValue: ev.target.value })} error={Boolean(e.actionValue)} helperText={e.actionValue} placeholder={d.action === "download" ? "https://example.com/file.pdf" : "https://example.com"} required />
                  <FormControlLabel control={<Switch checked={d.isVisible} onChange={(ev) => set(d.key, { isVisible: ev.target.checked })} />} label={d.isVisible ? "Shown to people" : "Hidden"} />
                </Stack>
              </Card>
            );
          })}
          <Box>
            <Button startIcon={<PlusIcon size={16} />} onClick={() => { setDrafts((all) => [...all, blankDraft(`n${counter}`)]); setCounter((c) => c + 1); }}>Add button</Button>
          </Box>
          {problem && <Alert severity="error" action={unsure ? <Button color="inherit" size="small" onClick={() => void recover(lastReason)}>Load the saved list</Button> : undefined}>{problem}</Alert>}
          {!hasChanges(changes) && !problem && <Box component="span" sx={{ typography: "caption", color: "text.secondary" }}>Nothing has changed yet.</Box>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={() => void submit()} disabled={busy || unsure || !hasChanges(changes)}>{busy ? "Saving…" : "Save changes"}</Button>
      </DialogActions>
    </Dialog>
  );
}
