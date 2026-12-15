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
import { Link } from "react-router";
import { Alert, Box, Button, Checkbox, Chip, InputAdornment, Skeleton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from "@wso2/oxygen-ui";
import { ArrowDownUpIcon, PlusIcon, SearchIcon } from "@wso2/oxygen-ui-icons-react";
import { useRoutes } from "../api/useFlightDeckPages";
import { flightDeckPagePath } from "../flightDeckPaths";
import type { FlightDeckRoute } from "../api/flightDeckTypes";
import ConfirmDelete from "./ConfirmDelete";
import { HomeUsageNote } from "./HomeUsage";
import { useHomeUsage } from "./useHomeUsage";
import PageDialog from "./PageDialog";
import { childrenUnder, HOME_ROUTE_ID, pageRows, searchPageRows, type PageRow } from "./pageAdmin";
import MovePagesDialog from "./MovePagesDialog";
import ReorderDialog from "./ReorderDialog";
import { pageOrderPayload } from "./reorder";
import { serverReason } from "./serverReason";
import { useDeletePage, useUpdatePage } from "./useStructureAdmin";

type Notify = (message: string, severity: "success" | "error") => void;

export default function PagesAdminTab({ onMessage }: { onMessage: Notify }) {
  const routes = useRoutes();
  const update = useUpdatePage();
  const remove = useDeletePage();
  const [dialog, setDialog] = useState<{ mode: "add"; parentId: number } | { mode: "edit"; row: PageRow } | null>(null);
  const [deleting, setDeleting] = useState<PageRow | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [moving, setMoving] = useState<PageRow[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Pages with a request still going. Kept by id, so one finishing never frees another that is still waiting.
  const [busyIds, setBusyIds] = useState<ReadonlySet<number>>(() => new Set<number>());
  const setBusy = (id: number, on: boolean) => setBusyIds((ids) => { const next = new Set(ids); if (on) next.add(id); else next.delete(id); return next; });
  // The pages being put in order: those that share one parent (Home, for the main pages of the menu).
  const [ordering, setOrdering] = useState<{ title: string; text: string; pages: FlightDeckRoute[] } | null>(null);
  const [search, setSearch] = useState("");
  const rows = pageRows(routes.data);
  const shownRows = searchPageRows(rows, search);
  const selectedRows = rows.filter((r) => selected.has(r.route.routeId));
  const toggle = (id: number) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const toggleHidden = async (row: PageRow) => {
    const visible = row.route.isRouteVisible === true;
    const id = row.route.routeId;
    setBusy(id, true);
    try {
      await update.mutateAsync({ routeId: row.route.routeId, payload: { isRouteVisible: !visible } });
      onMessage(visible ? "Page hidden, with the pages directly under it. People can't open them from the menu." : "Page shown again, with the pages directly under it.", "success");
    } catch (error) {
      onMessage(serverReason(error, "Couldn't change it. Try again."), "error");
    } finally {
      setBusy(id, false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setProblem(null);
    const id = deleting.route.routeId;
    setBusy(id, true);
    try {
      await remove.mutateAsync({ routeId: id });
      onMessage("Page deleted.", "success");
      setDeleting(null);
    } catch (error) {
      setProblem(serverReason(error, "Couldn't delete it. Try again."));
    } finally {
      setBusy(id, false);
    }
  };

  // The page's place in the latest list, so a page added under it after the dialog opened is counted, and a page that is gone can't be deleted.
  const deletingNow = deleting ? rows.find((r) => r.route.routeId === deleting.route.routeId) : undefined;
  const deletingGone = Boolean(deleting) && Boolean(routes.data) && !deletingNow;
  const target = deletingNow ?? deleting;
  const homeUsage = useHomeUsage(deleting && !deletingGone ? { kind: "routeId", id: deleting.route.routeId } : null);
  const deleteText = target
    ? deletingGone
      ? `“${target.route.menuItem}” is not there any more, so there is nothing to delete.`
      : `“${target.route.menuItem}” will be deleted${target.descendants > 0 ? `, with the ${target.descendants} ${target.descendants === 1 ? "page" : "pages"} under it,` : ""} and every section and content on ${target.descendants > 0 ? "them" : "it"}. This can't be undone.`
    : "";

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 2, gap: 2, flexWrap: "wrap" }}>
        <Typography variant="body2" color="text.secondary">The pages of Flight Deck&apos;s menu, and the pages inside them.</Typography>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
          <Button disabled={selectedRows.length === 0} onClick={() => setMoving(selectedRows)}>{`Move selected (${selectedRows.length})`}</Button>
          <Button startIcon={<ArrowDownUpIcon size={16} />} disabled={childrenUnder(routes.data, HOME_ROUTE_ID).length < 2} onClick={() => setOrdering({ title: "Reorder the menu", text: "Drag the pages into the order the menu shows them.", pages: childrenUnder(routes.data, HOME_ROUTE_ID) })}>Reorder pages</Button>
          <Button variant="contained" startIcon={<PlusIcon size={16} />} onClick={() => setDialog({ mode: "add", parentId: HOME_ROUTE_ID })}>Add page</Button>
        </Stack>
      </Stack>
      <TextField
        size="small"
        placeholder="Search pages by name or address"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        sx={{ mb: 2, width: { xs: "100%", sm: 380 } }}
        slotProps={{ htmlInput: { "aria-label": "Search the pages" }, input: { startAdornment: <InputAdornment position="start"><SearchIcon size={16} /></InputAdornment> } }}
      />

      {routes.isError && !routes.data ? (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void routes.refetch()}>Retry</Button>}>Couldn&apos;t load the pages.</Alert>
      ) : !routes.data ? (
        <Box aria-busy="true" aria-label="Loading the pages">{[0, 1, 2, 3].map((k) => <Skeleton key={k} variant="rectangular" height={48} sx={{ mb: 1, borderRadius: "12px" }} />)}</Box>
      ) : (
        <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: "14px" }}>
          <Table size="small" aria-label="Pages">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" />
                <TableCell>Page</TableCell>
                <TableCell>Address</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {shownRows.length === 0 ? (
                <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>{rows.length === 0 ? "There are no pages yet." : "No page matches that."}</Typography></TableCell></TableRow>
              ) : (
                shownRows.map((row) => {
                  const visible = row.route.isRouteVisible === true;
                  const name = row.route.menuItem;
                  const rowBusy = busyIds.has(row.route.routeId);
                  return (
                    <TableRow key={row.route.routeId} hover selected={selected.has(row.route.routeId)}>
                      <TableCell padding="checkbox"><Checkbox size="small" checked={selected.has(row.route.routeId)} onChange={() => toggle(row.route.routeId)} slotProps={{ input: { "aria-label": `Select ${name}` } }} /></TableCell>
                      <TableCell sx={{ pl: 2 + row.depth * 3 }}>
                        <Typography sx={{ fontWeight: row.depth === 0 ? 700 : 500, overflowWrap: "anywhere" }}>{name}</Typography>
                      </TableCell>
                      <TableCell sx={{ overflowWrap: "anywhere" }}><Typography variant="caption" color="text.secondary">{row.route.path}</Typography></TableCell>
                      <TableCell>{visible ? <Chip size="small" color="success" variant="outlined" label="Shown" /> : <Chip size="small" variant="outlined" label="Hidden" />}</TableCell>
                      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                        {(row.route.children ?? []).length > 1 && <Button size="small" onClick={() => setOrdering({ title: `Reorder the pages under ${name}`, text: "Drag the pages into the order they are shown in.", pages: childrenUnder(routes.data, row.route.routeId) })} disabled={rowBusy} aria-label={`Reorder the pages under ${name}`}>Reorder</Button>}
                        <Button component={Link} to={flightDeckPagePath(row.route.path)} target="_blank" rel="noopener noreferrer" size="small" aria-label={`Open ${name} (opens in a new tab)`}>Open</Button>
                        <Button size="small" onClick={() => setDialog({ mode: "add", parentId: row.route.routeId })} disabled={rowBusy} aria-label={`Add a page under ${name}`}>Add page</Button>
                        <Button size="small" onClick={() => setMoving([row])} disabled={rowBusy} aria-label={`Move ${name}`}>Move</Button>
                        <Button size="small" onClick={() => setDialog({ mode: "edit", row })} disabled={rowBusy} aria-label={`Edit ${name}`}>Edit</Button>
                        <Button size="small" onClick={() => void toggleHidden(row)} disabled={rowBusy} aria-label={`${visible ? "Hide" : "Show"} ${name}`}>{visible ? "Hide" : "Show"}</Button>
                        <Button size="small" color="error" onClick={() => { setProblem(null); setDeleting(row); }} disabled={rowBusy} aria-label={`Delete ${name}`}>Delete</Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {dialog && (
        <PageDialog
          key={dialog.mode === "add" ? `add-${dialog.parentId}` : `edit-${dialog.row.route.routeId}`}
          {...dialog}
          tree={routes.data}
          onClose={() => setDialog(null)}
          onDone={(message) => onMessage(message, "success")}
        />
      )}
      {moving && (
        <MovePagesDialog
          key={moving.map((p) => p.route.routeId).join(",")}
          pages={moving}
          tree={routes.data}
          onClose={() => setMoving(null)}
          onDone={(message) => { setSelected(new Set()); onMessage(message, "success"); }}
        />
      )}
      {ordering && (
        <ReorderDialog
          key={ordering.title}
          title={ordering.title}
          text={ordering.text}
          items={[...ordering.pages].sort((a, b) => a.routeOrder - b.routeOrder).map((p) => ({ id: p.routeId, label: p.menuItem, note: p.isRouteVisible === true ? undefined : "Hidden" }))}
          onReorder={(ids, movedId) => update.mutateAsync({ routeId: movedId, payload: pageOrderPayload(ids) })}
          onClose={() => setOrdering(null)}
        />
      )}
      {deleting && <ConfirmDelete title="Delete this page?" text={deleteText} busy={remove.isPending} disabled={deletingGone || homeUsage.isPending} extra={deletingGone ? undefined : <HomeUsageNote usage={homeUsage} />} problem={problem} onConfirm={() => void confirmDelete()} onCancel={() => setDeleting(null)} />}
    </Box>
  );
}
