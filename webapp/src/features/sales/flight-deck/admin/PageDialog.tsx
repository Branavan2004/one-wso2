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
import { Alert, Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Skeleton, Stack, Switch, TextField, Typography } from "@wso2/oxygen-ui";
import { usePageDetails } from "../api/useFlightDeckPages";
import type { FlightDeckRoute } from "../api/flightDeckTypes";
import { flattenRoutes } from "../util/routeTree";
import PicturePicker from "./PicturePicker";
import StyleControls from "./StyleControls";
import { BLANK_PAGE_FORM, childrenUnder, createPagePayload, HOME_ROUTE_ID, labelFromMenuItem, matchLabels, PAGE_LABEL_MAX, PAGE_TITLE_MAX, pageRows, pathUnder, updatePagePayload, validatePageForm, type PageForm, type PageOriginal, type PageRow } from "./pageAdmin";
import { pickStyle } from "../util/pageStyle";
import { serverReason } from "./serverReason";
import { useCreatePage, useUpdatePage } from "./useStructureAdmin";

interface Common {
  tree: readonly FlightDeckRoute[] | undefined;
  onClose: () => void;
  onDone: (message: string) => void;
}

export default function PageDialog(props: Common & ({ mode: "add"; parentId: number } | { mode: "edit"; row: PageRow })) {
  if (props.mode === "add") return <PageFormDialog {...props} original={null} />;
  return <EditLoader {...props} />;
}

