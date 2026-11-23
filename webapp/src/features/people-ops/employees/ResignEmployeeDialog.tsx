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

// Record that an active employee is leaving — the People App's Resign dialog.
//
// All three details are required, and the final day of employment can't be
// before the last day in office; what's missing is said once Resign is
// pressed, and the order problem as soon as both dates are in. The backend
// makes the employee a Marked leaver.

import { useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from "@wso2/oxygen-ui";
import { describeError } from "@api/errors";
import { useNotifications } from "@context/notifications/NotificationsContext";
import { useRecordResignation } from "../api/useRecordResignation";
import ResignationReasonField from "./ResignationReasonField";
import { DATE_ORDER_MESSAGE, normalizeReason, resignationProblems, type ResignationDraft } from "./resignation";

const EMPTY: ResignationDraft = { finalDayInOffice: "", finalDayOfEmployment: "", reason: "" };
// Without a max, Chrome's date box takes a six-digit year, so typing a date
// runs on into "202612-…".
const LATEST_DATE = "9999-12-31";

export default function ResignEmployeeDialog({
  open,
  employeeId,
  employeeName,
  onClose,
}: {
  open: boolean;
  employeeId: string;
  employeeName: string;
  onClose: () => void;
}) {
  const record = useRecordResignation(employeeId);
  const { showSuccess } = useNotifications();
  const [draft, setDraft] = useState<ResignationDraft>(EMPTY);
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const saving = record.isPending;

  const problems = resignationProblems(draft);
  const orderProblem = problems.finalDayOfEmployment === DATE_ORDER_MESSAGE;
  // Missing details wait for a Resign press; the date order shows at once.
  const shown = (key: keyof ResignationDraft) =>
    tried || (key === "finalDayOfEmployment" && orderProblem) ? problems[key] : undefined;

  const set = (patch: Partial<ResignationDraft>) => setDraft((prev) => ({ ...prev, ...patch }));

  const close = () => {
    if (saving) return;
    setDraft(EMPTY);
    setTried(false);
    setFailure(null);
    onClose();
  };

  const submit = async () => {
    setTried(true);
    if (Object.keys(problems).length > 0) return;
    setFailure(null);
    try {
      await record.mutateAsync({
        finalDayInOffice: draft.finalDayInOffice,
        finalDayOfEmployment: draft.finalDayOfEmployment,
        resignationReason: normalizeReason(draft.reason) ?? "",
      });
      showSuccess(`Resignation recorded. ${employeeName} is now a marked leaver.`);
      setDraft(EMPTY);
      setTried(false);
      onClose();
    } catch (err) {
      setFailure(`Couldn't record the resignation. ${describeError(err)}`);
    }
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 600 }}>Resign employee</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" sx={{ fontSize: 14, mb: 2.5 }}>
          {`Recording these details marks ${employeeName} as a leaver.`}
        </Typography>
        {failure && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {failure}
          </Alert>
        )}
        <Stack spacing={2}>
          <TextField
            type="date"
            size="small"
            label="Last day in office *"
            value={draft.finalDayInOffice}
            onChange={(e) => set({ finalDayInOffice: e.target.value })}
            error={Boolean(shown("finalDayInOffice"))}
            helperText={shown("finalDayInOffice")}
            disabled={saving}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: LATEST_DATE } }}
          />
          <TextField
            type="date"
            size="small"
            label="Final day of employment *"
            value={draft.finalDayOfEmployment}
            onChange={(e) => set({ finalDayOfEmployment: e.target.value })}
            error={Boolean(shown("finalDayOfEmployment"))}
            helperText={shown("finalDayOfEmployment")}
            disabled={saving}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: { min: draft.finalDayInOffice || undefined, max: LATEST_DATE },
            }}
          />
          <ResignationReasonField
            value={draft.reason}
            onChange={(reason) => set({ reason })}
            error={shown("reason")}
            disabled={saving}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button color="inherit" onClick={close} disabled={saving}>
          Cancel
        </Button>
        <Button variant="contained" color="error" onClick={() => void submit()} disabled={saving || orderProblem}>
          {saving ? "Saving…" : "Resign"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
