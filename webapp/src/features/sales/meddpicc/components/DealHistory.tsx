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

import { useMemo, useState, type ReactNode } from "react";
import { Link as RouterLink } from "react-router";
import { Alert, Box, Chip, Link, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import {
  ArrowRightIcon,
  CheckIcon,
  CircleMinusIcon,
  PencilIcon,
  PlusIcon,
  SparklesIcon,
  TriangleAlertIcon,
  VideoIcon,
  XIcon,
} from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDealHistory } from "../api/useMeddpiccData";
import type { FieldValue, HistoryCall, HistoryEvent, HistoryEventType, HistoryField, RoleProposalValue } from "../types";
import { confidenceWord, formatFieldValue, rejectReasonLabel, sameValue } from "../util/meddpiccFormat";
import { formatDateTime, parseUtc } from "../../util/salesTime";
import { meetingPath } from "../../util/salesPaths";

/** The views of the history: everything, or one kind of event. */
type HistoryFilter = "all" | "decisions" | "suggestions" | "calls";

const FILTERS: readonly { value: HistoryFilter; label: string; types: readonly HistoryEventType[] | null }[] = [
  { value: "all", label: "All", types: null },
  { value: "decisions", label: "Decisions", types: ["APPROVED", "REJECTED", "STAGE_MOVED", "CALL_INCLUDED"] },
  { value: "suggestions", label: "Suggestions", types: ["SUGGESTED", "SUGGESTION_CHANGED", "SUGGESTION_WITHDRAWN"] },
  { value: "calls", label: "Calls analysed", types: ["CALL_ANALYSED", "ANALYSIS_FAILED"] },
];

type Tone = "echo" | "success" | "error" | "warning" | "neutral";

/** Each event's mark: Echo's own work in the primary colour, people's decisions by outcome. */
function markOf(event: HistoryEvent): { icon: ReactNode; tone: Tone } {
  const size = 14;
  switch (event.type) {
    case "CALL_ANALYSED":
      return { icon: <VideoIcon size={size} />, tone: "echo" };
    case "ANALYSIS_FAILED":
      return { icon: <TriangleAlertIcon size={size} />, tone: "warning" };
    case "SUGGESTED":
    case "SUGGESTION_CHANGED":
      return { icon: <SparklesIcon size={size} />, tone: "echo" };
    case "SUGGESTION_WITHDRAWN":
      return { icon: <CircleMinusIcon size={size} />, tone: "neutral" };
    case "APPROVED":
      return event.result === "OK"
        ? { icon: <CheckIcon size={size} />, tone: "success" }
        : { icon: <TriangleAlertIcon size={size} />, tone: "error" };
    case "REJECTED":
      return { icon: <XIcon size={size} />, tone: "error" };
    case "STAGE_MOVED":
      return event.result === "MOVED"
        ? { icon: <ArrowRightIcon size={size} />, tone: "success" }
        : { icon: <TriangleAlertIcon size={size} />, tone: "warning" };
    case "CALL_INCLUDED":
      return { icon: <PlusIcon size={size} />, tone: "neutral" };
  }
}

const TONE_COLORS: Record<Tone, { bg: string; fg: string }> = {
  echo: { bg: "primary.main", fg: "primary.contrastText" },
  success: { bg: "success.main", fg: "success.contrastText" },
  error: { bg: "error.main", fg: "error.contrastText" },
  warning: { bg: "warning.main", fg: "warning.contrastText" },
  neutral: { bg: "action.selected", fg: "text.primary" },
};

/** Who did it: Echo when nobody did. */
function actor(event: HistoryEvent): string {
  return event.by ?? "Echo";
}

function Strong({ children }: { children: ReactNode }) {
  return (
    <Box component="span" sx={{ fontWeight: 600 }}>
      {children}
    </Box>
  );
}

/** A value as one line, in a quiet box so it reads as data, not prose. */
function Value({ value }: { value: FieldValue | RoleProposalValue }) {
  return (
    <Box
      component="span"
      sx={{ px: 0.75, py: 0.125, borderRadius: 1, bgcolor: "action.hover", fontWeight: 500, wordBreak: "break-word" }}
    >
      {formatFieldValue(value)}
    </Box>
  );
}

function CallLinks({ calls }: { calls: HistoryCall[] | null }) {
  if (!calls || calls.length === 0) return null;
  return (
    <>
      {calls.map((call, i) => (
        <span key={call.meetingId}>
          {i > 0 && ", "}
          <Link component={RouterLink} to={meetingPath(call.meetingId, { tab: "meddpicc" })} underline="hover">
            {call.title || `Call ${call.meetingId}`}
          </Link>
        </span>
      ))}
    </>
  );
}

function ConfidenceChip({ confidence }: { confidence: number | null }) {
  if (confidence === null) return null;
  const word = confidenceWord(confidence);
  return (
    <Chip
      label={`${word} confidence`}
      size="small"
      variant="outlined"
      color={word === "high" ? "success" : word === "medium" ? "warning" : "default"}
      title={`Confidence ${confidence.toFixed(2)}`}
      sx={{ height: 20, fontSize: "0.65rem" }}
    />
  );
}

