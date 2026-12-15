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

import { useEffect, useId, useState, type FormEvent, type JSX, type ReactNode } from "react";
import { Alert, Box, Button, Card, CircularProgress, TextField, Typography } from "@wso2/oxygen-ui";
import { DownloadIcon } from "@wso2/oxygen-ui-icons-react";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import { civilToday, isCivilDate } from "../../util/civilDate";
import { MAX_REPORT_DAYS, monthStart, reportWindow, withinReportLimit } from "../../util/reportWindow";
import { messageFor } from "../../util/swagStoreError";
import { useDownloadReport, type SwagStoreReportRequest } from "../api/useAdminMutations";

const MAX_TOP_SPENDERS = 500;

/**
 * `/people-ops/swag-store/reports`: CSV downloads over paid orders, for fulfilment ops. Paid means confirmed, ready
 * for pickup or collected; orders waiting for payment and failed ones never count.
 */
export default function ReportsPage(): JSX.Element {
  useDocumentTitle("Reports · Swag Store");
  return (
    <Box>
      <Typography variant="overline" color="text.secondary" component="p" sx={{ lineHeight: 1.5 }}>
        Swag Store · Reports
      </Typography>
      <Typography component="h1" variant="h5" sx={{ m: 0 }}>
        Reports
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "70ch", mt: 0.5, mb: 2 }}>
        Download paid orders as CSV: confirmed, ready for pickup or collected. Dates are whole days in your time zone,
        by when the order was placed.
      </Typography>
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", lg: "repeat(3, minmax(0, 1fr))" } }}>
        <ProductSalesReport />
        <UserPurchasesReport />
        <TopSpendersReport />
      </Box>
    </Box>
  );
}

interface ReportCardProps {
  readonly title: string;
  readonly description: string;
  /** The request to send, or undefined while the fields can't make one. */
  readonly request: SwagStoreReportRequest | undefined;
  /** Shown instead of a file when the report held only its header row (a request with `skipEmpty`). */
  readonly emptyNote?: string;
  /** Shown with the file when the backend says it left rows out. */
  readonly truncatedNote?: string;
  readonly children: ReactNode;
}

/**
 * One report: its fields and a Download CSV button, with its own progress, refusal and notes. A change to the fields
 * clears what the last download said, so an old refusal doesn't stay next to fields that no longer cause it.
 */
function ReportCard({ title, description, request, emptyNote, truncatedNote, children }: ReportCardProps): JSX.Element {
  const download = useDownloadReport();
  const titleId = useId();
  const { reset } = download;
  const inputs = JSON.stringify(request ?? null);
  useEffect(() => {
    reset();
  }, [inputs, reset]);
  const result = download.isSuccess ? download.data : undefined;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (request && !download.isPending) download.mutate(request);
  };
  return (
    <Card variant="outlined" sx={{ borderRadius: 1.5, p: 2 }}>
      <Box
        component="form"
        onSubmit={submit}
        noValidate
        aria-labelledby={titleId}
        sx={{ display: "flex", flexDirection: "column", gap: 1.5, height: "100%" }}
      >
        <Typography id={titleId} component="h2" variant="subtitle1" sx={{ m: 0, fontWeight: 600 }}>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {description}
        </Typography>
        {children}
        {download.isError && <Alert severity="error">{messageFor(download.error)}</Alert>}
        {result && !result.saved && emptyNote && <Alert severity="info">{emptyNote}</Alert>}
        {result?.saved && result.truncated && truncatedNote && <Alert severity="info">{truncatedNote}</Alert>}
        <Box sx={{ mt: "auto" }}>
          <Button
            type="submit"
            variant="contained"
            disabled={!request || download.isPending}
            startIcon={download.isPending ? <CircularProgress size={16} color="inherit" /> : <DownloadIcon size={16} />}
          >
            {download.isPending ? "Preparing…" : "Download CSV"}
          </Button>
        </Box>
      </Box>
    </Card>
  );
}

/** What is wrong with the To date, if anything: the first of these that applies. */
function toDateProblem(from: string, to: string): string | undefined {
  if (!isCivilDate(to)) return "Enter a date.";
  if (!isCivilDate(from)) return undefined;
  if (from > to) return "Pick a date on or after From.";
  if (!withinReportLimit(from, to)) return `Pick at most ${MAX_REPORT_DAYS} days.`;
  return undefined;
}

