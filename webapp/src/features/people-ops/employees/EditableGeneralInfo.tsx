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

// General information that an admin can change in place, as in the People
// App: Edit, change what's needed, Save, confirm what's about to change — and
// apply it now or on a later date. Admin only (PATCH job-info and scheduling
// are admin's), never on their own record.

import { useMemo, useState } from "react";
import { Alert, Box, Button, Card, Stack, Typography } from "@wso2/oxygen-ui";
import type { Employee } from "@features/my/api/types";
import GeneralInfo from "@features/my/components/GeneralInfo";
import EditToggle from "@features/my/components/EditToggle";
import type { FieldHistoryRenderer } from "@features/my/components/fieldHistory";
import { CONFIRM_DISCARD } from "@features/my/components/confirmations";
import { formatProfileDate } from "@features/my/api/derive";
import ConfirmationDialog, { type ConfirmationContent } from "@components/confirmation-dialog/ConfirmationDialog";
import { describeError } from "@api/errors";
import { useNotifications } from "@context/notifications/NotificationsContext";
import { useUpdateJobInfo } from "../api/useUpdateJobInfo";
import { useScheduleChange } from "../api/useScheduleChange";
import { useScheduledChanges } from "../api/useScheduledChanges";
import { useEpfCheck } from "../api/useEditorLists";
import ConfirmChangesDialog from "./ConfirmChangesDialog";
import GeneralInfoFields, { type ProbationState } from "./GeneralInfoFields";
import ScheduleChoice from "./ScheduleChoice";
import { APPLY_NOW, isScheduleReady, type ScheduleSelection } from "./schedule";
import { DATE_ORDER_MESSAGE } from "./resignation";
import { useGeneralEditorData } from "./useGeneralEditorData";
import { OTHER_SECTION_EDITING, type SectionLock } from "./sectionLock";
import {
  canSchedule,
  draftFromEmployee,
  generalChangeRows,
  generalChanges,
  generalProblems,
  isBecomingLeaver,
  scheduleConflicts,
  unschedulable,
  type GeneralDraft,
  type GeneralProblems,
} from "./generalInfo";

export default function EditableGeneralInfo({
  employee,
  isLoading,
  employeeId,
  canEdit,
  fieldHistory,
  locked,
  onEditingChange,
}: {
  employee?: Employee;
  isLoading?: boolean;
  employeeId: string;
  /** Admin, on someone else's record. */
  canEdit: boolean;
  fieldHistory?: FieldHistoryRenderer;
} & SectionLock) {
  if (!canEdit || !employee) return <GeneralInfo employee={employee} isLoading={isLoading} fieldHistory={fieldHistory} />;
  return (
    <Editor
      employee={employee}
      employeeId={employeeId}
      fieldHistory={fieldHistory}
      locked={locked}
      onEditingChange={onEditingChange}
    />
  );
}