function EditLoader(props: Common & { mode: "edit"; row: PageRow }) {
  const details = usePageDetails(props.row.route.path);
  if (details.data) {
    const original: PageOriginal = { menuItem: props.row.route.menuItem, title: details.data.title ?? "", description: details.data.description ?? "", subpageCards: details.data.isVisible !== false, picture: details.data.thumbnail ?? "", theme: details.data.customPageTheme ?? {} };
    return <PageFormDialog {...props} original={original} />;
  }
  return (
    <Dialog open onClose={props.onClose} fullWidth maxWidth="sm">
      <DialogTitle>Edit page</DialogTitle>
      <DialogContent dividers>
        {details.isError || details.data === null ? (
          <Alert severity="warning" action={details.isError ? <Button color="inherit" size="small" onClick={() => void details.refetch()}>Retry</Button> : undefined}>Couldn&apos;t load this page&apos;s details.</Alert>
        ) : (
          <Box aria-busy="true" aria-label="Loading the page"><Skeleton variant="rectangular" height={160} sx={{ borderRadius: "12px" }} /></Box>
        )}
      </DialogContent>
      <DialogActions><Button onClick={props.onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}

function PageFormDialog(props: Common & ({ mode: "add"; parentId: number } | { mode: "edit"; row: PageRow }) & { original: PageOriginal | null }) {
  const { tree, onClose, onDone } = props;
  // The page as it was when the form opened: a refetch while it is open must not make an untouched field look edited.
  const [original] = useState(props.original);
  const mode = props.mode;
  const [form, setForm] = useState<PageForm>(original ? { menuItem: original.menuItem, title: original.title, description: original.description, subpageCards: original.subpageCards, titleStyle: pickStyle(original.theme.title), descriptionStyle: pickStyle(original.theme.description), picture: original.picture } : BLANK_PAGE_FORM);
  const [parentId, setParentId] = useState<number>(props.mode === "add" ? props.parentId : props.row.parentId);
  const [showErrors, setShowErrors] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const create = useCreatePage();
  const update = useUpdatePage();

  const options = flattenRoutes(tree).filter((o) => o.routeId !== HOME_ROUTE_ID && o.path !== "/");
  const parentOptions = [{ routeId: HOME_ROUTE_ID, label: "Top level (the menu)" }, ...options];
  const parentPath = parentId === HOME_ROUTE_ID ? "" : (pageRows(tree).find((r) => r.route.routeId === parentId)?.route.path ?? "");
  const siblings = childrenUnder(tree, parentId).filter((s) => props.mode === "add" || s.routeId !== props.row.route.routeId);
  const errors = showErrors ? validatePageForm(form, siblings, original?.menuItem, original?.picture) : {};
  const change = mode === "edit" && original ? updatePagePayload(original, form, props.mode === "edit" ? props.row.parentPath : "") : null;
  const renaming = mode === "edit" && original !== null && form.menuItem.trim() !== original.menuItem.trim() && form.menuItem.trim() !== "";
  const busy = create.isPending || update.isPending;
  const canSave = !busy && (mode === "add" || change !== null);

  const set = (patch: Partial<PageForm>) => setForm((f) => ({ ...f, ...patch }));

  const save = async () => {
    setShowErrors(true);
    setProblem(null);
    if (Object.keys(validatePageForm(form, siblings, original?.menuItem, original?.picture)).length > 0) return;
    try {
      if (props.mode === "add") {
        await create.mutateAsync(createPagePayload(form, parentId));
        onDone("Page added.");
      } else if (change) {
        await update.mutateAsync({ routeId: props.row.route.routeId, payload: change });
        onDone("Changes saved.");
      }
      onClose();
    } catch (error) {
      setProblem(serverReason(error, mode === "add" ? "Couldn't add the page. Try again." : "Couldn't save the changes. Try again."));
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{mode === "add" ? "Add page" : "Edit page"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          {mode === "add" ? (
            <Autocomplete
              size="small"
              disableClearable
              options={parentOptions}
              value={parentOptions.find((o) => o.routeId === parentId) ?? parentOptions[0]}
              getOptionLabel={(o) => o.label}
              isOptionEqualToValue={(a, b) => a.routeId === b.routeId}
              filterOptions={(all, { inputValue }) => matchLabels(all, inputValue)}
              noOptionsText="No page matches that."
              onChange={(_, option) => setParentId(option.routeId)}
              renderInput={(params) => <TextField {...params} label="Under" placeholder="Type to search, or choose" helperText="A main page of the menu, or a page inside another." />}
            />
          ) : (
            <Typography variant="body2" color="text.secondary">{props.row.route.path}</Typography>
          )}
          <TextField size="small" label="Menu name" value={form.menuItem} onChange={(e) => set({ menuItem: e.target.value })} error={Boolean(errors.menuItem)} helperText={errors.menuItem ?? `${form.menuItem.trim().length}/${PAGE_LABEL_MAX} · the name in the menu`} required />
          {renaming && (
            <Alert severity="warning">
              Renaming changes this page&apos;s address to <strong>{pathUnder(props.mode === "edit" ? props.row.parentPath : parentPath, labelFromMenuItem(form.menuItem) || "…")}</strong>, and the address of every page under it. Links people saved to the old addresses will stop working.
            </Alert>
          )}
          <TextField size="small" label="Title" value={form.title} onChange={(e) => set({ title: e.target.value })} error={Boolean(errors.title)} helperText={errors.title ?? `${form.title.trim().length}/${PAGE_TITLE_MAX} · the heading on the page`} required />
          <TextField size="small" label="Description (optional)" value={form.description} onChange={(e) => set({ description: e.target.value })} error={Boolean(errors.description)} helperText={errors.description} multiline minRows={2} maxRows={5} />
          <PicturePicker value={form.picture} error={errors.picture} onChange={(picture) => set({ picture })} autoText="A flight picture is picked for the page. Choose one from the image library, or give a picture address, to set it yourself." />
          <StyleControls label="Title style" sample={form.title.trim() || "Page title"} value={form.titleStyle} onChange={(titleStyle) => set({ titleStyle })} />
          <StyleControls label="Description style" sample={form.description.trim() || "Page description"} value={form.descriptionStyle} onChange={(descriptionStyle) => set({ descriptionStyle })} />
          {mode === "edit" && (
            <FormControlLabel control={<Switch checked={form.subpageCards} onChange={(e) => set({ subpageCards: e.target.checked })} />} label="Show the cards of the pages under it" />
          )}
          {problem && <Alert severity="error">{problem}</Alert>}
          {mode === "edit" && change === null && !problem && <Box component="span" sx={{ typography: "caption", color: "text.secondary" }}>Nothing has changed yet.</Box>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={() => void save()} disabled={!canSave}>{busy ? "Saving…" : mode === "add" ? "Add page" : "Save changes"}</Button>
      </DialogActions>
    </Dialog>
  );
}
