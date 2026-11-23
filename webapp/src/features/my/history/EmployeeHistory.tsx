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

import { Fragment, useMemo, useState } from "react";
import { Alert, Box, Card, Chip, CircularProgress, Stack, Tab, Tabs, Typography } from "@wso2/oxygen-ui";
import { HistoryIcon, LinkIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import type { EmploymentPeriod, HistoryEvent } from "../api/types";
import { useEmployeeHistory } from "../api/useEmployeeHistory";
import { employeeStatusMeta } from "../my-team/util/employeeStatus";
import {
  buildRows,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  countByCategory,
  fieldLabel,
  formatEventDate,
  linksToPrevious,
  newestFirst,
  visibleRows,
  type HistoryView,
  type TimelineRow,
} from "./historyRows";

// The employment history timeline — people-app's EmployeeHistory, in One
// WSO2's components. One block per employment period, newest first, each a
// spine of changes ending in "Joined"; a dashed link joins a relocated period
// to the one it came from. The rules live in ./historyRows.
//
// Takes any employee id, so the employee detail page can show a colleague's
// timeline with the same component. What it holds is the backend's call: on
// your own profile there is no "by …" and no system runs.
//
// `showPersonalInfo={false}` drops personal-info changes before anything is
// counted or listed. The backend sends a lead every change to a report's
// personal details, and a change's new value is the current value — so for
// someone who may not open Personal information, the changes must go from
// every view, "All" and the counts included, not just lose their tab.
export default function EmployeeHistory({
  employeeId,
  showPersonalInfo = true,
}: {
  employeeId: string | undefined;
  showPersonalInfo?: boolean;
}) {
  const history = useEmployeeHistory(employeeId);
  // Not remembered: a filter set days ago and forgotten is how a reader
  // concludes data is missing. Every visit starts showing everything.
  const [view, setView] = useState<HistoryView>("all");

  const data = useMemo(
    () =>
      history.data && !showPersonalInfo
        ? { ...history.data, events: history.data.events.filter((e) => e.sourceTable !== "personal_info_audit") }
        : history.data,
    [history.data, showPersonalInfo],
  );
  const counts = useMemo(() => (data ? countByCategory(data) : null), [data]);
  const periods = useMemo(() => newestFirst(data?.periods ?? []), [data]);

  if (history.isError) {
    return (
      <ErrorNotice error={history.error} onRetry={() => history.refetch()} retrying={history.isFetching}>
        Couldn't load the history.
      </ErrorNotice>
    );
  }

  if (history.isPending || !data || !counts) {
    return (
      <Card variant="outlined" sx={{ p: 2 }}>
        <Stack alignItems="center" spacing={1.5} sx={{ py: 4 }}>
          <CircularProgress size={24} />
          <Typography variant="body2" color="text.secondary">
            Loading history…
          </Typography>
        </Stack>
      </Card>
    );
  }

  if (periods.length === 0 && data.events.length === 0) {
    return (
      <Card variant="outlined" sx={{ p: 2 }}>
        <Stack alignItems="center" spacing={1} sx={{ py: 4, color: "text.disabled" }}>
          <HistoryIcon size={28} />
          <Typography variant="body2" color="text.secondary">
            No events recorded yet.
          </Typography>
        </Stack>
      </Card>
    );
  }

  // A category with nothing in it is not offered as an empty filter. The tab
  // row itself stays whenever there is any history, even with one category:
  // hiding it made the control come and go between employees.
  const available = CATEGORY_ORDER.filter((c) => counts[c] > 0);
  const total = CATEGORY_ORDER.reduce((sum, c) => sum + counts[c], 0);

  return (
    <Card variant="outlined" sx={{ p: 2 }}>
      {data.promotionsUnavailable && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Promotion history is temporarily unavailable. The rest of the timeline below is unaffected.
        </Alert>
      )}

      {available.length > 0 && (
        <Tabs
          value={view}
          onChange={(_e, next: HistoryView) => setView(next)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ mb: 2, borderBottom: 1, borderColor: "divider", minHeight: 0 }}
        >
          {(["all", ...available] as HistoryView[]).map((option) => (
            <Tab
              key={option}
              value={option}
              sx={{ minHeight: 0, py: 1, textTransform: "none" }}
              label={
                <span>
                  {option === "all" ? "All" : CATEGORY_LABELS[option]}{" "}
                  <Box
                    component="span"
                    sx={{
                      ml: 0.25,
                      px: 0.625,
                      borderRadius: 4,
                      fontSize: 11,
                      fontWeight: 600,
                      color: "text.disabled",
                      bgcolor: "action.hover",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {option === "all" ? total : counts[option]}
                  </Box>
                </span>
              }
            />
          ))}
        </Tabs>
      )}

      {periods.map((period, index) => (
        <Fragment key={period.id}>
          <PeriodSection period={period} events={data.events} periods={periods} view={view} />
          {linksToPrevious(period, periods[index + 1]) && <RelocationLink />}
        </Fragment>
      ))}
    </Card>
  );
}

function PeriodSection({
  period,
  events,
  periods,
  view,
}: {
  period: EmploymentPeriod;
  events: HistoryEvent[];
  periods: EmploymentPeriod[];
  view: HistoryView;
}) {
  const rows = buildRows(period, events, periods);
  const shown = visibleRows(rows, view);
  const systemCount = rows.filter((r) => r.isSystem).length;
  const ends = period.endDate ? formatEventDate(period.endDate) : "present";

  return (
    <Box sx={{ "&:not(:last-child)": { mb: 3 } }}>
      <Stack
        direction="row"
        alignItems="center"
        spacing={1.25}
        flexWrap="wrap"
        useFlexGap
        sx={{ pb: 1, mb: 0.5, borderBottom: 1, borderColor: "divider" }}
      >
        <Typography sx={{ fontWeight: 600, fontSize: 14.5 }}>{period.employmentType}</Typography>
        {period.employeeId && (
          <Typography
            variant="caption"
            sx={{ fontFamily: "monospace", color: "text.secondary", bgcolor: "action.hover", px: 0.75, borderRadius: 0.5 }}
          >
            {period.employeeId}
          </Typography>
        )}
        <Typography variant="caption" sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums", ml: "auto" }}>
          {`${formatEventDate(period.startDate)} — ${ends}`}
        </Typography>
      </Stack>

      {shown.map((row) => (
        <EventRow key={row.key} row={row} />
      ))}

      {systemCount > 0 && (
        <Typography variant="caption" sx={{ display: "block", mt: 0.75, color: "text.disabled" }}>
          SYSTEM · {systemCount} {systemCount === 1 ? "run" : "runs"} collapsed
        </Typography>
      )}
    </Box>
  );
}

function EventRow({ row }: { row: TimelineRow }) {
  const label = row.isJoin || row.isPromo ? row.field : fieldLabel(row.field);

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "16px 76px 1fr", sm: "32px 96px 1fr" },
        alignItems: "baseline",
        columnGap: { xs: 1, sm: 1.75 },
        py: 1.125,
        "&:not(:first-of-type)": { borderTop: 1, borderColor: "divider" },
      }}
    >
      <Dot isPromo={row.isPromo} isJoin={row.isJoin} />
      <Typography
        variant="caption"
        sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
      >
        {/* HRIS has no promoted date for some approved promotions; the cycle
            name says when instead. */}
        {row.date ? formatEventDate(row.date) : (row.promotion?.cycleName ?? "—")}
      </Typography>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          variant="caption"
          sx={{ display: "block", mb: 0.25, color: "text.secondary", letterSpacing: "0.03em", textTransform: "uppercase" }}
        >
          {label}
        </Typography>
        {row.isJoin ? (
          <Typography sx={{ fontWeight: 550, fontSize: 14 }}>{row.currentValue}</Typography>
        ) : row.isPromo ? (
          <PromotionValue row={row} />
        ) : (
          <ChangeValue row={row} />
        )}
        {row.actionBy && (
          <Typography variant="caption" sx={{ display: "block", mt: 0.375, color: "text.disabled" }}>
            by {row.actionBy}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

const crossedOut = {
  color: "text.secondary",
  fontSize: 14,
  textDecoration: "line-through",
  textDecorationColor: "var(--oxygen-palette-divider)",
} as const;

// Three shapes, not one: a value set for the first time, a value changed, and
// a value removed. A removal drawn as "Identity →" with nothing after the
// arrow reads as a bug rather than as a deliberate clearing.
function ChangeValue({ row }: { row: TimelineRow }) {
  const isLeaverStatus =
    row.field === "employee_status" && /^(marked leaver|left)$/i.test((row.currentValue ?? "").trim());

  return (
    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
      {row.previousValue !== null && (
        <>
          <Typography sx={crossedOut}>{row.previousValue}</Typography>
          {row.currentValue !== null && <Typography sx={{ color: "text.disabled" }}>→</Typography>}
        </>
      )}
      {row.currentValue === null ? (
        <Chip label="Removed" size="small" sx={{ height: 20, fontSize: 11, fontWeight: 600 }} />
      ) : isLeaverStatus ? (
        <Chip
          label={row.currentValue}
          color={employeeStatusMeta(row.currentValue).color}
          size="small"
          variant="outlined"
          sx={{ height: 20, fontSize: 11, fontWeight: 600 }}
        />
      ) : (
        <Typography sx={{ fontWeight: 550, fontSize: 14 }}>{row.currentValue}</Typography>
      )}
    </Stack>
  );
}

function PromotionValue({ row }: { row: TimelineRow }) {
  const promotion = row.promotion;
  // The cycle is repeated here only when a real date holds the date column;
  // otherwise it is already shown there.
  const details: [string, string | null][] = [
    ...(row.date && promotion ? [["Cycle", promotion.cycleName] as [string, string]] : []),
    ["Type", promotion?.promotionType ?? null],
    ["Role", promotion?.jobRole ?? null],
  ];

  return (
    <>
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <Typography sx={crossedOut}>{row.previousValue}</Typography>
        <Typography sx={{ color: "text.disabled" }}>→</Typography>
        <Typography sx={{ fontWeight: 550, fontSize: 14 }}>{row.currentValue}</Typography>
        <Chip label="Approved" color="primary" size="small" sx={{ height: 20, fontSize: 11, fontWeight: 600 }} />
      </Stack>
      {promotion && (
        <Box
          sx={{
            mt: 0.875,
            p: 1.25,
            border: 1,
            borderColor: "divider",
            borderRadius: 1.5,
            display: "flex",
            flexWrap: "wrap",
            columnGap: 2.25,
            rowGap: 0.5,
          }}
        >
          {details.map(([term, value]) => (
            <Box key={term} sx={{ display: "flex", gap: 0.75 }}>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                {term}
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 550, color: "text.primary" }}>
                {value || "—"}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </>
  );
}

function Dot({ isPromo, isJoin }: { isPromo: boolean; isJoin: boolean }) {
  const size = isPromo ? 9 : 7;
  return (
    <Box sx={{ position: "relative", height: 15 }}>
      <Box
        sx={{
          position: "absolute",
          left: { xs: 2, sm: isPromo ? 10 : 11 },
          top: isPromo ? 4 : 5,
          width: size,
          height: size,
          borderRadius: "50%",
          bgcolor: isPromo ? "primary.main" : isJoin ? "text.secondary" : "divider",
          boxShadow: (t) => `0 0 0 3px ${t.palette.background.paper}`,
        }}
      />
    </Box>
  );
}

// Drawn between two employment periods joined by a relocation, so the link is
// shown rather than described. The dashed rule sits on the same x as the
// dots, so the eye follows one line through the join.
function RelocationLink() {
  return (
    <Box
      sx={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        py: 1.25,
        mb: 3,
        mt: -1.5,
        "&::before": {
          content: '""',
          position: "absolute",
          left: { xs: 5, sm: 15 },
          top: 0,
          bottom: 0,
          width: "1px",
          backgroundImage:
            "repeating-linear-gradient(to bottom, var(--oxygen-palette-text-disabled) 0 3px, transparent 3px 7px)",
        },
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        spacing={0.75}
        sx={{ ml: { xs: 3, sm: 5 }, px: 1.125, py: 0.375, borderRadius: 5, bgcolor: "action.hover", color: "text.secondary" }}
      >
        <LinkIcon size={13} />
        <Typography variant="caption" sx={{ fontWeight: 600 }}>
          Relocation
        </Typography>
      </Stack>
    </Box>
  );
}
