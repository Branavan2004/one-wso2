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
import { Alert, Box, Button, Card, Checkbox, FormControlLabel, Stack, Typography } from "@wso2/oxygen-ui";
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
import { useEpfCheck, useWorkEmailHolder } from "../api/useEditorLists";
import ConfirmChangesDialog from "./ConfirmChangesDialog";
import GeneralInfoFields, { type ProbationState } from "./GeneralInfoFields";
import ScheduleChoice from "./ScheduleChoice";
import { APPLY_NOW, isScheduleReady, type ScheduleSelection } from "./schedule";
import { DATE_ORDER_MESSAGE } from "./resignation";
import { useGeneralEditorData } from "./useGeneralEditorData";
import { OTHER_SECTION_EDITING, useEditingState, type SectionLock } from "./sectionLock";
import {
  canSchedule,
  draftFromEmployee,
  generalChangeRows,
  generalChanges,
  generalProblems,
  isBecomingLeaver,
  keptDates,
  queuedChangeNote,
  scheduleConflicts,
  unschedulable,
  withClears,
  type GeneralDraft,
  type GeneralProblems,
  type KeptDateField,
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
  const [editing, setEditing] = useEditingState(onEditingChange);
  const [draft, setDraft] = useState<GeneralDraft>(before);
  const [probation, setProbation] = useState<ProbationState>({ added: false, internshipMonths: 0 });
  const [lookupEmail, setLookupEmail] = useState("");
  const [tried, setTried] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [schedule, setSchedule] = useState<ScheduleSelection>(APPLY_NOW);
  const [failure, setFailure] = useState<string | null>(null);
  const [discardAsk, setDiscardAsk] = useState<ConfirmationContent | null>(null);
  const [checking, setChecking] = useState(false);
  const [clears, setClears] = useState<KeptDateField[]>([]);

  const data = useGeneralEditorData(employee, draft, lookupEmail, editing);
  const pending = useScheduledChanges(employeeId, editing);
  const update = useUpdateJobInfo(employeeId);
  const scheduleChange = useScheduleChange(employeeId);
  const epfTaken = useEpfCheck();
  const workEmailHolder = useWorkEmailHolder();
  const { showSuccess } = useNotifications();

  // A relocation link that can't be sent — the start date moved before it,
  // or the work email changed — is dropped rather than sent and refused.
  const current = data.staleLink ? { ...draft, continuousServiceRecord: null } : draft;

  const edits = generalChanges(before, current);
  const isDirty = Object.keys(edits).length > 0;
  // Saved dates a type change kept although the new type doesn't use them;
  // the confirmation offers to clear each one the backend can clear.
  const kept = keptDates(before, current, data.nameOfEmploymentType);
  const changes = withClears(
    edits,
    clears.filter((field) => kept.some((k) => k.field === field && k.clearable)),
  );
  const problems = generalProblems(before, current, data.context);
  const shown: GeneralProblems = tried
    ? problems
    : problems.finalDayOfEmployment === DATE_ORDER_MESSAGE
      ? { finalDayOfEmployment: DATE_ORDER_MESSAGE }
      : {};
  const schedulable = canSchedule(changes);
  const saving = update.isPending || scheduleChange.isPending || checking;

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
    setClears([]);
    setConfirming(true);
  };

  // Asks before anything is sent; a refusal, or a check that fails, sends nothing.
  const refused = async (what: string, ask: () => Promise<string | null>): Promise<boolean> => {
    setChecking(true);
    try {
      const reason = await ask();
      if (reason) {
        setConfirming(false);
        setFailure(reason);
      }
      return reason !== null;
    } catch (err) {
      setConfirming(false);
      setFailure(`Couldn't check the ${what}, so nothing was saved. ${describeError(err)}`);
      return true;
    } finally {
      setChecking(false);
    }
  };

  const confirm = async () => {
    setFailure(null);
    const later = schedulable && schedule.mode === "later";
    const { epf, workEmail } = changes;
    // The backend checks an EPF applied now, but not one held for later.
    const epfRefusal = async (value: string) =>
      (await epfTaken(value)) ? `EPF ${value} already belongs to another employee.` : null;
    if (epf && (await refused("EPF", () => epfRefusal(epf)))) return;
    // Nor a work email held for later, which would fail only on its date.
    const emailRefusal = async (value: string) => {
      const holder = await workEmailHolder(value, employeeId);
      return holder
        ? `Work email ${value} is already in use by ${holder.firstName} ${holder.lastName} (${holder.employeeId}).`
        : null;
    };
    if (later && workEmail && (await refused("work email", () => emailRefusal(workEmail)))) return;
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
  const conflicts = scheduleConflicts(changes, pending.data ?? []);
  // Applied now, a queued change to the same field is skipped on its date.
  const nowNote = schedulable ? null : queuedChangeNote(conflicts, "now");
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
        {kept.length > 0 && (
          <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: "divider" }}>
            <Typography
              sx={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary" }}
            >
              Kept on the record
            </Typography>
            {kept.map((k) =>
              k.clearable ? (
                <FormControlLabel
                  key={k.field}
                  sx={{ display: "flex" }}
                  control={
                    <Checkbox
                      size="small"
                      checked={clears.includes(k.field)}
                      disabled={saving}
                      onChange={(e) =>
                        setClears((c) => (e.target.checked ? [...c, k.field] : c.filter((f) => f !== k.field)))
                      }
                    />
                  }
                  label={
                    <Typography sx={{ fontSize: 14 }}>{`Clear the ${k.label} (${formatProfileDate(k.date)})`}</Typography>
                  }
                />
              ) : (
                <Typography key={k.field} sx={{ fontSize: 13.5, mt: 0.75 }}>
                  {`The ${k.label} (${formatProfileDate(k.date)}) stays on the record.`}
                </Typography>
              ),
            )}
          </Box>
        )}
        {schedulable ? (
          <ScheduleChoice
            value={schedule}
            onChange={setSchedule}
            conflicts={conflicts}
            disabled={saving}
          />
        ) : (
          <>
            {blockers.length > 0 && (
              <Typography sx={{ fontSize: 12.5, mt: 2, color: "text.secondary" }}>
                {`This applies now — ${blockers.join(", ")} can't be scheduled for a later date.`}
              </Typography>
            )}
            {nowNote && (
              <Typography sx={{ fontSize: 12.5, mt: 1.5, color: "warning.main", fontWeight: 500 }}>
                {nowNote}
              </Typography>
            )}
          </>
        )}
      </ConfirmChangesDialog>
      <ConfirmationDialog content={discardAsk} onClose={() => setDiscardAsk(null)} />
    </Card>
  );
}
