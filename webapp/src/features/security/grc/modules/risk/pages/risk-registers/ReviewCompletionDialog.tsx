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

import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@wso2/oxygen-ui";
import type { JSX } from "react";
import { useAuthApiClient } from "@features/security/grc/shim/useAuthApiClient";
import { completeQuarterlyReview, previewQuarterlyReview } from "../../api/riskApi";
import type { QuarterlyReviewCompleted, QuarterlyReviewPreview } from "../../api/riskApi";
import { dialogPaperSx } from "../cardStyles";
import { quarterName } from "./reviewCompletion";
import type { ReviewTarget } from "./reviewCompletion";

interface ReviewCompletionDialogProps {
  open: boolean;
  target: ReviewTarget | null;
  onClose: () => void;
  // Called once the review has been sent.
  onCompleted: (result: QuarterlyReviewCompleted, target: ReviewTarget) => void;
  // Called when the quarter's state changed under the user (someone else
  // completed it first), so the button behind the dialog can refresh.
  onStale: () => void;
}

// Confirms before anything is sent: completing a review emails a report to many
// people and cannot be undone or resent, so the dialog says exactly who and how
// many before it asks.
export default function ReviewCompletionDialog({
  open,
  target,
  onClose,
  onCompleted,
  onStale,
}: ReviewCompletionDialogProps): JSX.Element {
  const authFetch = useAuthApiClient();
  const [preview, setPreview] = useState<QuarterlyReviewPreview | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");
  // Set once the server says the quarter is already completed (409). Sending
  // again can only get the same answer, so confirmation stays off. A 502 does
  // not set it: the email-service may have refused (nothing recorded, retrying
  // is right) or never answered (recorded, retrying gets a 409), and the status
  // alone can't tell which. The state is reloaded after every failure instead.
  const [conflict, setConflict] = useState(false);

  const registerId = target?.registerId;
  const year = target?.quarter.year;
  const quarter = target?.quarter.quarter;

  // Load the counts each time the dialog opens for a target. A response that
  // lands after the dialog closed or changed target belongs to something else.
  useEffect(() => {
    if (!open || registerId === undefined || year === undefined || quarter === undefined) return;
    let cancelled = false;
    setPreview(null);
    setPreviewError("");
    setApiError("");
    setConflict(false);
    previewQuarterlyReview(authFetch, registerId, year, quarter)
      .then((p) => {
        if (!cancelled) setPreview(p);
      })
      .catch((e: unknown) => {
        // An empty message (HTTP/2 has no status text) must still show an error.
        if (!cancelled) setPreviewError((e instanceof Error && e.message) || "Could not load the review summary.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, registerId, year, quarter, authFetch]);

  if (!target) return <></>;
  const name = quarterName(target.quarter);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    setApiError("");
    try {
      const result = await completeQuarterlyReview(authFetch, target.registerId, target.quarter.year, target.quarter.quarter);
      onCompleted(result, target);
    } catch (e: unknown) {
      setApiError((e instanceof Error && e.message) || "The review could not be completed.");
      // 409: somebody else completed it first. Sending again can only fail.
      if ((e as { status?: number }).status === 409) setConflict(true);
      // Whatever the failure, the server may have recorded the quarter anyway (a
      // 502 with no answer from the email-service keeps the claim; a dropped
      // connection can hide a success), so the button behind must reload.
      onStale();
    } finally {
      setSubmitting(false);
    }
  };

  const nothingToReport = preview !== null && preview.reassessed_count === 0;
  const emailOff = preview !== null && !preview.email_enabled;
  const noRecipients = preview !== null && !nothingToReport && preview.recipient_count === 0;

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth PaperProps={{ sx: dialogPaperSx }}>
      <DialogTitle>
        <Typography component="span" variant="h6" fontWeight={700} display="block">
          Complete the {name} risk review for {target.registerName}?
        </Typography>
      </DialogTitle>
      <DialogContent>
        {apiError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {apiError}
          </Alert>
        )}
        {previewError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {previewError}
          </Alert>
        )}
        {!preview && !previewError && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 1 }}>
            <CircularProgress size={18} />
            <Typography variant="body2" color="text.secondary">
              Checking what will be sent…
            </Typography>
          </Box>
        )}
        {emailOff && (
          <Alert severity="error" sx={{ mb: 2 }}>
            Email notifications are switched off in this environment, so the review can&apos;t be sent and can&apos;t be
            completed here.
          </Alert>
        )}
        {noRecipients && (
          <Alert severity="error" sx={{ mb: 2 }}>
            There is nobody to email this review to, so it can&apos;t be completed.
          </Alert>
        )}
        {preview && !nothingToReport && !noRecipients && (
          <Box sx={{ display: "grid", gap: 1.5 }}>
            <Typography variant="body1">
              <strong>{preview.reassessed_count}</strong> {preview.reassessed_count === 1 ? "risk was" : "risks were"} reassessed in {name}.
            </Typography>
            <Typography variant="body1">
              The report will be emailed to <strong>{preview.recipient_count}</strong>{" "}
              {preview.recipient_count === 1 ? "person" : "people"}: Risk Assigners, Risk Owners, Management Approvers and
              Compliance Admins.
            </Typography>
            <Alert severity="warning">This can&apos;t be undone, and the email can&apos;t be resent.</Alert>
          </Box>
        )}
        {nothingToReport && (
          <Alert severity="info">No risks were reassessed in {name}, so there is nothing to report.</Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={() => void handleConfirm()}
          disabled={submitting || !preview || nothingToReport || noRecipients || emailOff || conflict}
          startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : undefined}
        >
          {submitting ? "Sending…" : "Yes, send"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
