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
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Typography,
} from "@wso2/oxygen-ui";
import { CircleAlert, CircleCheck, CircleMinus } from "@wso2/oxygen-ui-icons-react";
import type { IsacPreviewField } from "../api/isacTypes";
import { useApplyIsacLeadEnrichment, useIsacLeadPreview } from "../api/useIsac";
import { isacErrorMessage } from "../lib/isacError";
import { type ProviderStatus, providerStatuses } from "../lib/enrichPreview";

const SOURCE_LABEL: Record<string, string> = { apollo: "Apollo", zoominfo: "ZoomInfo", ai: "AI" };

function StatusIcon({ kind }: { kind: ProviderStatus["kind"] }) {
  if (kind === "ok") return <Box component={CircleCheck} size={14} sx={{ color: "success.main" }} />;
  if (kind === "warn") return <Box component={CircleAlert} size={14} sx={{ color: "warning.main" }} />;
  return <Box component={CircleMinus} size={14} sx={{ color: "text.disabled" }} />;
}

function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

// Preview and apply enrichment for one lead. Opening the dialog looks the lead up
// at Apollo, ZoomInfo and AI (this spends provider credits, so it happens once per
// opening and is never retried), then offers each new value with a checkbox.
// Values that would replace an existing one start unticked.
export default function EnrichLeadDialog({
  leadId,
  leadName,
  onClose,
}: {
  /** The lead to enrich; null keeps the dialog closed. */
  leadId: number | null;
  leadName: string;
  onClose: () => void;
}) {
  const preview = useIsacLeadPreview();
  const apply = useApplyIsacLeadEnrichment();
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  const { mutate: runPreview, reset: resetPreview } = preview;
  const { reset: resetApply } = apply;
  useEffect(() => {
    if (leadId === null) return;
    resetApply();
    runPreview(leadId, {
      onSuccess: (data) =>
        setSelected(
          Object.fromEntries(data.fields.filter((f) => f.has_new).map((f) => [f.field, !f.is_conflict])),
        ),
    });
    return () => resetPreview();
  }, [leadId, runPreview, resetPreview, resetApply]);

  const fields: IsacPreviewField[] = preview.data?.fields.filter((f) => f.has_new) ?? [];
  const chosen = fields.filter((f) => selected[f.field]);
  const busy = preview.isPending || apply.isPending;

  const confirm = () => {
    if (leadId === null) return;
    apply.mutate(
      {
        lead_id: leadId,
        selections: chosen.map((f) => ({ field: f.field, value: f.new_value, source: f.source })),
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open={leadId !== null} onClose={apply.isPending ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Enrich {leadName}</DialogTitle>
      <DialogContent dividers>
        {preview.data && (
          <Stack direction="row" spacing={2} sx={{ mb: 1.5, flexWrap: "wrap" }}>
            {providerStatuses(preview.data).map((p) => (
              <Box key={p.source} sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                <StatusIcon kind={p.kind} />
                <Typography variant="body2">
                  <strong>{SOURCE_LABEL[p.source] ?? p.source}</strong> · {p.text}
                </Typography>
              </Box>
            ))}
          </Stack>
        )}
        {preview.isPending ? (
          <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", py: 2 }}>
            <CircularProgress size={16} />
            <Typography variant="body2" color="text.secondary">
              Looking this lead up at Apollo, ZoomInfo and AI…
            </Typography>
          </Stack>
        ) : preview.isError ? (
          <Alert severity="error">Couldn't look this lead up. {isacErrorMessage(preview.error)}</Alert>
        ) : fields.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No new data found from Apollo, ZoomInfo or AI.
          </Typography>
        ) : (
          <Stack spacing={0.5}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
              Values that would replace an existing one are unticked. Tick them to overwrite.
            </Typography>
            {fields.map((f) => (
              <FormControlLabel
                key={f.field}
                sx={{ alignItems: "flex-start", mr: 0 }}
                control={
                  <Checkbox
                    size="small"
                    checked={Boolean(selected[f.field])}
                    onChange={(e) => setSelected((s) => ({ ...s, [f.field]: e.target.checked }))}
                  />
                }
                label={
                  <Box sx={{ pt: 0.75, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {f.label}{" "}
                      <Chip size="small" variant="outlined" label={SOURCE_LABEL[f.source ?? ""] ?? f.source ?? "?"} />
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ wordBreak: "break-word" }}>
                      {f.is_conflict ? `${show(f.current_value)} → ` : ""}
                      {show(f.new_value)}
                    </Typography>
                  </Box>
                }
              />
            ))}
          </Stack>
        )}
        {apply.isError && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            Couldn't save the values. {isacErrorMessage(apply.error)}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={apply.isPending}>
          Cancel
        </Button>
        <Button variant="contained" onClick={confirm} disabled={busy || chosen.length === 0}>
          {apply.isPending ? "Saving…" : `Apply selected${chosen.length ? ` (${chosen.length})` : ""}`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
