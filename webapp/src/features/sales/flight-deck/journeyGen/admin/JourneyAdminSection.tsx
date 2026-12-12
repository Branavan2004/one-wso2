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
import { Alert, Box, Button, Chip, CircularProgress, Dialog as ConfirmDialog, DialogActions, DialogContent, DialogContentText, DialogTitle, IconButton, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from "@wso2/oxygen-ui";
import { ArrowDownIcon, ArrowUpIcon, FileTextIcon, PencilIcon, SettingsIcon, SparklesIcon, Trash2Icon, UploadIcon, Undo2Icon } from "@wso2/oxygen-ui-icons-react";
import ConfirmDelete from "../../admin/ConfirmDelete";
import { serverReason } from "../../admin/serverReason";
import { parseFlightDeckTime } from "../../util/contentLook";
import { HttpError } from "@api/http";
import JourneyBlocks from "../JourneyBlocks";
import JourneyProblems from "../JourneyProblems";
import { useDeleteJourneySection, useEditJourneyDraft, useGenerateJourneySection, useSaveJourneyMedia, usePublishJourneySection, useSetJourneyContents, useUndoJourneySection, useUnpublishJourneySection, useUpdateJourneySection } from "../useJourney";
import type { MediaInput } from "../useJourney";
import { FORMATS, isMediaFormat, MEDIA_FORMAT, SECTION_CONTENTS_MAX, type AdminSection } from "../journeyTypes";
import JourneyBlockEditorDialog from "./JourneyBlockEditorDialog";
import JourneyMediaDialog from "./JourneyMediaDialog";
import JourneyContentsDialog from "./JourneyContentsDialog";
import JourneyPromptDialog from "./JourneyPromptDialog";
import JourneySizeDialog from "./JourneySizeDialog";
import JourneySectionDialog, { type SectionSettings } from "./JourneySectionDialog";

type Notice = (message: string, severity: "success" | "error") => void;
type Dialog = "settings" | "contents" | "change" | "delete" | "same" | "edit" | "size" | "media" | null;

/** What the server says a 409 is about: "unchanged" (writing again would change nothing), "toolong" (the contents are too long together) or "summarizing". */
const conflictCode = (error: unknown): string | null => {
  if (!(error instanceof HttpError) || error.status !== 409) return null;
  try {
    const code = (JSON.parse(error.responseBody) as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
  } catch {
    return null;
  }
};

/** A server time ("2026-12-08 11:51:59", UTC) in the reader's own time, as "8 Dec 2026, 17:21"; anything that is not a time is shown as it came. */
const when = (stamp: string): string => {
  const ms = parseFlightDeckTime(stamp);
  return ms === null ? stamp : new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

const STATUS: Record<AdminSection["status"], { label: string; color: "default" | "warning" | "success" }> = {
  empty: { label: "Empty", color: "default" },
  draft: { label: "Draft", color: "warning" },
  published: { label: "Published", color: "success" },
};

/**
 * What an admin does to one section: set how it is shown, link its contents, have the AI write it (in the background: the draft is there when they
 * come back), change it with an instruction, undo that, read the draft and the published copy, publish it for sellers.
 */
export default function JourneyAdminSection({ section, canMoveUp, canMoveDown, onMove, onNotice }: { section: AdminSection; canMoveUp: boolean; canMoveDown: boolean; onMove: (direction: -1 | 1) => void; onNotice: Notice }) {
  const [dialog, setDialog] = useState<Dialog>(null);
  // The draft that was on screen when the editor opened (its time). Saving is checked against that one, so a draft that changed meanwhile is
  // refused (409) and never overwritten with text that was written for the old one.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [deleteProblem, setDeleteProblem] = useState<string | null>(null);
  const [view, setView] = useState<"draft" | "published" | null>(null);
  const update = useUpdateJourneySection();
  const setContents = useSetJourneyContents();
  const generate = useGenerateJourneySection();
  const undo = useUndoJourneySection();
  const editDraft = useEditJourneyDraft();
  const saveMedia = useSaveJourneyMedia();
  const isMedia = isMediaFormat(section.format);
  const publish = usePublishJourneySection();
  const unpublish = useUnpublishJourneySection();
  const remove = useDeleteJourneySection();

  const { draft, published, generation } = section;
  const summarizing = section.summaries.some((s) => s.status === "summarizing");
  const writing = generation.status === "generating";
  const busy = writing || summarizing || generate.isPending || editDraft.isPending || saveMedia.isPending || undo.isPending || publish.isPending || unpublish.isPending || remove.isPending;
  const shown: "draft" | "published" | null = view === "draft" && draft ? "draft" : view === "published" && published ? "published" : draft && section.status !== "published" ? "draft" : published ? "published" : draft ? "draft" : null;
  const preview = shown === "draft" ? draft : shown === "published" ? published : null;
  const status = STATUS[section.status];
  const hasContents = section.contents.length > 0;
  // Publishing sends the draft, so it is only offered while the draft is the copy on screen: the admin publishes what they are looking at.
  const canPublish = Boolean(draft) && section.status === "draft" && shown === "draft";
  const formatLabel = isMedia ? MEDIA_FORMAT.label : FORMATS.find((f) => f.value === section.format)?.label ?? section.format;
  // The draft's contents; with no readable draft, the published ones, so that saving never starts from an empty list by surprise.
  const mediaBlock = (draft ?? published)?.blocks.find((b) => b.type === "media");
  const mediaItems = mediaBlock?.type === "media" ? mediaBlock.items : [];

  // The instruction of a change that was held back because the contents are too long: when the admin goes on from the size dialog, that change is
  // made, not a fresh writing.
  const heldChange = useRef<string | null>(null);

  const start = async (prompt: string | undefined, edit: boolean, confirm = false): Promise<string | null> => {
    setFailure(null);
    try {
      await generate.mutateAsync({ sectionId: section.sectionId, prompt, edit, confirm });
      heldChange.current = null;
      setView("draft");
      onNotice("The AI is writing it. You can leave this page: the draft will be here when you come back.", "success");
      return null;
    } catch (error) {
      const code = conflictCode(error);
      if (code === "unchanged") {
        setDialog("same");
        return null;
      }
      // Too long to be read together, or being summarised: the size dialog says which contents to summarise, or how far along it is.
      if (code === "toolong" || code === "summarizing") {
        heldChange.current = edit && prompt ? prompt : null;
        setDialog("size");
        return null;
      }
      return serverReason(error, "Couldn't start the writing. Try again.", { 409: "It is being written already. Wait for it to finish.", 429: "Other sections are being written. Try again in a minute." });
    }
  };

  const writeAgain = async () => {
    if (busy || !hasContents) return;
    const failed = await start(section.prompt || undefined, false);
    if (failed) setFailure(failed);
  };

  // Going on from the size dialog: the change that was asked for if one was held back, else a fresh writing.
  const goOnFromSize = async () => {
    const held = heldChange.current;
    heldChange.current = null;
    if (held === null) return writeAgain();
    if (busy || !hasContents) return;
    const failed = await start(held, true);
    if (failed) setFailure(failed);
  };

  const openEditor = (kind: "edit" | "media") => {
    setOpenedOn(draft?.generatedAt ?? null);
    setDialog(kind);
  };

  const saveEdit = async (block: Record<string, unknown>): Promise<string | null> => {
    if (openedOn === null) return "There is no draft to edit.";
    try {
      await editDraft.mutateAsync({ sectionId: section.sectionId, block, generatedAt: openedOn });
      setView("draft");
      setDialog(null);
      onNotice("Saved as the new draft.", "success");
      return null;
    } catch (error) {
      return serverReason(error, "Couldn't save the changes. Try again.", { 409: "The draft changed, or is being written, since you opened it. Close this and open the new draft." });
    }
  };

  const undoLatest = async () => {
    if (busy) return;
    setFailure(null);
    try {
      await undo.mutateAsync({ sectionId: section.sectionId });
      setView("draft");
      onNotice("Went back to the earlier draft.", "success");
    } catch (error) {
      setFailure(serverReason(error, "Couldn't go back. Try again.", { 409: "There is no earlier draft to go back to." }));
    }
  };

  const publishDraft = async () => {
    if (!draft || busy) return;
    setFailure(null);
    try {
      await publish.mutateAsync({ sectionId: section.sectionId, generatedAt: draft.generatedAt });
      setView("published");
      onNotice("Published. Sellers can read it now.", "success");
    } catch (error) {
      setFailure(serverReason(error, "Couldn't publish it. Try again.", { 409: "The draft changed since you opened it. Check the preview below, then publish again." }));
    }
  };

  const takeDown = async () => {
    if (busy) return;
    setFailure(null);
    try {
      await unpublish.mutateAsync({ sectionId: section.sectionId });
      setView("draft");
      onNotice("Taken down. Sellers no longer see it.", "success");
    } catch (error) {
      setFailure(serverReason(error, "Couldn't take it down. Try again."));
    }
  };

  const confirmDelete = async () => {
    setDeleteProblem(null);
    try {
      await remove.mutateAsync({ sectionId: section.sectionId });
      onNotice("Section deleted.", "success");
      setDialog(null);
    } catch (error) {
      setDeleteProblem(serverReason(error, "Couldn't delete it. Try again."));
    }
  };

  const saveSettings = async (settings: SectionSettings): Promise<string | null> => {
    try {
      await update.mutateAsync({ sectionId: section.sectionId, ...settings });
      onNotice("Saved. A new format or instruction is used the next time it is written.", "success");
      setDialog(null);
      return null;
    } catch (error) {
      return serverReason(error, "Couldn't save the settings. Try again.");
    }
  };

  const saveMediaContents = async (items: MediaInput[]): Promise<string | null> => {
    try {
      await saveMedia.mutateAsync({ sectionId: section.sectionId, items, generatedAt: openedOn });
      setView("draft");
      setDialog(null);
      onNotice("Saved as the new draft.", "success");
      return null;
    } catch (error) {
      return serverReason(error, "Couldn't save the contents. Try again.");
    }
  };

  const saveContents = async (contentIds: number[]): Promise<string | null> => {
    try {
      await setContents.mutateAsync({ sectionId: section.sectionId, contentIds });
      onNotice("Contents saved.", "success");
      setDialog(null);
      return null;
    } catch (error) {
      return serverReason(error, "Couldn't save the contents. Try again.");
    }
  };

  return (
    <Box component="section" aria-label={section.title} data-testid="journey-admin-section" sx={{ p: { xs: 1.75, md: 2.5 }, mb: 3, border: 1, borderColor: "divider", borderRadius: "14px", bgcolor: "action.hover" }}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Typography component="h3" sx={{ fontWeight: 800, fontSize: { xs: "1.2rem", md: "1.4rem" }, flex: 1, minWidth: 180, overflowWrap: "anywhere" }}>{section.title}</Typography>
        <Chip size="small" variant="outlined" label={formatLabel} />
        <Chip size="small" color={status.color} variant={section.status === "empty" ? "outlined" : "filled"} label={status.label} />
        {section.outOfDate && <Chip size="small" color="error" variant="outlined" label="Out of date" />}
        {section.linksChanged && <Chip size="small" color="warning" variant="outlined" label="Links changed" />}
        <IconButton size="small" aria-label={`Move ${section.title} up`} disabled={!canMoveUp || busy} onClick={() => onMove(-1)}><ArrowUpIcon size={16} aria-hidden /></IconButton>
        <IconButton size="small" aria-label={`Move ${section.title} down`} disabled={!canMoveDown || busy} onClick={() => onMove(1)}><ArrowDownIcon size={16} aria-hidden /></IconButton>
        <IconButton size="small" aria-label={`Settings of ${section.title}`} disabled={busy} onClick={() => setDialog("settings")}><SettingsIcon size={16} aria-hidden /></IconButton>
        <IconButton size="small" color="error" aria-label={`Delete ${section.title}`} disabled={busy} onClick={() => { setDeleteProblem(null); setDialog("delete"); }}><Trash2Icon size={16} aria-hidden /></IconButton>
      </Stack>

      {!isMedia && section.outOfDate && <Alert severity="warning" sx={{ mt: 1.5 }}>A linked content has changed since this was written. Write it again, then publish it.</Alert>}
      {!isMedia && section.linksChanged && <Alert severity="info" sx={{ mt: 1.5 }}>The linked contents are not the ones this draft was written from. Write it again so it matches them.</Alert>}
      {!isMedia && canPublish && <Alert severity="info" sx={{ mt: 1.5 }}>The AI wrote this draft and can make mistakes. Read it before you publish: check every number, name, price and claim against the linked contents.</Alert>}

      {isMedia && (
        <Box sx={{ mt: 1.5, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
          <Typography variant="body2" color="text.secondary">{mediaItems.length > 0 ? `Shows ${mediaItems.length} ${mediaItems.length === 1 ? "content" : "contents"}, large, one after another.` : "No contents yet. Add the videos, documents or links this section should show."}</Typography>
        </Box>
      )}
      {!isMedia && <Box sx={{ mt: 1.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.75 }}>{`Written from (${section.contents.length} of ${SECTION_CONTENTS_MAX})`}</Typography>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, alignItems: "center" }}>
          {section.contents.map((c) => <Chip key={c.contentId} size="small" variant="outlined" icon={<FileTextIcon size={14} aria-hidden />} label={c.title} sx={{ maxWidth: "100%" }} />)}
          {!hasContents && <Typography variant="body2" color="text.secondary">No contents yet. Choose the ones this section should be written from.</Typography>}
          <Button size="small" onClick={() => setDialog("contents")} disabled={busy} aria-label={`Choose contents for ${section.title}`}>{hasContents ? "Change contents" : "Choose contents"}</Button>
        </Box>
        {section.prompt && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1, overflowWrap: "anywhere" }}>Instruction: {section.prompt}</Typography>}
        {section.summaries.length > 0 && (
          <Box sx={{ mt: 1, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
            <Typography variant="caption" color="text.secondary">
              {summarizing ? "Summarising long contents…" : `Summaries of long contents: ${section.summaries.filter((s) => s.status === "ready").length} ready${section.summaries.some((s) => s.status === "failed") ? ", some failed" : ""}.`}
            </Typography>
            <Button size="small" onClick={() => { heldChange.current = null; setDialog("size"); }}>See the contents</Button>
          </Box>
        )}
      </Box>}

      <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 2, alignItems: "center", flexWrap: "wrap" }}>
        {isMedia && <Button variant="outlined" size="small" startIcon={<PencilIcon size={14} aria-hidden />} disabled={busy} onClick={() => openEditor("media")}>{mediaItems.length > 0 ? "Change the contents" : "Add contents"}</Button>}
        {!isMedia && <Button variant="outlined" size="small" startIcon={writing || generate.isPending ? <CircularProgress size={14} /> : <SparklesIcon size={14} aria-hidden />} disabled={busy || !hasContents} onClick={() => void writeAgain()}>{writing ? "Writing…" : draft ? "Write again" : "Write it with AI"}</Button>}
        {!isMedia && draft && <Button variant="outlined" size="small" startIcon={<PencilIcon size={14} aria-hidden />} disabled={busy} onClick={() => setDialog("change")}>Change with an instruction</Button>}
        {!isMedia && shown === "draft" && draft && draft.blocks[0] && <Button variant="outlined" size="small" startIcon={<FileTextIcon size={14} aria-hidden />} disabled={busy} onClick={() => openEditor("edit")}>Edit by hand</Button>}
        {section.canUndo && (
          <Tooltip title="Brings back the draft before the latest one">
            <span><Button variant="outlined" size="small" startIcon={undo.isPending ? <CircularProgress size={14} /> : <Undo2Icon size={14} aria-hidden />} disabled={busy} onClick={() => void undoLatest()}>Undo</Button></span>
          </Tooltip>
        )}
        {canPublish && <Button variant="contained" size="small" startIcon={publish.isPending ? <CircularProgress size={14} color="inherit" /> : <UploadIcon size={14} aria-hidden />} disabled={busy} onClick={() => void publishDraft()}>{publish.isPending ? "Publishing…" : "Publish for sellers"}</Button>}
        {published && <Button size="small" color="warning" disabled={busy} onClick={() => void takeDown()}>{unpublish.isPending ? "Taking down…" : "Take down"}</Button>}
        {!isMedia && !hasContents && <Typography variant="caption" color="text.secondary">Choose contents first.</Typography>}
      </Stack>

      {writing && (
        <Alert role="status" severity="info" icon={<CircularProgress size={18} />} sx={{ mt: 1.5 }}>
          The AI is reading the contents and writing the section{generation.startedAt ? ` (started ${when(generation.startedAt)})` : ""}. You can leave this page: the draft is saved when it is done and will be here when you come back.
        </Alert>
      )}
      {generation.status === "failed" && generation.problems.length > 0 && (
        <Box sx={{ mt: 1.5 }}><JourneyProblems problems={generation.problems.map((p) => ({ contentId: String(p.contentId), message: p.message }))} titleOf={(id) => generation.problems.find((p) => String(p.contentId) === id)?.title ?? `Content ${id}`} /></Box>
      )}
      {generation.status === "failed" && generation.problems.length === 0 && (
        <Alert severity="error" sx={{ mt: 1.5 }}>{generation.message ?? "The section could not be written."} Try again with the button above.</Alert>
      )}
      {failure && <Alert severity="error" sx={{ mt: 1.5 }} onClose={() => setFailure(null)}>{failure}</Alert>}

      {section.status !== "empty" && !preview && <Alert severity="info" sx={{ mt: 1.5 }}>{isMedia ? "This can't be shown. Save the contents again." : "This can't be shown. Write it again."}</Alert>}
      {preview && (
        <Box sx={{ mt: 2.5 }}>
          {draft && published && (
            <ToggleButtonGroup exclusive size="small" value={shown} onChange={(_, next: "draft" | "published" | null) => next && setView(next)} aria-label="Which version" sx={{ mb: 1.5 }}>
              <ToggleButton value="draft">Draft</ToggleButton>
              <ToggleButton value="published">Published</ToggleButton>
            </ToggleButtonGroup>
          )}
          {shown === "draft" && draft ? (
            <Alert severity={section.status === "published" ? "success" : "info"} sx={{ mb: 2 }}>
              {section.status === "published" ? "This draft is what sellers see." : published ? "Draft, not published yet. Sellers still see the earlier published version." : "Draft, not published yet. Sellers can't see it."} {isMedia ? "Saved" : "Written"} by {draft.generatedBy || "an admin"} on {when(draft.generatedAt)}.
            </Alert>
          ) : (
            published && <Alert severity="success" sx={{ mb: 2 }}>This is what sellers see. Published{published.publishedBy ? ` by ${published.publishedBy}` : ""} on {when(published.publishedAt)}.{draft && section.status === "draft" ? " A newer draft is waiting: switch to Draft to read it and publish it." : ""}</Alert>
          )}
          {/* An admin always sees the sources of a draft, to check it against them; sellers see them only when the section says so. */}
          <JourneyBlocks blocks={preview.blocks} sources={preview.sources} showSources={shown === "draft" ? true : (published?.showSources ?? true)} idPrefix={`admin-${section.sectionId}-${shown}`} />
          {shown === "draft" && !section.showSources && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>Sellers won&apos;t see these sources: they are switched off in the settings of this section.</Typography>}
          {preview.sources.some((s) => s.summarized) && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>Written from summaries of {preview.sources.filter((s) => s.summarized).map((s) => s.title).join(", ")}: the full text was too long to be read with the other contents.</Typography>}
          {preview.sources.some((s) => s.truncated) && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>Only the first part of {preview.sources.filter((s) => s.truncated).map((s) => s.title).join(", ")} was used: it is long.</Typography>}
        </Box>
      )}

      {dialog === "settings" && <JourneySectionDialog heading="Section settings" submitLabel="Save" kindLocked initial={{ title: section.title, format: section.format, prompt: section.prompt, showSources: section.showSources }} onSubmit={saveSettings} onClose={() => setDialog(null)} />}
      {dialog === "contents" && <JourneyContentsDialog sectionTitle={section.title} current={section.contents} onSubmit={saveContents} onClose={() => setDialog(null)} />}
      {dialog === "change" && (
        <JourneyPromptDialog title="Change the draft" text="Say what to change. The AI revises the current draft as you ask, using only the linked contents. If you don't like the result, Undo brings the earlier draft back." onSubmit={async (prompt) => { const failed = await start(prompt, true); if (!failed) setDialog((now) => (now === "change" ? null : now)); return failed; }} onClose={() => setDialog(null)} />
      )}
      {dialog === "edit" && draft && draft.blocks[0] && openedOn !== null && <JourneyBlockEditorDialog block={draft.blocks[0]} sources={draft.sources} onSubmit={saveEdit} onClose={() => setDialog(null)} />}
      {dialog === "size" && <JourneySizeDialog section={section} onWrite={() => void goOnFromSize()} onNotice={onNotice} onClose={() => setDialog(null)} />}
      {dialog === "media" && <JourneyMediaDialog sectionTitle={section.title} initial={mediaItems} onSubmit={saveMediaContents} onClose={() => setDialog(null)} />}
      {dialog === "same" && (
        <ConfirmDialog open onClose={() => setDialog(null)}>
          <DialogTitle>Write it again?</DialogTitle>
          <DialogContent>
            <DialogContentText>Nothing has changed since the last draft: the same contents, format and instruction. Writing again uses AI and gives almost the same section. To get something different, change the instruction or use “Change the draft”.</DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDialog(null)}>Cancel</Button>
            <Button variant="contained" onClick={() => { setDialog(null); void start(section.prompt || undefined, false, true).then((failed) => failed && setFailure(failed)); }}>Write it again anyway</Button>
          </DialogActions>
        </ConfirmDialog>
      )}
      {dialog === "delete" && <ConfirmDelete title="Delete this section?" text={`“${section.title}” will be deleted, with what was written for it. The contents it was written from are not deleted. This can't be undone.`} problem={deleteProblem} busy={remove.isPending} onConfirm={() => void confirmDelete()} onCancel={() => setDialog(null)} />}
    </Box>
  );
}
