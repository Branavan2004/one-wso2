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

import { useEffect, useRef, useState } from "react";
import { Box, Button, Chip, Drawer, IconButton, Skeleton, Stack, Tooltip, Typography } from "@wso2/oxygen-ui";
import {
  ChevronRightIcon,
  ExternalLinkIcon,
  FileIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  GraduationCapIcon,
  HeartIcon,
  LinkIcon,
  MessageSquareIcon,
  PlayCircleIcon,
  PresentationIcon,
  XIcon,
  type LucideIcon,
} from "@wso2/oxygen-ui-icons-react";
import { useContentActions, useOpenContent } from "../api/useContentActions";
import type { ContentSurface } from "../api/useFlightDeckHome";
import { useBlockedFrames } from "../api/useLinkCheck";
import { RELATED_LIMIT, useRelatedContents } from "../api/useFlightDeckHome";
import type { FlightDeckContent } from "../api/flightDeckTypes";
import { useFlightDeckAdminGate } from "../admin/useFlightDeckAdminGate";
import ContentButtons from "./ContentButtons";
import ItemAdminBox from "./ItemAdminBox";
import ContentViewer from "./ContentViewer";
import NoteHtml from "./NoteHtml";
import { CommentCount, LikeCount } from "./EngagementCounts";
import { isBlankNote } from "../util/richText";
import { viewerPlanOf } from "../util/viewerPlan";
import { formatFlightDeckDate, openTargetOf, sourceLabelOf, typeLabelOf } from "../util/contentLook";

const TYPE_ICON: Record<string, LucideIcon> = {
  Video: PlayCircleIcon,
  Deck: PresentationIcon,
  Sheet: FileSpreadsheetIcon,
  PDF: FileIcon,
  Doc: FileTextIcon,
  Page: FileTextIcon,
  Course: GraduationCapIcon,
};

function TypeIcon({ item, size }: { item: FlightDeckContent; size: number }) {
  const Glyph = TYPE_ICON[typeLabelOf(item)] ?? LinkIcon;
  return <Glyph size={size} aria-hidden />;
}

function kindLine(c: FlightDeckContent): string {
  const type = typeLabelOf(c);
  const source = sourceLabelOf(c);
  return type === source ? type : `${type} · ${source}`;
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: "baseline" }}>
      <Typography variant="body2" color="text.secondary" sx={{ width: 110, flexShrink: 0 }}>{label}</Typography>
      <Typography variant="body2" component="div" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>{children}</Typography>
    </Stack>
  );
}

