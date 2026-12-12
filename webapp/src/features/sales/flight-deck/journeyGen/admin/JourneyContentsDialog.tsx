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
import { Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItemButton, ListItemIcon, ListItemText, Skeleton, TextField, Typography } from "@wso2/oxygen-ui";
import { useDebouncedValue } from "@hooks/useDebouncedValue";
import { typeName } from "../../admin/contentForm";
import { useAdminContentPicker } from "../../admin/useAdminContent";
import { SECTION_CONTENTS_MAX, type LinkedContent } from "../journeyTypes";

/** Chooses the contents a section is written from: up to 12, found by search. `onSubmit` gives back the reason it failed, or null when it worked. */
export default function JourneyContentsDialog({ sectionTitle, current, onSubmit, onClose }: { sectionTitle: string; current: readonly LinkedContent[]; onSubmit: (contentIds: number[]) => Promise<string | null>; onClose: () => void }) {
  const [chosen, setChosen] = useState<LinkedContent[]>([...current]);
  const [term, setTerm] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sending = useRef(false);
  const search = useDebouncedValue(term.trim(), 300);
  const list = useAdminContentPicker(search, true);
  const seen = new Set<number>();
  const items = (list.data?.pages ?? []).flatMap((p) => p.items).filter((row) => !seen.has(row.contentId) && seen.add(row.contentId));
  const total = list.data?.pages[list.data.pages.length - 1]?.total ?? 0;
  const isChosen = (id: number) => chosen.some((c) => c.contentId === id);
  const full = chosen.length >= SECTION_CONTENTS_MAX;

  const toggle = (id: number, title: string) => setChosen((now) => (now.some((c) => c.contentId === id) ? now.filter((c) => c.contentId !== id) : now.length >= SECTION_CONTENTS_MAX ? now : [...now, { contentId: id, title }]));

  const save = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const failure = await onSubmit(chosen.map((c) => c.contentId));
    sending.current = false;
    setBusy(false);
    if (failure) setProblem(failure);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="journey-contents-dialog-title">
      <DialogTitle id="journey-contents-dialog-title">Contents for “{sectionTitle}”</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>The AI writes this section from the text of these contents. Choose up to {SECTION_CONTENTS_MAX}.</Typography>
        <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.75 }}>{`Chosen (${chosen.length} of ${SECTION_CONTENTS_MAX})`}</Typography>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, mb: 2 }}>
          {chosen.length === 0 && <Typography variant="body2" color="text.secondary">Nothing chosen yet.</Typography>}
          {chosen.map((c) => <Chip key={c.contentId} size="small" label={c.title} onDelete={() => toggle(c.contentId, c.title)} sx={{ maxWidth: "100%" }} />)}
        </Box>
        <TextField size="small" fullWidth placeholder="Search for a content" value={term} onChange={(e) => setTerm(e.target.value.slice(0, 100))} slotProps={{ htmlInput: { "aria-label": "Search for a content" } }} />
        <Box sx={{ mt: 1, border: 1, borderColor: "divider", borderRadius: "12px", maxHeight: 280, overflowY: "auto" }}>
          {list.isError && !list.data ? (
            <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void list.refetch()}>Retry</Button>}>Couldn&apos;t load the contents.</Alert>
          ) : !list.data ? (
            <Box aria-busy="true" aria-label="Loading the contents" sx={{ p: 1 }}>{[0, 1, 2].map((k) => <Skeleton key={k} height={36} />)}</Box>
          ) : items.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Nothing found.</Typography>
          ) : (
            <List dense disablePadding>
              {items.map((row) => {
                const title = row.description?.trim() || "(No title)";
                const on = isChosen(row.contentId);
                return (
                  <ListItemButton key={row.contentId} disabled={!on && full} onClick={() => toggle(row.contentId, title)} aria-label={title}>
                    <ListItemIcon sx={{ minWidth: 36 }}><Checkbox edge="start" size="small" checked={on} tabIndex={-1} disableRipple slotProps={{ input: { "aria-hidden": true } }} /></ListItemIcon>
                    <ListItemText primary={title} secondary={typeName(row.contentType, row.contentSubtype)} />
                  </ListItemButton>
                );
              })}
            </List>
          )}
          {list.isError && items.length > 0 && (
            <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void list.fetchNextPage()}>Retry</Button>}>Couldn&apos;t load more.</Alert>
          )}
          {list.hasNextPage && <Button fullWidth size="small" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{list.isFetchingNextPage ? "Loading…" : "Show more"}</Button>}
        </Box>
        {items.length > 0 && <Typography variant="caption" color="text.secondary">{`Showing ${items.length} of ${total}`}</Typography>}
        {full && <Alert severity="info" sx={{ mt: 1.5 }}>You have chosen {SECTION_CONTENTS_MAX}, the most a section can use. Remove one to add another.</Alert>}
        {problem && <Alert severity="error" sx={{ mt: 1.5 }}>{problem}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
      </DialogActions>
    </Dialog>
  );
}
