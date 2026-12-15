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
import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItem, ListItemButton, ListItemText, Skeleton, TextField, Typography } from "@wso2/oxygen-ui";
import { useAdminContentPicker } from "../admin/useAdminContent";
import type { JourneyMaterial } from "./journeyTypes";

/** Choose the Library items a stage lists as its materials. Search, tick, save. */
export default function MaterialsDialog({ current, saving, error, onSave, onClose }: { current: JourneyMaterial[]; saving: boolean; error: string | null; onSave: (items: { contentId: number; note: string | null }[]) => void; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<Map<number, string>>(new Map(current.map((m) => [m.contentId, m.name])));
  const picker = useAdminContentPicker(search.trim(), true);
  const rows = (picker.data?.pages ?? []).flatMap((p) => p.items);
  const toggle = (id: number, name: string) => setChosen((c) => { const n = new Map(c); if (n.has(id)) n.delete(id); else n.set(id, name); return n; });
  const notes = new Map(current.map((m) => [m.contentId, m.note]));
  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="materials-dialog-title">
      <DialogTitle id="materials-dialog-title">Materials for this stage</DialogTitle>
      <DialogContent dividers>
        <TextField fullWidth size="small" label="Search the Library" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>{chosen.size} chosen</Typography>
        {picker.isError && <Alert severity="warning" sx={{ mt: 1 }}>Couldn&apos;t load the Library.</Alert>}
        {picker.isPending ? <Skeleton variant="rectangular" height={160} sx={{ mt: 1 }} /> : (
          <List dense aria-label="Library items">
            {rows.map((r) => {
              const name = r.description ?? `Item ${r.contentId}`;
              return (
                <ListItem key={r.contentId} disablePadding>
                  <ListItemButton onClick={() => toggle(r.contentId, name)} aria-label={name}>
                    <Checkbox edge="start" size="small" checked={chosen.has(r.contentId)} tabIndex={-1} disableRipple />
                    <ListItemText primary={name} secondary={r.contentType} />
                  </ListItemButton>
                </ListItem>
              );
            })}
          </List>
        )}
        {picker.hasNextPage && <Box><Button size="small" onClick={() => void picker.fetchNextPage()} disabled={picker.isFetchingNextPage}>Show more</Button></Box>}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" disabled={saving} onClick={() => onSave([...chosen.keys()].map((contentId) => ({ contentId, note: notes.get(contentId) ?? null })))}>{saving ? "Saving…" : "Save materials"}</Button>
      </DialogActions>
    </Dialog>
  );
}