export default function ItemPanel({ item, onClose, onSelect, onProblem, surface }: { item: FlightDeckContent | null; onClose: () => void; onSelect: (item: FlightDeckContent) => void; onProblem: (message: string) => void; /** The screen it is shown on, kept in the activity log with each open. */ surface?: ContentSurface }) {
  const openLink = useOpenContent(surface);
  const { toggleLike } = useContentActions(onProblem);
  const related = useRelatedContents(item);
  const blocked = useBlockedFrames();
  const [viewing, setViewing] = useState<FlightDeckContent | null>(null);
  // The heart answers at once; the panel holds the item as it was opened, so it keeps its own answer until closed.
  const [overrides, setOverrides] = useState<Record<number, { liked: boolean; likes: number }>>({});
  // A session runs from opening the panel to closing it. What was answered in one is forgotten when it ends, and an answer that
  // comes back after it ended is dropped, so opening the item again shows what the lists hold.
  const [session, setSession] = useState(0);
  const sessionNow = useRef(0);
  useEffect(() => {
    sessionNow.current = session;
  }, [session]);
  if (item === null && Object.keys(overrides).length > 0) {
    setOverrides({});
    setSession((n) => n + 1);
  }
  const isAdmin = useFlightDeckAdminGate(true).isAdmin;
  // Once an admin deletes the item, its actions stop being offered: it no longer exists. Kept by id, so a delete that finishes late
  // marks only its own item.
  const [deletedIds, setDeletedIds] = useState<ReadonlySet<number>>(() => new Set<number>());
  const deleted = item !== null && deletedIds.has(item.contentId);

  const shown = item && overrides[item.contentId] ? { ...item, status: overrides[item.contentId].liked, likesCount: overrides[item.contentId].likes } : item;
  const others = (related.data ?? []).filter((c) => c.contentId !== item?.contentId).slice(0, RELATED_LIMIT);
  const target = shown ? openTargetOf(shown) : null;
  const verified = shown ? formatFlightDeckDate(shown.lastVerifiedOn) : null;
  const added = shown ? formatFlightDeckDate(shown.createdOn) : null;

  const openIt = () => {
    if (!shown) return;
    const plan = viewerPlanOf(shown, blocked.data ?? []);
    if (plan.kind === "tab") openLink(shown);
    else setViewing(shown);
  };

  const like = async () => {
    if (!shown) return;
    const liked = !shown.status;
    const next = { liked, likes: Math.max(0, shown.likesCount + (liked ? 1 : -1)) };
    const before = { liked: Boolean(shown.status), likes: shown.likesCount };
    const started = sessionNow.current;
    setOverrides((o) => ({ ...o, [shown.contentId]: next }));
    const done = await toggleLike(shown, liked);
    if (!done && sessionNow.current === started) setOverrides((o) => ({ ...o, [shown.contentId]: before }));
  };

  return (
    <Drawer anchor="right" open={Boolean(item)} onClose={onClose} slotProps={{ paper: { sx: { width: { xs: "100%", sm: 440 }, p: 0 } } }}>
      {shown && (
        <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
          <Box sx={{ p: 2.5, pb: 2, background: "linear-gradient(160deg, color-mix(in srgb, var(--fd-accent) 18%, transparent) 0%, color-mix(in srgb, var(--fd-accent) 4%, transparent) 70%)" }}>
            <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <Box sx={{ width: 48, height: 48, borderRadius: "14px", display: "grid", placeItems: "center", color: "primary.contrastText", bgcolor: "primary.main" }}>
                <TypeIcon item={shown} size={24} />
              </Box>
              <IconButton size="small" onClick={onClose} aria-label="Close"><XIcon size={18} /></IconButton>
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>{kindLine(shown)}</Typography>
            <Typography component="h2" sx={{ fontSize: 20, fontWeight: 700, lineHeight: 1.25, overflowWrap: "anywhere" }}>{shown.description}</Typography>
            {(shown.tags ?? []).some((t) => t.trim()) && (
              <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap", mt: 1.25 }}>
                {(shown.tags ?? []).map((t) => t.trim()).filter(Boolean).map((t) => <Chip key={t} size="small" variant="outlined" label={t} />)}
              </Stack>
            )}
          </Box>

          <Box sx={{ p: 2.5, flex: 1, overflowY: "auto" }}>
            {!isBlankNote(shown.customContentTheme?.note?.htmlContent) ? <Box sx={{ mb: 2 }}><NoteHtml html={shown.customContentTheme?.note?.htmlContent ?? ""} /></Box> : shown.note?.trim() && <Typography variant="body2" sx={{ mb: 2, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{shown.note.trim()}</Typography>}
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mb: 2 }}>
              <Button variant="contained" disabled={!target || deleted} endIcon={<ExternalLinkIcon size={15} />} onClick={openIt}>Open</Button>
              {/* A Home card's saved copy has no real counts or like state, so it shows none rather than wrong ones. */}
              {!shown.countsUnknown && !deleted && (
                <>
                  <Tooltip title={shown.status ? "Unlike" : "Like"}>
                    <IconButton size="small" aria-label={shown.status ? `Unlike ${shown.description}` : `Like ${shown.description}`} aria-pressed={Boolean(shown.status)} onClick={() => void like()} sx={{ color: shown.status ? "error.main" : "text.secondary" }}>
                      <HeartIcon size={18} fill={shown.status ? "currentColor" : "none"} />
                    </IconButton>
                  </Tooltip>
                  <LikeCount item={shown} fontSize={14} />
                  <CommentCount item={shown} fontSize={14} />
                </>
              )}
            </Stack>

            {!deleted && <ContentButtons contentId={shown.contentId} />}

            {((verified && !isAdmin) || added) && (
              <Stack spacing={1} sx={{ mb: 2.5 }}>
                {verified && !isAdmin && <Detail label="Last verified">{verified}</Detail>}
                {added && <Detail label="Added">{added}</Detail>}
              </Stack>
            )}

            {isAdmin && <ItemAdminBox key={shown.contentId} item={shown} onDeleted={() => setDeletedIds((ids) => new Set(ids).add(shown.contentId))} onLateNotice={(text, severity) => { if (severity === "error") onProblem(text); }} />}

            {!deleted && ((related.isPending && related.fetchStatus !== "idle") || others.length > 0) ? (
              <Box sx={{ borderTop: 1, borderColor: "divider", pt: 2 }}>
                <Typography component="h3" sx={{ fontSize: 17, fontWeight: 700, mb: 1 }}>More from this section</Typography>
                {related.isPending ? (
                  <Box aria-busy="true" aria-label="Loading more from this section">{[0, 1, 2].map((k) => <Skeleton key={k} variant="rounded" height={52} sx={{ mb: 1 }} />)}</Box>
                ) : (
                  others.map((c) => {
                    return (
                      <Box key={c.contentId} component="button" onClick={() => onSelect(c)} aria-label={`Show ${c.description}`} sx={{ display: "flex", alignItems: "center", gap: 1.5, width: "100%", p: 1.25, border: 0, borderBottom: 1, borderColor: "divider", bgcolor: "transparent", color: "text.primary", font: "inherit", textAlign: "left", cursor: "pointer", "&:hover": { bgcolor: "action.hover" } }}>
                        <Box sx={{ width: 40, height: 40, flexShrink: 0, borderRadius: "10px", display: "grid", placeItems: "center", color: "primary.main", bgcolor: "action.hover" }}><TypeIcon item={c} size={20} /></Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 600, fontSize: 14.5, overflowWrap: "anywhere" }}>{c.description}</Typography>
                          <Typography variant="caption" color="text.secondary">{typeLabelOf(c)}{formatFlightDeckDate(c.lastVerifiedOn ?? c.createdOn) ? ` · ${formatFlightDeckDate(c.lastVerifiedOn ?? c.createdOn)}` : ""}</Typography>
                        </Box>
                        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1.5, color: "text.secondary", fontSize: 13 }}>
                          <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.4 }}><HeartIcon size={14} />{c.likesCount}</Box>
                          <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.4 }}><MessageSquareIcon size={14} />{c.commentCount}</Box>
                        </Box>
                        <ChevronRightIcon size={16} aria-hidden />
                      </Box>
                    );
                  })
                )}
              </Box>
            ) : null}
          </Box>
        </Box>
      )}
      {viewing && (() => {
        const plan = viewerPlanOf(viewing, blocked.data ?? []);
        return plan.kind === "tab" ? null : <ContentViewer key={viewing.contentId} item={viewing} plan={plan} onClose={() => setViewing(null)} surface={surface} />;
      })()}
    </Drawer>
  );
}
