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
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  InputAdornment,
  Pagination,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@wso2/oxygen-ui";
import { PlusIcon, SearchIcon } from "@wso2/oxygen-ui-icons-react";
import { useDebouncedValue } from "@hooks/useDebouncedValue";
import { useRoutes } from "../api/useFlightDeckPages";
import type { AdminContentRow } from "../api/flightDeckTypes";
import { formatFlightDeckDate, formatFlightDeckDay, openTargetOf } from "../util/contentLook";
import ButtonsDialog from "./ButtonsDialog";
import ContentEditorDialog from "./ContentEditorDialog";
import { typeName } from "./contentForm";
import { serverReason } from "./serverReason";
import PageDrill from "./PageDrill";
import { verificationOf } from "./verification";
import { HomeUsageNote } from "./HomeUsage";
import { useHomeUsage } from "./useHomeUsage";
import { ADMIN_PAGE_SIZE, useAdminContents, useDeleteContent, useSetMustRead, useUpdateContent, type AdminContentQuery } from "./useAdminContent";

type Status = AdminContentQuery["status"];

/** Widths of the action slots, in pixels, left to right: Verify, Must-read, Buttons, Edit, Open, Retire, Delete. Each fits its longest label ("Not a must-read", "Restore"). */
const ACTION_SLOTS = [60, 124, 70, 50, 54, 64, 62];

function ActionSlot({ children }: { children: React.ReactNode }) {
  return <Box sx={{ display: "flex", justifyContent: "center", "& .MuiButton-root": { minWidth: 0, px: 0.75, whiteSpace: "nowrap" } }}>{children}</Box>;
}

