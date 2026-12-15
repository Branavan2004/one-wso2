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
import { Alert, Box, Button, Chip, Skeleton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@wso2/oxygen-ui";
import { ArrowDownUpIcon, PlusIcon } from "@wso2/oxygen-ui-icons-react";
import { usePageDetails, usePageSections, useRoutes } from "../api/useFlightDeckPages";
import type { FlightDeckSection } from "../api/flightDeckTypes";
import ConfirmDelete from "./ConfirmDelete";
import { HomeUsageNote } from "./HomeUsage";
import { useHomeUsage } from "./useHomeUsage";
import PageDrill from "./PageDrill";
import SectionContentsOrder from "./SectionContentsOrder";
import SectionDialog from "./SectionDialog";
import { chainTo } from "./drillView";
import { sectionTypeName } from "./sectionAdmin";
import { serverReason } from "./serverReason";
import ReorderDialog from "./ReorderDialog";
import { contentOrderPayload, sectionOrderPayload } from "./reorder";
import { useUpdateContent } from "./useAdminContent";
import { useDeleteSection, useUpdateSection } from "./useStructureAdmin";

type Notify = (message: string, severity: "success" | "error") => void;

export default function SectionsAdminTab({ onMessage }: { onMessage: Notify }) {
  const routes = useRoutes();
  const [path, setPath] = useState("");
  const page = path ? chainTo(routes.data, path)?.slice(-1)[0] : undefined;
  const sections = usePageSections(page ? page.path : null);
  const remove = useDeleteSection();
  const updateSection = useUpdateSection();
  const updateContent = useUpdateContent();
  const details = usePageDetails(page ? page.path : null);
  const links = details.data?.routeContents ?? [];
  const [ordering, setOrdering] = useState<"sections" | "links" | FlightDeckSection | null>(null);
  const [editing, setEditing] = useState<FlightDeckSection | "new" | null>(null);
  const [deleting, setDeleting] = useState<FlightDeckSection | null>(null);
  const homeUsage = useHomeUsage(deleting ? { kind: "sectionId", id: deleting.sectionId } : null);
  const [problem, setProblem] = useState<string | null>(null);

  const confirmDelete = async () => {
    if (!deleting) return;
    setProblem(null);
    try {
      await remove.mutateAsync({ sectionId: deleting.sectionId });
      onMessage("Section deleted.", "success");
      setDeleting(null);
    } catch (error) {
      setProblem(serverReason(error, "Couldn't delete it. Try again."));
    }
  };

  let body: React.ReactNode;
  if (routes.isError && !routes.data) {
    body = <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void routes.refetch()}>Retry</Button>}>Couldn&apos;t load the pages.</Alert>;
  } else if (routes.isPending) {
    body = <Box aria-busy="true" aria-label="Loading the pages"><Skeleton variant="rectangular" height={48} sx={{ borderRadius: "12px" }} /></Box>;
  } else if (!page) {
    body = <Typography color="text.secondary" sx={{ py: 3 }}>{path ? "That page is no longer there." : "Choose a page to manage its sections."}</Typography>;
  } else if (sections.isError && !sections.data) {
    body = <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void sections.refetch()}>Retry</Button>}>Couldn&apos;t load this page&apos;s sections.</Alert>;
  } else if (!sections.data) {
    body = <Box aria-busy="true" aria-label="Loading the sections">{[0, 1, 2].map((k) => <Skeleton key={k} variant="rectangular" height={48} sx={{ mb: 1, borderRadius: "12px" }} />)}</Box>;
  } else {
    body = (
      <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: "14px" }}>
        <Table size="small" aria-label="Sections">
          <TableHead>
            <TableRow>
              <TableCell>Section</TableCell>
              <TableCell>Kind</TableCell>
              <TableCell>Leads to</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sections.data.length === 0 ? (
              <TableRow><TableCell colSpan={4}><Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>This page has no sections yet.</Typography></TableCell></TableRow>
            ) : (
              sections.data.map((s) => {
                const title = s.title?.trim() || "(No title)";
                return (
                  <TableRow key={s.sectionId} hover>
                    <TableCell sx={{ maxWidth: 360 }}>
                      <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{title}</Typography>
                      {s.description && <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{s.description}</Typography>}
                    </TableCell>
                    <TableCell><Chip size="small" variant="outlined" label={sectionTypeName(s.sectionType)} /></TableCell>
                    <TableCell sx={{ maxWidth: 260, overflowWrap: "anywhere" }}><Typography variant="caption" color="text.secondary">{s.redirectUrl || "—"}</Typography></TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      {s.sectionType !== "image" && <Button size="small" onClick={() => setOrdering(s)} aria-label={`Reorder the contents of ${title}`}>Reorder contents</Button>}
                      <Button size="small" onClick={() => setEditing(s)} aria-label={`Edit ${title}`}>Edit</Button>
                      <Button size="small" color="error" onClick={() => { setProblem(null); setDeleting(s); }} aria-label={`Delete ${title}`}>Delete</Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>
    );
  }

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: "flex-start", justifyContent: "space-between", mb: 2, gap: 2, flexWrap: "wrap" }}>
        <PageDrill tree={routes.data} value={path} onChange={setPath} />
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
          <Button startIcon={<ArrowDownUpIcon size={16} />} disabled={!page || (sections.data?.length ?? 0) < 2} onClick={() => setOrdering("sections")}>Reorder sections</Button>
          <Button startIcon={<ArrowDownUpIcon size={16} />} disabled={!page || links.length < 2} onClick={() => setOrdering("links")}>Reorder links</Button>
          <Button variant="contained" startIcon={<PlusIcon size={16} />} disabled={!page} onClick={() => setEditing("new")}>Add section</Button>
        </Stack>
      </Stack>
      {body}
      {editing !== null && page && (
        <SectionDialog
          key={editing === "new" ? "new" : editing.sectionId}
          section={editing === "new" ? null : editing}
          routeId={page.routeId}
          pageName={page.menuItem}
          onClose={() => setEditing(null)}
          onDone={(message) => onMessage(message, "success")}
        />
      )}
      {ordering === "sections" && sections.data && (
        <ReorderDialog
          title="Reorder the sections"
          text="Drag the sections into the order the page shows them."
          items={sections.data.map((s) => ({ id: s.sectionId, label: s.title?.trim() || "(No title)", note: sectionTypeName(s.sectionType) }))}
          onReorder={(ids, movedId) => updateSection.mutateAsync({ sectionId: movedId, payload: sectionOrderPayload(ids) })}
          onClose={() => setOrdering(null)}
        />
      )}
      {ordering === "links" && page && (
        <ReorderDialog
          title="Reorder the links on this page"
          text="Drag the links and files attached to the page into the order they are shown in."
          items={links.map((c) => ({ id: c.contentId, label: c.description?.trim() || "(No title)" }))}
          onReorder={(ids, movedId) => updateContent.mutateAsync({ contentId: movedId, payload: contentOrderPayload(ids, { routeId: page.routeId }) })}
          onClose={() => setOrdering(null)}
        />
      )}
      {ordering !== null && typeof ordering === "object" && <SectionContentsOrder key={ordering.sectionId} section={ordering} onClose={() => setOrdering(null)} />}
      {deleting && <ConfirmDelete title="Delete this section?" text={`“${deleting.title?.trim() || "(No title)"}” will be deleted, with every content in it. This can't be undone.`} busy={remove.isPending} disabled={homeUsage.isPending} extra={<HomeUsageNote usage={homeUsage} />} problem={problem} onConfirm={() => void confirmDelete()} onCancel={() => setDeleting(null)} />}
    </Box>
  );
}
