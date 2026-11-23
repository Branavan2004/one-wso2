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

// Resignation details that admin and Resignation can correct in place, as in
// the People App. The status doesn't change — this is for a departure already
// recorded; Resign is how one is recorded.
//
// The two roles save differently, as the People App's do: admin through
// job-info, with only what changed; Resignation through /resignation (job-info
// refuses them), which takes all three details every time. Both need all
// three, so nothing can be cleared — a leaver always says when and why.

import { useState } from "react";
import { Alert, Box, Button, Stack } from "@wso2/oxygen-ui";
import type { Employee } from "@features/my/api/types";
import ResignationDetails from "@features/my/components/ResignationDetails";
import EditToggle from "@features/my/components/EditToggle";
import type { FieldHistoryRenderer } from "@features/my/components/fieldHistory";
import { CONFIRM_DISCARD } from "@features/my/components/confirmations";
import ConfirmationDialog, { type ConfirmationContent } from "@components/confirmation-dialog/ConfirmationDialog";
import { describeError } from "@api/errors";
import { useNotifications } from "@context/notifications/NotificationsContext";
import { useUpdateJobInfo } from "../api/useUpdateJobInfo";
import { useRecordResignation } from "../api/useRecordResignation";
import ConfirmChangesDialog from "./ConfirmChangesDialog";
import ResignationFields from "./ResignationFields";
import { OTHER_SECTION_EDITING, type SectionLock } from "./sectionLock";
import {
  DATE_ORDER_MESSAGE,
  draftFromRecord,
  normalizeReason,
  problemsToShow,
  resignationChangeRows,
  resignationChanges,
  resignationProblems,
  type ResignationDraft,
} from "./resignation";

export default function EditableResignationDetails({
  employee,
  employeeId,
  canEdit,
  asAdmin,
  fieldHistory,
  locked,
  onEditingChange,
}: {
  employee?: Employee;
  employeeId: string;
  /** Admin or Resignation, on someone else's record. */
  canEdit: boolean;
  /** Admin saves through job-info; Resignation through /resignation. */
  asAdmin: boolean;
  fieldHistory?: FieldHistoryRenderer;
} & SectionLock) {
  const viaJobInfo = useUpdateJobInfo(employeeId);
  const viaResignation = useRecordResignation(employeeId);
  const { showSuccess } = useNotifications();
  const [editing, setEditingState] = useState(false);
  const setEditing = (value: boolean) => {
    setEditingState(value);
    onEditingChange?.(value);
  };
  const [draft, setDraft] = useState<ResignationDraft>(() => draftFromRecord(recordOf(employee)));
  const [tried, setTried] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [discardAsk, setDiscardAsk] = useState<ConfirmationContent | null>(null);
  const saving = viaJobInfo.isPending || viaResignation.isPending;

  if (!canEdit) return <ResignationDetails employee={employee} fieldHistory={fieldHistory} />;

  const before = draftFromRecord(recordOf(employee));
  const changes = resignationChanges(before, draft);
  const isDirty = Object.keys(changes).length > 0;
  const problems = resignationProblems(draft);
  const orderProblem = problems.finalDayOfEmployment === DATE_ORDER_MESSAGE;

  const enterEdit = () => {
    setDraft(before);
    setTried(false);
    setFailure(null);
    setEditing(true);
  };
  const discard = () => {
    setEditing(false);
    setFailure(null);
  };
  const askDiscard = () => {
    if (!isDirty) discard();
    else setDiscardAsk({ ...CONFIRM_DISCARD, confirmAction: discard });
  };
  const save = () => {
    setTried(true);
    if (Object.keys(problems).length === 0) setConfirming(true);
  };
  const update = async () => {
    setFailure(null);
    try {
      if (asAdmin) {
        await viaJobInfo.mutateAsync(changes);
      } else {
        await viaResignation.mutateAsync({
          finalDayInOffice: draft.finalDayInOffice,
          finalDayOfEmployment: draft.finalDayOfEmployment,
          resignationReason: normalizeReason(draft.reason) ?? "",
        });
      }
      setConfirming(false);
      setEditing(false);
      showSuccess("Resignation details updated");
    } catch (err) {
      setConfirming(false);
      setFailure(`Couldn't update the resignation details. ${describeError(err)}`);
    }
  };

  return (
    <>
      <ResignationDetails
        employee={employee}
        fieldHistory={fieldHistory}
        keepWhenEmpty
        action={
          <EditToggle
            editing={editing}
            canEdit={Boolean(employee) && !locked}
            lockedReason={locked ? OTHER_SECTION_EDITING : undefined}
            pending={saving}
            onEnter={enterEdit}
            onCancel={askDiscard}
          />
        }
      >
        {editing ? (
          // Clear of the corner's ✕.
          <Box sx={{ pt: 4 }}>
            <ResignationFields
              layout="row"
              draft={draft}
              onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
              errors={problemsToShow(problems, tried)}
              disabled={saving}
            />
            {failure && (
              <Alert severity="error" sx={{ mt: 2, fontSize: 12.5 }}>
                {failure}
              </Alert>
            )}
            <Stack
              direction="row"
              spacing={1}
              justifyContent="flex-end"
              sx={{ mt: 2.25, pt: 1.75, borderTop: 1, borderColor: "divider" }}
            >
              <Button variant="outlined" size="small" onClick={askDiscard} disabled={saving}>
                Discard changes
              </Button>
              <Button variant="contained" size="small" onClick={save} disabled={!isDirty || saving || orderProblem}>
                Save changes
              </Button>
            </Stack>
          </Box>
        ) : undefined}
      </ResignationDetails>
      <ConfirmChangesDialog
        open={confirming}
        section="Resignation details"
        rows={resignationChangeRows(before, draft)}
        pending={saving}
        onConfirm={() => void update()}
        onClose={() => setConfirming(false)}
      />
      <ConfirmationDialog content={discardAsk} onClose={() => setDiscardAsk(null)} />
    </>
  );
}

function recordOf(employee?: Employee) {
  return {
    finalDayInOffice: employee?.finalDayInOffice ?? null,
    finalDayOfEmployment: employee?.finalDayOfEmployment ?? null,
    resignationReason: employee?.resignationReason ?? null,
  };
}
