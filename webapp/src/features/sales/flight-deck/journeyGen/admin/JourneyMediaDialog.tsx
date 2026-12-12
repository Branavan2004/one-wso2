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
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, IconButton, List, ListItemButton, ListItemText, Skeleton, Stack, TextField, Typography } from "@wso2/oxygen-ui";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "@wso2/oxygen-ui-icons-react";
import { useDebouncedValue } from "@hooks/useDebouncedValue";
import { typeName } from "../../admin/contentForm";
import { useAdminContentPicker } from "../../admin/useAdminContent";
import PicturePicker from "../../admin/PicturePicker";
import { useBlockedFrames } from "../../api/useLinkCheck";
import type { MediaItem } from "../blockShapes";
import { MEDIA_ITEMS_MAX, MEDIA_LINK_MAX, MEDIA_TITLE_MAX } from "../journeyTypes";
import { moved } from "../listEdit";
import { isValidCoverPicture, isValidMediaLink, mediaPlanOf } from "../mediaLink";
import type { MediaInput } from "../useJourney";

/** A line of the list: a Library content (its title is the content's) or a link that exists only in this section. `uid` is the line's own number, which does not change when it is moved, so what belongs to a line (its open picture editor, its key) stays with it. */
type Entry = ({ kind: "content"; contentId: number; title: string; available: boolean } | { kind: "link"; title: string; link: string; picture: string }) & { uid: number };
type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, "uid"> : never) : never;

let lastUid = 0;
const withUid = (entry: NewEntry): Entry => ({ ...entry, uid: (lastUid += 1) }) as Entry;

const entriesOf = (items: readonly MediaItem[]): Entry[] =>
  items.map((i) => withUid(i.kind === "content" ? { kind: "content", contentId: i.contentId as number, title: i.title, available: i.available } : { kind: "link", title: i.title, link: i.link, picture: i.picture }));

/**
 * The contents of a "contents only" section: Library contents and links that exist only in this section, in the order they are shown,
 * each large. `onSubmit` gives back the reason it failed, or null when it worked.
 */