/** One field of an Approve all: Salesforce's value before, what was written, and how it got there. */
function ApprovedField({ field }: { field: HistoryField }) {
  const written = field.outcome === "written";
  // A role is the same person by Contact: Echo's proposal names a suggested Contact, what was
  // written names the Contact itself, so the two never read alike word for word.
  const edited = written && !sameValue(field.proposed, field.final);
  const skipReason = field.outcome.startsWith("skipped:") ? field.outcome.slice("skipped:".length) : null;
  return (
    <Box component="li" sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.75, py: 0.25 }}>
      <Typography variant="body2" component="span" sx={{ fontWeight: 600 }}>
        {field.fieldLabel}
      </Typography>
      {written ? (
        <>
          <Typography variant="body2" component="span" color="text.secondary">
            {formatFieldValue(field.before)}
          </Typography>
          <ArrowRightIcon size={12} aria-label="to" />
          <Typography variant="body2" component="span">
            <Value value={field.final} />
          </Typography>
          {edited && (
            <Chip
              icon={<PencilIcon size={11} />}
              label="edited"
              size="small"
              variant="outlined"
              title={`Echo suggested ${formatFieldValue(field.proposed)}`}
              sx={{ height: 20, fontSize: "0.65rem" }}
            />
          )}
        </>
      ) : (
        <Typography variant="body2" component="span" color="text.secondary">
          not written{skipReason ? ` (${skipReason})` : ""}
        </Typography>
      )}
    </Box>
  );
}

/** What happened, as a sentence, and what goes under it. */
function describe(event: HistoryEvent): { line: ReactNode; detail?: ReactNode } {
  const field = <Strong>{event.fieldLabel ?? event.fieldKey}</Strong>;
  switch (event.type) {
    case "CALL_ANALYSED":
      return { line: <>Echo analysed <CallLinks calls={event.calls} /></> };
    case "ANALYSIS_FAILED":
      return {
        line: <>Echo couldn&apos;t analyse <CallLinks calls={event.calls} /></>,
        detail: event.message ? <Typography variant="body2" color="text.secondary">{event.message}</Typography> : undefined,
      };
    case "SUGGESTED":
      return {
        line: (
          <>
            Echo suggested {field}: <Value value={event.value} />
          </>
        ),
        detail:
          event.calls && event.calls.length > 0 ? (
            <Typography variant="body2" color="text.secondary">
              From <CallLinks calls={event.calls} />
            </Typography>
          ) : undefined,
      };
    case "SUGGESTION_CHANGED":
      return {
        line: (
          <>
            Echo changed its suggestion for {field}: <Value value={event.previous} />{" "}
            <ArrowRightIcon size={12} aria-label="to" /> <Value value={event.value} />
          </>
        ),
        detail:
          event.calls && event.calls.length > 0 ? (
            <Typography variant="body2" color="text.secondary">
              From <CallLinks calls={event.calls} />
            </Typography>
          ) : undefined,
      };
    case "SUGGESTION_WITHDRAWN":
      return {
        line: <>Echo withdrew its suggestion for {field}</>,
        detail: (
          <Typography variant="body2" color="text.secondary">
            A newer analysis of the calls no longer supports it.
          </Typography>
        ),
      };
    case "APPROVED": {
      const fields = event.fields ?? [];
      const written = fields.filter((f) => f.outcome === "written").length;
      const line =
        event.result === "OK" ? (
          <>
            <Strong>{actor(event)}</Strong> approved {written} {written === 1 ? "field" : "fields"} into Salesforce
          </>
        ) : (
          <>
            Salesforce {event.result === "REJECTED" ? "refused" : "could not take"} <Strong>{actor(event)}</Strong>
            &apos;s approval
          </>
        );
      return {
        line,
        detail: (
          <>
            {event.message && (
              <Typography variant="body2" color="error.main" sx={{ mb: 0.5 }}>
                {event.message}
              </Typography>
            )}
            {fields.length > 0 && (
              <Box component="ul" sx={{ m: 0, pl: 0, listStyle: "none" }}>
                {fields.map((f) => (
                  <ApprovedField key={f.fieldKey} field={f} />
                ))}
              </Box>
            )}
          </>
        ),
      };
    }
    case "REJECTED":
      return {
        line: (
          <>
            <Strong>{actor(event)}</Strong> rejected Echo&apos;s suggestion for {field}: <Value value={event.value} />
          </>
        ),
        detail: (
          <Stack spacing={0.25}>
            {event.reason && (
              <Typography variant="body2" color="text.secondary">
                Reason: {rejectReasonLabel(event.reason)}
              </Typography>
            )}
            {event.note && (
              <Typography variant="body2" sx={{ fontStyle: "italic" }}>
                &ldquo;{event.note}&rdquo;
              </Typography>
            )}
            {event.calls && event.calls.length > 0 && (
              <Typography variant="body2" color="text.secondary">
                Suggested from <CallLinks calls={event.calls} />
              </Typography>
            )}
          </Stack>
        ),
      };
    case "STAGE_MOVED": {
      const stages = (
        <>
          <Strong>{event.fromStage}</Strong> <ArrowRightIcon size={12} aria-label="to" /> <Strong>{event.toStage}</Strong>
        </>
      );
      return event.result === "MOVED"
        ? { line: <><Strong>{actor(event)}</Strong> moved the stage {stages}</> }
        : {
            line: <><Strong>{actor(event)}</Strong> tried to move the stage {stages}</>,
            detail: (
              <Typography variant="body2" color="text.secondary">
                {event.message ?? `Not moved (${(event.result ?? "").toLowerCase()}).`}
              </Typography>
            ),
          };
    }
    case "CALL_INCLUDED":
      return { line: <><Strong>{actor(event)}</Strong> added <CallLinks calls={event.calls} /> to this opportunity</> };
  }
}