/**
 * From and To date fields, this month so far to begin with. `valid` is false until both are whole dates, in order,
 * at most 366 days apart. A field that isn't a whole date (cleared, or half typed) says so.
 */
function useDateRange(): { from: string; to: string; valid: boolean; fields: JSX.Element } {
  const today = civilToday();
  const [from, setFrom] = useState(() => monthStart(today));
  const [to, setTo] = useState(today);
  const fromOk = isCivilDate(from);
  const toProblem = toDateProblem(from, to);
  const fields = (
    <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
      <TextField
        size="small"
        type="date"
        label="From"
        required
        value={from}
        onChange={(e) => setFrom(e.target.value)}
        error={!fromOk}
        helperText={fromOk ? undefined : "Enter a date."}
        slotProps={{ inputLabel: { shrink: true } }}
        sx={{ flex: "1 1 140px" }}
      />
      <TextField
        size="small"
        type="date"
        label="To"
        required
        value={to}
        onChange={(e) => setTo(e.target.value)}
        error={toProblem !== undefined}
        helperText={toProblem}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: fromOk ? from : undefined } }}
        sx={{ flex: "1 1 140px" }}
      />
    </Box>
  );
  return { from, to, valid: fromOk && toProblem === undefined, fields };
}

function ProductSalesReport(): JSX.Element {
  const range = useDateRange();
  const request: SwagStoreReportRequest | undefined = range.valid
    ? {
        report: "product-sales",
        body: reportWindow(range.from, range.to),
        fileName: `swag-store-product-sales-${range.from}-to-${range.to}.csv`,
      }
    : undefined;
  return (
    <ReportCard
      title="Product sales"
      description="How many of each product were sold, in how many orders, and for how many coins."
      request={request}
    >
      {range.fields}
    </ReportCard>
  );
}

/** A plain check that the text looks like one e-mail address; the backend matches it exactly, case aside. */
const looksLikeEmail = (text: string) => /^[^\s@]+@[^\s@]+$/.test(text);

function UserPurchasesReport(): JSX.Element {
  const [email, setEmail] = useState("");
  const trimmed = email.trim();
  const ok = looksLikeEmail(trimmed);
  const request: SwagStoreReportRequest | undefined = ok
    ? { report: "user-purchases", body: { email: trimmed }, fileName: "swag-store-purchases.csv", skipEmpty: true }
    : undefined;
  return (
    <ReportCard
      title="A person's purchases"
      description={
        "What one person has bought, with the names and prices they paid: up to 5,000 order lines, newest first, " +
        "and whole orders only."
      }
      request={request}
      emptyNote="No paid orders for this address."
      truncatedNote="This file holds the newest orders only. Older ones were left out to stay within 5,000 lines."
    >
      <TextField
        size="small"
        type="email"
        label="Work email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={trimmed !== "" && !ok}
        helperText={trimmed !== "" && !ok ? "Enter one email address." : undefined}
        slotProps={{ htmlInput: { maxLength: 320, autoComplete: "off" } }}
      />
    </ReportCard>
  );
}

function TopSpendersReport(): JSX.Element {
  const range = useDateRange();
  const [count, setCount] = useState("20");
  const n = Number(count);
  const countOk = count.trim() !== "" && Number.isInteger(n) && n >= 1 && n <= MAX_TOP_SPENDERS;
  const request: SwagStoreReportRequest | undefined =
    range.valid && countOk
      ? {
          report: "top-spenders",
          body: { ...reportWindow(range.from, range.to), limit: n },
          fileName: `swag-store-top-spenders-${range.from}-to-${range.to}.csv`,
        }
      : undefined;
  return (
    <ReportCard
      title="Top spenders"
      description="The people who spent the most coins, with how many orders they placed."
      request={request}
    >
      {range.fields}
      <TextField
        size="small"
        type="number"
        label="How many people"
        required
        value={count}
        onChange={(e) => setCount(e.target.value)}
        error={!countOk}
        helperText={countOk ? undefined : `A whole number from 1 to ${MAX_TOP_SPENDERS}.`}
        slotProps={{ htmlInput: { min: 1, max: MAX_TOP_SPENDERS, step: 1 } }}
      />
    </ReportCard>
  );
}
