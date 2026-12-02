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

import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Typography,
} from "@wso2/oxygen-ui";
import type { IsacBulkRun } from "../api/isacTypes";
import { isacErrorMessage } from "../lib/isacError";

/** ISAC enriches at most this many leads per bulk run. */
export const MAX_BULK = 200;

export function ConfirmBulkEnrichDialog({
  open,
  count,
  starting,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  count: number;
  starting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const running = Math.min(count, MAX_BULK);
  return (
    <Dialog open={open} onClose={starting ? undefined : onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>
        Enrich {running.toLocaleString()} lead{running === 1 ? "" : "s"}?
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary">
          Found values are written to <strong>empty fields only</strong>; existing values are never
          overwritten. Opted-out leads are skipped. This calls Apollo and ZoomInfo and may use provider
          credits.
          {count > MAX_BULK ? ` Only the first ${MAX_BULK} of the ${count} selected will run.` : ""}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={starting}>
          Cancel
        </Button>
        <Button variant="contained" onClick={onConfirm} disabled={starting}>
          {starting ? "Starting…" : "Run enrichment"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function headline(status: string, applied: number, total: number): string {
  if (status === "running") return "Enriching…";
  if (status === "done") return `Bulk run complete: ${applied} of ${total} enriched`;
  if (status === "failed") return "Bulk run failed";
  if (status === "interrupted") return "Bulk run interrupted";
  return "Bulk run ended";
}

/** Progress and tally of a bulk run. */
export function BulkEnrichProgress({
  run,
  error,
  retrying,
  onRetry,
  onDismiss,
}: {
  run: IsacBulkRun | undefined;
  /** The latest poll's failure, if it failed. May sit beside earlier progress. */
  error: unknown;
  retrying: boolean;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  const pollError = error ? (
    <Alert
      severity="error"
      sx={{ mb: run ? 0 : 2, mt: run ? 1 : 0 }}
      action={
        <Box sx={{ display: "flex", gap: 0.5 }}>
          <Button color="inherit" size="small" onClick={onRetry} disabled={retrying}>
            Retry
          </Button>
          <Button color="inherit" size="small" onClick={onDismiss}>
            Dismiss
          </Button>
        </Box>
      }
    >
      Couldn't read the bulk run's {run ? "latest " : ""}progress. {isacErrorMessage(error)}
    </Alert>
  ) : null;
  // A failed first read shows the error alone. Before the first read answers at
  // all, the run has just been started, so it reads as running.
  if (!run && error) return pollError;
  const status = run?.status ?? "running";
  const done = run?.done ?? 0;
  const total = run?.total ?? 0;
  const c = run?.counts ?? {};
  return (
    <Box sx={{ mb: 2, p: 1.5, border: 1, borderColor: "divider", borderRadius: 1.5 }} role="status">
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.75 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {headline(status, c.applied ?? 0, total)}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
          {total ? `${done}/${total}` : ""}
        </Typography>
        <Box sx={{ flex: 1 }} />
        {status !== "running" && !error && (
          <Button size="small" onClick={onDismiss}>
            Dismiss
          </Button>
        )}
      </Box>
      <LinearProgress
        variant={total ? "determinate" : "indeterminate"}
        value={total ? Math.round((done / total) * 100) : 0}
        aria-label="Bulk enrichment progress"
      />
      {c.applied != null && (
        <Box sx={{ display: "flex", gap: 0.75, mt: 1, flexWrap: "wrap" }}>
          <Chip size="small" color="success" variant="outlined" label={`${c.applied ?? 0} enriched`} />
          <Chip size="small" variant="outlined" label={`${c.no_data ?? 0} no data`} />
          {!!c.ineligible && <Chip size="small" variant="outlined" label={`${c.ineligible} ineligible`} />}
          {!!c.skipped_optout && (
            <Chip size="small" color="warning" variant="outlined" label={`${c.skipped_optout} opted out`} />
          )}
          {!!c.failed && <Chip size="small" color="error" variant="outlined" label={`${c.failed} failed`} />}
        </Box>
      )}
      {pollError}
    </Box>
  );
}