export default function JourneyMediaDialog({ sectionTitle, initial, onSubmit, onClose }: { sectionTitle: string; initial: readonly MediaItem[]; onSubmit: (items: MediaInput[]) => Promise<string | null>; onClose: () => void }) {
  const [entries, setEntries] = useState<Entry[]>(() => entriesOf(initial));
  const [term, setTerm] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [link, setLink] = useState("");
  const [picture, setPicture] = useState("");
  // Changing this starts the picture choice again: the picker keeps its own idea of which kind of picture it is showing.
  const [pictureKey, setPictureKey] = useState(0);
  // The line whose cover picture is being changed (by its own number).
  const [editingPicture, setEditingPicture] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sending = useRef(false);
  const search = useDebouncedValue(term.trim(), 300);
  const list = useAdminContentPicker(search, true);
  const blocked = useBlockedFrames();
  const seen = new Set<number>();
  const rows = (list.data?.pages ?? []).flatMap((p) => p.items).filter((row) => !seen.has(row.contentId) && seen.add(row.contentId));
  const full = entries.length >= MEDIA_ITEMS_MAX;
  const has = (id: number) => entries.some((e) => e.kind === "content" && e.contentId === id);
  const cleanTitle = linkTitle.trim();
  const cleanLink = link.trim();
  const pictureOk = isValidCoverPicture(picture);
  const linkOk = cleanTitle !== "" && isValidMediaLink(cleanLink) && pictureOk;
  const linkProblem = cleanLink !== "" && !isValidMediaLink(cleanLink) ? "The address must start with https:// and have no spaces." : null;
  const pictureProblem = pictureOk ? undefined : "The picture address must start with https:// and have no spaces.";
  const plan = linkOk ? mediaPlanOf({ kind: "link", link: cleanLink, contentType: "", contentSubtype: "" }, blocked.data ?? []) : null;
  const shown = plan === null ? null : plan.kind === "frame" ? "It will be shown large on the page." : plan.kind === "check" ? "It will be shown large if the site allows it, and otherwise opens in a new window." : "It opens in a new window.";
  const unavailable = entries.some((e) => e.kind === "content" && !e.available);
  // A link that is filled in is saved with the others, without a separate click on "Add this link"; one that is half filled in is not
  // dropped quietly: saving waits until it is finished or cleared.
  const pendingLink: NewEntry | null = linkOk ? { kind: "link", title: cleanTitle, link: cleanLink, picture: picture.trim() } : null;
  const unfinished = (cleanTitle !== "" || cleanLink !== "") && !linkOk;
  const total = entries.length + (pendingLink ? 1 : 0);
  const tooMany = total > MEDIA_ITEMS_MAX;
  const badPicture = entries.some((e) => e.kind === "link" && !isValidCoverPicture(e.picture));
  const canSave = !busy && !unavailable && !unfinished && !tooMany && !badPicture && total > 0;

  const addContent = (id: number, title: string) => setEntries((now) => (now.length >= MEDIA_ITEMS_MAX || now.some((e) => e.kind === "content" && e.contentId === id) ? now : [...now, withUid({ kind: "content", contentId: id, title, available: true })]));
  const addLink = () => {
    if (!linkOk || full) return;
    setEntries((now) => [...now, withUid({ kind: "link", title: cleanTitle, link: cleanLink, picture: picture.trim() })]);
    setLinkTitle("");
    setLink("");
    setPicture("");
    setPictureKey((k) => k + 1);
  };

  const save = async () => {
    if (sending.current || !canSave) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const failure = await onSubmit([...entries, ...(pendingLink ? [pendingLink] : [])].map((e: Entry | NewEntry): MediaInput => (e.kind === "content" ? { kind: "content", contentId: e.contentId } : { kind: "link", title: e.title, link: e.link, ...(e.picture ? { picture: e.picture } : {}) })));
    sending.current = false;
    setBusy(false);
    if (failure) setProblem(failure);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md" scroll="paper" aria-labelledby="journey-media-dialog-title">
      <DialogTitle id="journey-media-dialog-title">Contents of “{sectionTitle}”</DialogTitle>
      <DialogContent dividers>
        <DialogContentText sx={{ mb: 2 }}>These are shown large on the page, one after another, in this order. Add contents from the Library, or a link (such as a video) that is only for this section. Up to {MEDIA_ITEMS_MAX}.</DialogContentText>

        <Typography variant="subtitle2" sx={{ mb: 0.75 }}>{`In this section (${entries.length} of ${MEDIA_ITEMS_MAX})`}</Typography>
        {entries.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Nothing yet. Add a content or a link below.</Typography>
        ) : (
          <Box component="ol" aria-label="Contents of this section" sx={{ listStyle: "none", m: 0, mb: 2, p: 0, display: "grid", gap: 1 }}>
            {entries.map((e, i) => (
              <Box component="li" key={e.uid} sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1, border: "1px solid", borderColor: "divider", borderRadius: 2, px: 1.25, py: 0.75 }}>
                <Chip size="small" variant="outlined" label={e.kind === "content" ? "Library" : "Link"} />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{e.title}</Typography>
                  {e.kind === "link" && <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{e.link}</Typography>}
                  {e.kind === "content" && !e.available && <Typography variant="caption" color="error">Not available any more: remove it.</Typography>}
                </Box>
                {e.kind === "link" && <Button size="small" aria-expanded={editingPicture === e.uid} aria-label={`Cover picture of ${e.title}`} onClick={() => setEditingPicture((now) => (now === e.uid ? null : e.uid))}>{e.picture ? "Picture ✓" : "Picture"}</Button>}
                <IconButton size="small" aria-label={`Move ${e.title} up`} disabled={i === 0 || busy} onClick={() => setEntries((now) => moved(now, i, -1))}><ArrowUpIcon size={14} aria-hidden /></IconButton>
                <IconButton size="small" aria-label={`Move ${e.title} down`} disabled={i === entries.length - 1 || busy} onClick={() => setEntries((now) => moved(now, i, 1))}><ArrowDownIcon size={14} aria-hidden /></IconButton>
                <IconButton size="small" color="error" aria-label={`Remove ${e.title}`} disabled={busy} onClick={() => { setEditingPicture((now) => (now === e.uid ? null : now)); setEntries((now) => now.filter((x) => x.uid !== e.uid)); }}><Trash2Icon size={14} aria-hidden /></IconButton>
                {e.kind === "link" && editingPicture === e.uid && (
                  <Box sx={{ flexBasis: "100%", pt: 1 }}>
                    <PicturePicker key={`entry-${e.uid}`} value={e.picture} onChange={(value) => setEntries((now) => now.map((x) => (x.uid === e.uid && x.kind === "link" ? { ...x, picture: value } : x)))} error={isValidCoverPicture(e.picture) ? undefined : "The picture address must start with https:// and have no spaces."} label={`Cover picture of “${e.title}”`} autoText="A picture from the image library is picked for it." />
                  </Box>
                )}
              </Box>
            ))}
          </Box>
        )}
        {full && <Alert severity="info" sx={{ mb: 2 }}>You have {MEDIA_ITEMS_MAX}, the most a section can show. Remove one to add another.</Alert>}

        <Typography variant="subtitle2" sx={{ mb: 0.75 }}>Add a link (for this section only)</Typography>
        <Stack spacing={1.25} sx={{ mb: 2.5 }}>
          <TextField size="small" fullWidth label="Title" value={linkTitle} onChange={(e) => setLinkTitle(e.target.value.slice(0, MEDIA_TITLE_MAX))} />
          <TextField size="small" fullWidth label="Address (https://…)" value={link} onChange={(e) => setLink(e.target.value.slice(0, MEDIA_LINK_MAX))} error={linkProblem !== null} helperText={linkProblem ?? (shown ? `${shown} It is saved with the others when you click Save.` : "A video (YouTube, Vimeo), a Google file or Drive video, or any page. It is not added to the Library.")} />
          <PicturePicker key={pictureKey} value={picture} onChange={setPicture} error={pictureProblem} label="Cover picture of the new link, shown if it can't be shown on the page" autoText="A picture from the image library is picked for it." />
          <Box><Button size="small" variant="outlined" startIcon={<PlusIcon size={14} aria-hidden />} disabled={!linkOk || full || busy} onClick={addLink}>Add this link</Button></Box>
        </Stack>

        <Typography variant="subtitle2" sx={{ mb: 0.75 }}>Add from the Library</Typography>
        <TextField size="small" fullWidth placeholder="Search for a content" value={term} onChange={(e) => setTerm(e.target.value.slice(0, 100))} slotProps={{ htmlInput: { "aria-label": "Search for a content" } }} />
        <Box sx={{ mt: 1, border: 1, borderColor: "divider", borderRadius: "12px", maxHeight: 260, overflowY: "auto" }}>
          {list.isError && !list.data ? (
            <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void list.refetch()}>Retry</Button>}>Couldn&apos;t load the contents.</Alert>
          ) : !list.data ? (
            <Box aria-busy="true" aria-label="Loading the contents" sx={{ p: 1 }}>{[0, 1, 2].map((k) => <Skeleton key={k} height={36} />)}</Box>
          ) : rows.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Nothing found.</Typography>
          ) : (
            <List dense disablePadding>
              {rows.map((row) => {
                const title = row.description?.trim() || "(No title)";
                const added = has(row.contentId);
                return (
                  <ListItemButton key={row.contentId} disabled={added || full || busy} onClick={() => addContent(row.contentId, title)} aria-label={`${added ? "Added: " : "Add "}${title}`}>
                    <ListItemText primary={title} secondary={`${typeName(row.contentType, row.contentSubtype)}${added ? " · added" : ""}`} />
                    {!added && <PlusIcon size={16} aria-hidden />}
                  </ListItemButton>
                );
              })}
            </List>
          )}
          {list.isError && rows.length > 0 && (
            // A failed next page is asked for again; with every page loaded, what failed is the refresh of those pages, so they are reloaded.
            <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void (list.hasNextPage ? list.fetchNextPage() : list.refetch())}>Retry</Button>}>{list.hasNextPage ? "Couldn't load more." : "Couldn't refresh the contents."}</Alert>
          )}
          {list.hasNextPage && <Button fullWidth size="small" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{list.isFetchingNextPage ? "Loading…" : "Show more"}</Button>}
        </Box>
        {unavailable && <Alert severity="warning" sx={{ mt: 2 }}>Some contents are not available any more. Remove them to save.</Alert>}
        {unfinished && <Alert severity="info" sx={{ mt: 2 }}>The link above is not finished. Give it a title and a full https:// address, or clear both, to save.</Alert>}
        {tooMany && <Alert severity="warning" sx={{ mt: 2 }}>That is more than {MEDIA_ITEMS_MAX}. Remove one, or clear the link above, to save.</Alert>}
        {problem && <Alert severity="error" sx={{ mt: 2 }}>{problem}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={() => void save()} disabled={!canSave}>{busy ? "Saving…" : "Save as the new draft"}</Button>
      </DialogActions>
    </Dialog>
  );
}
