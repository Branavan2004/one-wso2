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
import { useEffect, useId, useRef, useState, type JSX } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import type { RewardsApprovalClaim } from "@features/rewards/api/rewardsTypes";
import { useRejectClaim } from "../api/useDecisionMutations";
import { employeeLabel } from "../util/approvalsView";
import {
  MAX_REASON,
  checkReason,
  decisionMessageFor,
  isReasonRefusal,
  isStaleDecision,
  reasonLength,
} from "../util/decisionRules";

interface RejectDialogProps {
  /** The claim to reject, as the approver opened it: its `version` is what the rejection is checked against. */
  readonly claim: RewardsApprovalClaim;
  /** Called when the dialog should go: Cancel, a click outside, Escape, or a finished request. */
  readonly onClose: () => void;
  /** Called, just before `onClose`, when the claim was rejected: the hook has put the rejected claim in the cache. */
  readonly onRejected: () => void;
  /** Called, just before `onClose`, when the claim was decided, withdrawn or changed first, with Rewards' wording. */
  readonly onConflict: (message: string) => void;
}

/**
 * "Reject RW-0012?": the question, and the reason the employee will see, that stand between a waiting claim and
 * its rejection. It is mounted only while it is asked, so each ask starts clean. The reason is checked before
 * anything is sent. While the request is in flight Reject reads "Rejecting…" and is disabled, and nothing can close
 * the dialog: Cancel is disabled, and Escape and a click outside are ignored. That is kept in a ref set the moment
 * Reject is pressed, not read from the render: a second press or a click outside that comes before the dialog has
 * drawn the first one reads a render in which nothing is pending yet.
 *
 * A rejection that went through closes it, after `onRejected`: the hook has already put the rejected claim in the
 * cache, so the drawer behind it shows it. So does a claim that is not what the approver opened (decided first,
 * withdrawn, changed, or no longer theirs): the hook has already marked the claim stale and read it again, so the
 * drawer shows what it is now, and `onConflict` hands the drawer the message to keep on screen. A reason the backend
 * refuses goes on the field; any other failure stays here, in the dialog, with Reject ready to try again.
 */
export default function RejectDialog({ claim, onClose, onRejected, onConflict }: RejectDialogProps): JSX.Element {
  const titleId = useId();
  const reject = useRejectClaim(claim.claimNo);
  const pending = reject.isPending;
  const [reason, setReason] = useState("");
  // Once Reject has been pressed, the reason is checked as it is typed, not only on the next press.
  const [attempted, setAttempted] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  // True from the press that sends the request until it settles.
  const inFlight = useRef(false);

  const refused = reject.isError && isReasonRefusal(reject.error) ? decisionMessageFor(reject.error) : undefined;
  const failed =
    reject.isError && !isReasonRefusal(reject.error) && !isStaleDecision(reject.error)
      ? decisionMessageFor(reject.error)
      : undefined;
  const problem = (attempted ? checkReason(reason) : undefined) ?? refused;

  // A reason the backend refused is read from the field, so the reader is taken to it.
  useEffect(() => {
    if (refused) fieldRef.current?.focus();
  }, [refused]);

  // Cancel, Escape and a click outside all end here, so none of them can close the dialog on a request in flight.
  const close = () => {
    if (!inFlight.current) onClose();
  };

  const confirm = () => {
    if (inFlight.current) return;
    setAttempted(true);
    if (checkReason(reason)) {
      fieldRef.current?.focus();
      return;
    }
    inFlight.current = true;
    reject.mutate(
      { version: claim.version, reason: reason.trim() },
      {
        onSuccess: () => {
          onRejected();
          onClose();
        },
        onError: (err) => {
          if (!isStaleDecision(err)) return;
          onConflict(decisionMessageFor(err));
          onClose();
        },
        onSettled: () => {
          inFlight.current = false;
        },
      },
    );
  };

  return (
    <Dialog
      open
      onClose={close}
      maxWidth="xs"
      fullWidth
      aria-labelledby={titleId}
      slotProps={{ paper: { sx: dialogPaperSx } }}
    >
      <DialogTitle id={titleId} component="h2">
        Reject {claim.claimNo}?
      </DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <Typography variant="body2" color="text.secondary">
          {employeeLabel(claim.employee)} sees your reason and can send a new claim. Rejections are final: this
          can&apos;t be undone here.
        </Typography>
        <TextField
          label="Reason"
          required
          multiline
          minRows={3}
          fullWidth
          autoFocus
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (reject.isError) reject.reset();
          }}
          error={Boolean(problem)}
          inputRef={fieldRef}
          // Read-only, not disabled, while it is sent, so it keeps its place and the reason stays on screen.
          slotProps={{ htmlInput: { readOnly: pending } }}
          helperText={
            <Box component="span" sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
              <span>{problem}</span>
              <Box component="span" sx={{ ml: "auto" }}>{`${reasonLength(reason)} / ${MAX_REASON}`}</Box>
            </Box>
          }
        />
        {failed ? <Alert severity="error">{failed}</Alert> : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} disabled={pending}>
          Cancel
        </Button>
        <Button variant="contained" color="error" onClick={confirm} disabled={pending}>
          {pending ? "Rejecting…" : "Reject"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