/** The local day an event is grouped under, as `Mon 24 Nov 2026`. */
function dayOf(at: string): string {
  const date = parseUtc(at);
  if (!date) return "Unknown date";
  return date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function EventRow({ event }: { event: HistoryEvent }) {
  const { icon, tone } = markOf(event);
  const { line, detail } = describe(event);
  const colors = TONE_COLORS[tone];
  const showConfidence = event.type === "SUGGESTED" || event.type === "SUGGESTION_CHANGED";
  return (
    <Box component="li" sx={{ display: "flex", gap: 1.5, py: 1.25, minWidth: 0, borderBottom: 1, borderColor: "divider" }}>
      <Box
        aria-hidden
        sx={{
          flexShrink: 0,
          width: 26,
          height: 26,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          bgcolor: colors.bg,
          color: colors.fg,
          mt: 0.25,
        }}
      >
        {icon}
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" component="div" sx={{ lineHeight: 1.7 }}>
          {line}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mt: 0.25 }}>
          <Typography variant="caption" color="text.secondary">
            {formatDateTime(event.at)}
            {event.by === null ? " · automatic" : ""}
          </Typography>
          {showConfidence && <ConfidenceChip confidence={event.confidence} />}
        </Stack>
        {detail && <Box sx={{ mt: 0.5 }}>{detail}</Box>}
      </Box>
    </Box>
  );
}

/**
 * The History tab: everything Echo did on the deal (calls analysed, suggestions made, changed
 * and withdrawn) and everything people did with it (Approve all, rejections, stage moves,
 * calls added), newest first, grouped by day.
 */
export default function DealHistory({ opportunityId }: { opportunityId: string }) {
  const query = useDealHistory(opportunityId, true);
  const [filter, setFilter] = useState<HistoryFilter>("all");

  const groups = useMemo(() => {
    const types = FILTERS.find((f) => f.value === filter)?.types ?? null;
    const events = (query.data?.events ?? []).filter((e) => !types || types.includes(e.type));
    const out: { day: string; events: HistoryEvent[] }[] = [];
    for (const event of events) {
      const day = dayOf(event.at);
      const last = out.at(-1);
      if (last && last.day === day) last.events.push(event);
      else out.push({ day, events: [event] });
    }
    return out;
  }, [query.data, filter]);

  if (query.isError) {
    return (
      <ErrorNotice onRetry={() => void query.refetch()} retrying={query.isFetching} error={query.error}>
        Couldn&apos;t load this opportunity&apos;s history.
      </ErrorNotice>
    );
  }
  if (!query.data) {
    return (
      <Stack spacing={1.5} aria-label="Loading history" sx={{ maxWidth: 960 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" height={48} />
        ))}
      </Stack>
    );
  }

  const total = query.data.events.length;
  return (
    <Stack spacing={2} sx={{ minWidth: 0, maxWidth: 960 }}>
      <Box>
        <Typography variant="body2" color="text.secondary">
          What Echo did on this opportunity and what people did with it, newest first.
        </Typography>
        <Stack direction="row" spacing={1} role="group" aria-label="Show" sx={{ mt: 1.25, flexWrap: "wrap", rowGap: 1 }}>
          {FILTERS.map((f) => (
            <Chip
              key={f.value}
              label={f.label}
              size="small"
              clickable
              color={filter === f.value ? "primary" : "default"}
              variant={filter === f.value ? "filled" : "outlined"}
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
            />
          ))}
        </Stack>
      </Box>

      {total === 0 ? (
        <Alert severity="info">Nothing has happened on this opportunity through Echo yet.</Alert>
      ) : groups.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          Nothing of this kind yet.
        </Typography>
      ) : (
        groups.map((group) => (
          <Box component="section" key={group.day} aria-label={group.day}>
            <Typography variant="overline" color="text.secondary" sx={{ display: "block", lineHeight: 2 }}>
              {group.day}
            </Typography>
            <Box component="ol" sx={{ m: 0, p: 0, listStyle: "none", borderTop: 1, borderColor: "divider" }}>
              {group.events.map((event, i) => (
                <EventRow key={`${event.type}-${event.at}-${event.fieldKey ?? ""}-${i}`} event={event} />
              ))}
            </Box>
          </Box>
        ))
      )}

      {query.data.truncated && (
        <Typography variant="caption" color="text.secondary">
          Showing the latest {total} events; older ones are left out.
        </Typography>
      )}
    </Stack>
  );
}