export default function AdminLibraryTab({ onMessage }: { onMessage: (message: string, severity: "success" | "error") => void }) {
  const [searchText, setSearchText] = useState("");
  const [status, setStatus] = useState<Status>("");
  const [area, setArea] = useState("");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<AdminContentRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminContentRow | null>(null);
  const homeUsage = useHomeUsage(deleting ? { kind: "contentId", id: deleting.contentId } : null);
  const [buttonsFor, setButtonsFor] = useState<AdminContentRow | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [now] = useState(() => Date.now());

  const search = useDebouncedValue(searchText.trim(), 300);
  const routes = useRoutes();
  const update = useUpdateContent();
  const remove = useDeleteContent();
  const setMustRead = useSetMustRead();

  const list = useAdminContents({ search, status, area, page }, true);
  const data = list.data;
  // A page past the end (the last item of the last page was deleted) becomes the last page. The page only ever moves back
  // here, so totals read from different cached pages can't send it to and fro.
  const lastPage = data ? Math.max(0, Math.ceil(data.total / ADMIN_PAGE_SIZE) - 1) : page;
  if (data && page > lastPage) setPage(lastPage);
  const shownPage = Math.min(page, lastPage);

  const refilter = (next: () => void) => {
    next();
    setPage(0);
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / ADMIN_PAGE_SIZE)) : 1;
  const first = data && data.total > 0 ? shownPage * ADMIN_PAGE_SIZE + 1 : 0;
  const last = data ? Math.min(data.total, (shownPage + 1) * ADMIN_PAGE_SIZE) : 0;

  const toggleVisible = async (row: AdminContentRow) => {
    setBusyId(row.contentId);
    try {
      await update.mutateAsync({ contentId: row.contentId, payload: { isVisible: !row.isVisible } });
      onMessage(row.isVisible ? "Retired. People no longer see it, but it stays here." : "Restored. People see it again.", "success");
    } catch (error) {
      onMessage(serverReason(error, "Couldn't change it. Try again."), "error");
    } finally {
      setBusyId(null);
    }
  };

  const markVerified = async (row: AdminContentRow) => {
    setBusyId(row.contentId);
    try {
      await update.mutateAsync({ contentId: row.contentId, payload: { verifyContent: true } });
      onMessage("Marked as verified.", "success");
    } catch (error) {
      onMessage(serverReason(error, "Couldn't mark it as verified. Try again."), "error");
    } finally {
      setBusyId(null);
    }
  };

  const toggleMustRead = async (row: AdminContentRow) => {
    const mark = !row.mustReadSince;
    setBusyId(row.contentId);
    try {
      await setMustRead.mutateAsync({ contentId: row.contentId, mark });
      onMessage(mark ? "Marked as a must-read. It shows on Home." : "Taken off the must-reads.", "success");
    } catch (error) {
      onMessage(serverReason(error, mark ? "Couldn't mark it as a must-read. Try again." : "Couldn't take it off the must-reads. Try again."), "error");
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusyId(deleting.contentId);
    try {
      await remove.mutateAsync({ contentId: deleting.contentId });
      onMessage("Deleted. It is gone for good.", "success");
      setDeleting(null);
    } catch (error) {
      onMessage(serverReason(error, "Couldn't delete it. Try again."), "error");
    } finally {
      setBusyId(null);
    }
  };

  const open = (row: AdminContentRow) => {
    const url = openTargetOf({ contentLink: row.contentLink ?? "" });
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <Box>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1.5, mb: 2.5 }}>
        <TextField
          size="small"
          placeholder="Search titles, tags or owners"
          value={searchText}
          onChange={(e) => refilter(() => setSearchText(e.target.value.slice(0, 100)))}
          sx={{ minWidth: 280 }}
          slotProps={{ htmlInput: { "aria-label": "Search the contents" }, input: { startAdornment: <InputAdornment position="start"><SearchIcon size={16} /></InputAdornment> } }}
        />
        <PageDrill tree={routes.data} value={area} onChange={(path) => refilter(() => setArea(path))} />
        <ToggleButtonGroup exclusive size="small" value={status} aria-label="Status" onChange={(_, v: Status | null) => v !== null && refilter(() => setStatus(v))}>
          <ToggleButton value="">All{data ? ` (${data.published + data.hidden})` : ""}</ToggleButton>
          <ToggleButton value="review">To verify{data ? ` (${data.toReview})` : ""}</ToggleButton>
          <ToggleButton value="mustread">Must-reads{data ? ` (${data.mustReads})` : ""}</ToggleButton>
          <ToggleButton value="hidden">Retired{data ? ` (${data.hidden})` : ""}</ToggleButton>
        </ToggleButtonGroup>
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" startIcon={<PlusIcon size={16} />} onClick={() => setEditing("new")}>Add content</Button>
      </Stack>

      {list.isError && !data ? (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void list.refetch()}>Retry</Button>}>Couldn&apos;t load the contents.</Alert>
      ) : !data ? (
        <Box aria-busy="true" aria-label="Loading the contents">{[0, 1, 2, 3, 4].map((k) => <Skeleton key={k} variant="rectangular" height={56} sx={{ mb: 1, borderRadius: "12px" }} />)}</Box>
      ) : (
        <>
          {list.isError && <Alert severity="warning" sx={{ mb: 1.5 }} action={<Button color="inherit" size="small" onClick={() => void list.refetch()}>Retry</Button>}>Couldn&apos;t refresh the list, so this may be out of date.</Alert>}
          <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: "14px", opacity: list.isPlaceholderData ? 0.6 : 1, transition: "opacity 150ms ease" }}>
            <Table size="small" aria-label="Contents">
              <TableHead>
                <TableRow>
                  <TableCell>Item</TableCell>
                  <TableCell>Where</TableCell>
                  <TableCell>Owner</TableCell>
                  <TableCell>Verified</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.items.length === 0 ? (
                  <TableRow><TableCell colSpan={6}><Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>{status === "review" && !search && !area ? "Nothing needs verifying. Everything was verified in the last 30 days." : status === "mustread" && !search && !area ? "Nothing is marked as a must-read yet." : search || area || status ? "Nothing matches these filters." : "There is no content yet."}</Typography></TableCell></TableRow>
                ) : (
                  data.items.map((row) => {
                    const where = [row.pageName, row.sectionTitle].filter(Boolean).join(" › ");
                    const verification = verificationOf(row.lastVerifiedOn, now);
                    const added = formatFlightDeckDate(row.createdOn);
                    const title = row.description?.trim() || "(No title)";
                    const rowBusy = busyId === row.contentId;
                    return (
                      <TableRow key={row.contentId} hover>
                        <TableCell sx={{ maxWidth: 320 }}>
                          <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{title}{row.mustReadSince && <Chip size="small" color="warning" variant="outlined" label="Must-read" sx={{ ml: 1, verticalAlign: "middle" }} />}</Typography>
                          <Typography variant="caption" color="text.secondary">{typeName(row.contentType, row.contentSubtype)}{added ? ` · added ${added}` : ""}</Typography>
                        </TableCell>
                        <TableCell sx={{ maxWidth: 240, overflowWrap: "anywhere" }}>{where || <Typography component="span" variant="body2" color="text.secondary">Not on a page</Typography>}</TableCell>
                        <TableCell sx={{ overflowWrap: "anywhere" }}>{row.createdBy || "—"}</TableCell>
                        <TableCell>
                          <Chip size="small" variant="outlined" color={!row.isVisible ? "default" : verification.kind === "fresh" ? "success" : "error"} label={verification.kind === "fresh" ? "Verified" : verification.kind === "overdue" ? "Overdue" : "Never verified"} />
                          {verification.kind !== "never" && (
                            <>
                              <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>{formatFlightDeckDay(verification.verifiedOn)}{row.lastVerifiedBy ? ` by ${row.lastVerifiedBy}` : ""}</Typography>
                              <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>{verification.kind === "overdue" ? "Was due" : "Due"} {formatFlightDeckDay(verification.dueOn)}</Typography>
                            </>
                          )}
                        </TableCell>
                        <TableCell>{row.isVisible ? <Chip size="small" color="success" variant="outlined" label="Published" /> : <Chip size="small" variant="outlined" label="Retired" />}</TableCell>
                        <TableCell align="right" sx={{ width: ACTION_SLOTS.reduce((n, w) => n + w, 0) + 16 }}>
                          <Box sx={{ display: "grid", gridTemplateColumns: ACTION_SLOTS.map((w) => `${w}px`).join(" "), justifyContent: "end", alignItems: "center" }}>
                            <ActionSlot>{row.isVisible && verification.kind !== "fresh" && <Button size="small" onClick={() => void markVerified(row)} disabled={rowBusy} aria-label={`Mark ${title} as verified`}>Verify</Button>}</ActionSlot>
                            <ActionSlot>{(row.isVisible || row.mustReadSince) && <Button size="small" onClick={() => void toggleMustRead(row)} disabled={rowBusy} aria-label={row.mustReadSince ? `Take ${title} off the must-reads` : `Mark ${title} as a must-read`}>{row.mustReadSince ? "Not a must-read" : "Must-read"}</Button>}</ActionSlot>
                            <ActionSlot>{row.contentType !== "route_content" && <Button size="small" onClick={() => setButtonsFor(row)} disabled={rowBusy} aria-label={`Buttons for ${title}`}>Buttons</Button>}</ActionSlot>
                            <ActionSlot><Button size="small" onClick={() => setEditing(row)} disabled={rowBusy} aria-label={`Edit ${title}`}>Edit</Button></ActionSlot>
                            <ActionSlot><Button size="small" onClick={() => open(row)} disabled={!openTargetOf({ contentLink: row.contentLink ?? "" })} aria-label={`Open ${title}`}>Open</Button></ActionSlot>
                            <ActionSlot><Button size="small" onClick={() => void toggleVisible(row)} disabled={rowBusy} aria-label={`${row.isVisible ? "Retire" : "Restore"} ${title}`}>{row.isVisible ? "Retire" : "Restore"}</Button></ActionSlot>
                            <ActionSlot><Button size="small" color="error" onClick={() => setDeleting(row)} disabled={rowBusy} aria-label={`Delete ${title}`}>Delete</Button></ActionSlot>
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mt: 2, flexWrap: "wrap", gap: 1 }}>
            <Typography variant="body2" color="text.secondary">{data.total === 0 ? "No contents" : `Showing ${first}–${last} of ${data.total}`}</Typography>
            {pages > 1 && <Pagination count={pages} page={shownPage + 1} onChange={(_, p) => setPage(p - 1)} shape="rounded" />}
          </Stack>
        </>
      )}

      {editing !== null && (
        <ContentEditorDialog
          key={editing === "new" ? "new" : editing.contentId}
          row={editing === "new" ? null : editing}
          open
          onClose={() => setEditing(null)}
          onDone={(message) => onMessage(message, "success")}
        />
      )}

      {buttonsFor && <ButtonsDialog key={buttonsFor.contentId} contentId={buttonsFor.contentId} title={buttonsFor.description?.trim() || "(No title)"} onClose={() => setButtonsFor(null)} onDone={(message) => onMessage(message, "success")} />}

      <Dialog open={deleting !== null} onClose={() => (remove.isPending ? undefined : setDeleting(null))}>
        <DialogTitle>Delete this content?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            “{deleting?.description?.trim() || "(No title)"}” will be deleted and never shown again, in the Library, search or any list. Retiring it instead keeps it here, ready to restore.
          </DialogContentText>
          {deleting && <HomeUsageNote usage={homeUsage} />}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)} disabled={remove.isPending}>Cancel</Button>
          <Button color="error" variant="contained" onClick={() => void confirmDelete()} disabled={remove.isPending || homeUsage.isPending}>{remove.isPending ? "Deleting…" : "Delete"}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