function Editor({
  employee,
  employeeId,
  fieldHistory,
  locked,
  onEditingChange,
}: {
  employee: Employee;
  employeeId: string;
  fieldHistory?: FieldHistoryRenderer;
} & SectionLock) {
  const before = useMemo(() => draftFromEmployee(employee), [employee]);
  const [editing, setEditingState] = useState(false);
  const [draft, setDraft] = useState<GeneralDraft>(before);
  const [probation, setProbation] = useState<ProbationState>({ added: false, internshipMonths: 0 });
  const [lookupEmail, setLookupEmail] = useState("");
  const [tried, setTried] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [schedule, setSchedule] = useState<ScheduleSelection>(APPLY_NOW);
  const [failure, setFailure] = useState<string | null>(null);
  const [discardAsk, setDiscardAsk] = useState<ConfirmationContent | null>(null);
  const [checkingEpf, setCheckingEpf] = useState(false);

  const data = useGeneralEditorData(employee, draft, lookupEmail, editing);
  const pending = useScheduledChanges(employeeId, editing);
  const update = useUpdateJobInfo(employeeId);
  const scheduleChange = useScheduleChange(employeeId);
  const epfTaken = useEpfCheck();
  const { showSuccess } = useNotifications();

  const setEditing = (value: boolean) => {
    setEditingState(value);
    onEditingChange?.(value);
  };

  // A relocation link the earlier employments no longer allow — the start
  // date moved before it — is dropped rather than sent and refused.
  const staleLink =
    data.priorEmploymentsSettled &&
    draft.continuousServiceRecord != null &&
    !data.priorEmployments.some((r) => r.id === draft.continuousServiceRecord);
  const current = staleLink ? { ...draft, continuousServiceRecord: null } : draft;

  const changes = generalChanges(before, current);
  const isDirty = Object.keys(changes).length > 0;
  const problems = generalProblems(before, current, data.context);
  const shown: GeneralProblems = tried
    ? problems
    : problems.finalDayOfEmployment === DATE_ORDER_MESSAGE
      ? { finalDayOfEmployment: DATE_ORDER_MESSAGE }
      : {};
  const schedulable = canSchedule(changes);
  const saving = update.isPending || scheduleChange.isPending || checkingEpf;

  const enterEdit = () => {
    setDraft(before);
    setProbation({ added: Boolean(before.probationEndDate), internshipMonths: 0 });
    setLookupEmail(before.workEmail);
    setTried(false);
    setFailure(null);
    setEditing(true);
  };
  const discard = () => {
    setFailure(null);
    setEditing(false);
  };
  const askDiscard = () => {
    if (!isDirty) discard();
    else setDiscardAsk({ ...CONFIRM_DISCARD, confirmAction: discard });
  };
  const save = () => {
    setTried(true);
    if (Object.keys(problems).length > 0) return;
    setSchedule(APPLY_NOW);
    setConfirming(true);
  };

  const confirm = async () => {
    setFailure(null);
    // The backend checks an EPF applied now, but not one held for later.
    if (changes.epf) {
      setCheckingEpf(true);
      try {
        if (await epfTaken(changes.epf)) {
          setConfirming(false);
          setFailure(`EPF ${changes.epf} already belongs to another employee.`);
          return;
        }
      } catch (err) {
        setConfirming(false);
        setFailure(`Couldn't check the EPF, so nothing was saved. ${describeError(err)}`);
        return;
      } finally {
        setCheckingEpf(false);
      }
    }
    const later = schedulable && schedule.mode === "later";
    try {
      if (later) {
        await scheduleChange.mutateAsync({ effectiveDate: schedule.effectiveDate, changes });
        showSuccess(`Change scheduled for ${formatProfileDate(schedule.effectiveDate)}.`);
      } else {
        await update.mutateAsync(changes);
        showSuccess("General information updated");
      }
      setConfirming(false);
      setEditing(false);
    } catch (err) {
      setConfirming(false);
      setFailure(`${later ? "Couldn't schedule the change." : "Couldn't update the general information."} ${describeError(err)}`);
    }
  };

  const toggle = (
    <EditToggle
      editing={editing}
      canEdit={!locked}
      lockedReason={locked ? OTHER_SECTION_EDITING : undefined}
      pending={saving}
      onEnter={enterEdit}
      onCancel={askDiscard}
    />
  );

  if (!editing) return <GeneralInfo employee={employee} fieldHistory={fieldHistory} action={toggle} />;

  const blockers = unschedulable(changes);
  return (
    <Card variant="outlined" sx={{ p: 2, position: "relative" }}>
      <Box sx={{ position: "absolute", top: 8, right: 8, zIndex: 1 }}>{toggle}</Box>
      {/* Clear of the corner's ✕. */}
      <Box sx={{ pt: 4 }}>
        {data.isError && (
          <Alert severity="warning" sx={{ mb: 2, fontSize: 12.5 }}>
            Some of the lists to choose from couldn&apos;t be loaded, so a few fields may be missing options.
          </Alert>
        )}
        <GeneralInfoFields
          employeeId={employee.employeeId}
          before={before}
          draft={current}
          onChange={setDraft}
          probation={probation}
          onProbationChange={setProbation}
          onEmailSettled={setLookupEmail}
          errors={shown}
          data={data}
          becomingLeaver={isBecomingLeaver(before, current)}
          disabled={saving}
        />
      </Box>
      {failure && (
        <Alert severity="error" sx={{ mt: 2, fontSize: 12.5 }}>
          {failure}
        </Alert>
      )}
      <Stack direction="row" spacing={1} justifyContent="flex-end" sx={{ mt: 2.25, pt: 1.75, borderTop: 1, borderColor: "divider" }}>
        <Button variant="outlined" size="small" onClick={askDiscard} disabled={saving}>
          Discard changes
        </Button>
        <Button variant="contained" size="small" onClick={save} disabled={!isDirty || saving}>
          Save changes
        </Button>
      </Stack>
      <ConfirmChangesDialog
        open={confirming}
        section="General information"
        rows={generalChangeRows(employee, before, changes, data.names)}
        pending={saving}
        confirmDisabled={schedulable && !isScheduleReady(schedule)}
        onConfirm={() => void confirm()}
        onClose={() => setConfirming(false)}
      >
        {schedulable ? (
          <ScheduleChoice
            value={schedule}
            onChange={setSchedule}
            conflicts={scheduleConflicts(changes, pending.data ?? [])}
            disabled={saving}
          />
        ) : (
          blockers.length > 0 && (
            <Typography sx={{ fontSize: 12.5, mt: 2, color: "text.secondary" }}>
              {`This applies now — ${blockers.join(", ")} can't be scheduled for a later date.`}
            </Typography>
          )
        )}
      </ConfirmChangesDialog>
      <ConfirmationDialog content={discardAsk} onClose={() => setDiscardAsk(null)} />
    </Card>
  );
}
