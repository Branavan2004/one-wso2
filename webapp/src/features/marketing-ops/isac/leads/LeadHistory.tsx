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
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import type { IsacFieldChange, IsacHistoryKind } from "../api/isacTypes";
import { useIsacLeadHistory } from "../api/useIsac";
import { isacErrorMessage } from "../lib/isacError";
import { formatDateTime } from "../lib/leadFormat";
import { SOURCE_LABEL, eventActor, eventNotes, eventTitle, showValue } from "./historyEvents";

const KINDS: { value: IsacHistoryKind; label: string }[] = [
  { value: "all", label: "All" },
  { value: "enrichment", label: "Enrichment" },
  { value: "salesforce", label: "Salesforce sync" },
];

export default function LeadHistory({ leadId }: { leadId: number }) {
  const [kind, setKind] = useState<IsacHistoryKind>("all");
  const history = useIsacLeadHistory(leadId, kind);
  const events = history.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Box>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={kind}
        onChange={(_, v: IsacHistoryKind | null) => v && setKind(v)}
        aria-label="Show"
        sx={{ mb: 2 }}
      >
        {KINDS.map((k) => (
          <ToggleButton key={k.value} value={k.value}>
            {k.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      {history.isPending ? (
        <CircularProgress size={20} />
      ) : history.isError && events.length === 0 ? (
        <ErrorNotice onRetry={() => void history.refetch()}>
          Couldn't load the history. {isacErrorMessage(history.error)}
        </ErrorNotice>
      ) : events.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No history yet. Enrichments and Salesforce syncs will appear here as they happen.
        </Typography>
      ) : (
        <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
          {events.map((ev) => {
            const { title, tone } = eventTitle(ev);
            return (
              <Box component="li" key={ev.id} sx={{ pb: 2, mb: 2, borderBottom: 1, borderColor: "divider" }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                  <Chip size="small" variant="outlined" color={tone} label={title} />
                  <Typography variant="caption" color="text.secondary">
                    {formatDateTime(ev.created_at)} · by {eventActor(ev)}
                    {ev.batch_id ? ` · batch ${ev.batch_id.slice(0, 8)}` : ""}
                  </Typography>
                </Box>
                {ev.event_type === "enriched" && ev.changes.length > 0 && <Changes changes={ev.changes} />}
                {eventNotes(ev).map((note) => (
                  <Typography
                    key={note}
                    variant="body2"
                    color={ev.event_type === "sf_sync_failed" ? "error" : "text.secondary"}
                    sx={{ mt: 0.75 }}
                  >
                    {note}
                  </Typography>
                ))}
              </Box>
            );
          })}
        </Box>
      )}

      {history.isError && events.length > 0 && (
        <ErrorNotice
          onRetry={() => void (history.isFetchNextPageError ? history.fetchNextPage() : history.refetch())}
          retrying={history.isFetching}
          sx={{ mb: 1 }}
        >
          Couldn't load {history.isFetchNextPageError ? "older" : "the latest"} history. {isacErrorMessage(history.error)}
        </ErrorNotice>
      )}

      {history.hasNextPage && (
        <Button size="small" onClick={() => void history.fetchNextPage()} disabled={history.isFetchingNextPage}>
          {history.isFetchingNextPage ? "Loading…" : "Load older"}
        </Button>
      )}
    </Box>
  );
}

function Changes({ changes }: { changes: IsacFieldChange[] }) {
  return (
    <Table size="small" sx={{ mt: 1, maxWidth: 720 }}>
      <TableHead>
        <TableRow>
          <TableCell>Field</TableCell>
          <TableCell>Before</TableCell>
          <TableCell>After</TableCell>
          <TableCell>Source</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {changes.map((c) => (
          <TableRow key={c.field}>
            <TableCell>{c.label}</TableCell>
            <TableCell sx={{ color: "text.secondary", wordBreak: "break-word" }}>{showValue(c.old)}</TableCell>
            <TableCell sx={{ wordBreak: "break-word" }}>{showValue(c.new)}</TableCell>
            <TableCell>{c.source ? SOURCE_LABEL[c.source] ?? c.source : "—"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
