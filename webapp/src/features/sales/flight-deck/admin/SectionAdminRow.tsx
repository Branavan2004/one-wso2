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
import { Box, Button } from "@wso2/oxygen-ui";
import { useBalancedRow } from "../util/useBalancedRow";
import { adminDangerPillSx, adminPillSx } from "./adminLook";
import { ArrowDownUpIcon, PencilIcon, PlusIcon, Trash2Icon } from "@wso2/oxygen-ui-icons-react";
import type { FlightDeckSection } from "../api/flightDeckTypes";
import ConfirmDelete from "./ConfirmDelete";
import ContentEditorDialog from "./ContentEditorDialog";
import { HomeUsageNote } from "./HomeUsage";
import SectionContentsOrder from "./SectionContentsOrder";
import SectionDialog from "./SectionDialog";
import { serverReason } from "./serverReason";
import { useHomeUsage } from "./useHomeUsage";
import { useDeleteSection } from "./useStructureAdmin";

export interface SectionAdmin {
  /** The page the section is on. */
  routeId: number;
  pageName: string;
  onNotice: (message: string, severity: "success" | "error") => void;
}

/** What an admin can do to one section from the page: add a content to it, edit it, delete it. */
export default function SectionAdminRow({ section, admin }: { section: FlightDeckSection; admin: SectionAdmin }) {
  const { attach: rowRef, sx: rowSx } = useBalancedRow(section.sectionType !== "image" ? 4 : 2, 150, 220, 8, "center");
  const [dialog, setDialog] = useState<"content" | "order" | "edit" | "delete" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const remove = useDeleteSection();
  const homeUsage = useHomeUsage(dialog === "delete" ? { kind: "sectionId", id: section.sectionId } : null);
  const title = section.title?.trim() || "(No title)";
  const done = (message: string) => admin.onNotice(message, "success");

  const confirmDelete = async () => {
    setProblem(null);
    try {
      await remove.mutateAsync({ sectionId: section.sectionId });
      done("Section deleted.");
      setDialog(null);
    } catch (error) {
      setProblem(serverReason(error, "Couldn't delete it. Try again."));
    }
  };

  return (
    <Box ref={rowRef} sx={{ mb: 2.5, ...rowSx }} data-testid="section-admin-row">
      {section.sectionType !== "image" && <Button size="small" variant="outlined" sx={adminPillSx} startIcon={<PlusIcon size={14} aria-hidden />} onClick={() => setDialog("content")} aria-label={`Add content to ${title}`}>Add content</Button>}
      {section.sectionType !== "image" && <Button size="small" variant="outlined" sx={adminPillSx} startIcon={<ArrowDownUpIcon size={14} aria-hidden />} onClick={() => setDialog("order")} aria-label={`Reorder the contents of ${title}`}>Reorder contents</Button>}
      <Button size="small" variant="outlined" sx={adminPillSx} startIcon={<PencilIcon size={14} aria-hidden />} onClick={() => setDialog("edit")} aria-label={`Edit the section ${title}`}>Edit section</Button>
      <Button size="small" variant="outlined" sx={adminDangerPillSx} startIcon={<Trash2Icon size={14} aria-hidden />} onClick={() => { setProblem(null); setDialog("delete"); }} aria-label={`Delete the section ${title}`}>Delete section</Button>
      {dialog === "content" && <ContentEditorDialog row={null} open fixedSection={{ id: section.sectionId, label: title }} onClose={() => setDialog(null)} onDone={done} />}
      {dialog === "order" && <SectionContentsOrder key={section.sectionId} section={section} onClose={() => setDialog(null)} />}
      {dialog === "edit" && <SectionDialog section={section} routeId={admin.routeId} pageName={admin.pageName} onClose={() => setDialog(null)} onDone={done} />}
      {dialog === "delete" && (
        <ConfirmDelete title="Delete this section?" text={`“${title}” will be deleted, with every content in it. This can't be undone.`} busy={remove.isPending} disabled={homeUsage.isPending} extra={<HomeUsageNote usage={homeUsage} />} problem={problem} onConfirm={() => void confirmDelete()} onCancel={() => setDialog(null)} />
      )}
    </Box>
  );
}
