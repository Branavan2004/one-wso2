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

// Onboarding → Bulk, the People App's screen: download the template, fill in
// one employee per row, upload. Every row is checked before anyone is
// created — all or none — and a refused file comes back row by row.

import { useRef, useState, type DragEvent } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Popover,
  Typography,
} from "@wso2/oxygen-ui";
import { DownloadIcon, FileTextIcon, UploadIcon } from "@wso2/oxygen-ui-icons-react";
import { describeError } from "@api/errors";
import { saveBlob } from "@utils/saveFile";
import PeopleOpsShell from "../components/PeopleOpsShell";
import { ONBOARDING_EYEBROW } from "../reports/reportRoutes";
import { useBulkOnboard, type BulkResult } from "../api/useOnboarding";
import {
  fileProblem,
  groupByRow,
  readText,
  rowErrorsOf,
  summarizeCsv,
  templateCsv,
  type CsvSummary,
} from "../onboarding/bulk";
import { MAX_ROWS, OPTIONAL_COLUMNS, REQUIRED_COLUMNS, TEMPLATE_FILENAME } from "../onboarding/bulkTemplate";
import type { BulkRowError } from "../api/useOnboarding";

export default function BulkOnboardingPage() {
  return (
    <PeopleOpsShell
      eyebrow={ONBOARDING_EYEBROW}
      title="Bulk Onboarding"
      subtitle="Add many employees at once from a CSV. Every row is checked before anyone is created."
    >
      <BulkOnboarding />
    </PeopleOpsShell>
  );
}

function BulkOnboarding() {
  const upload = useBulkOnboard();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState<CsvSummary | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [result, setResult] = useState<BulkResult | null>(null);
  const [rowErrors, setRowErrors] = useState<BulkRowError[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const reset = () => {
    setFile(null);
    setSummary(null);
    setFileError(null);
    setResult(null);
    setRowErrors(null);
    setFailure(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const choose = async (chosen: File | undefined) => {
    reset();
    if (!chosen) return;
    const problem = fileProblem(chosen);
    if (problem) return setFileError(problem);
    try {
      setSummary(summarizeCsv(await readText(chosen)));
      setFile(chosen);
    } catch {
      setFileError("Failed to read the CSV file.");
    }
  };

  const send = async () => {
    if (!file) return;
    setFailure(null);
    setRowErrors(null);
    try {
      setResult(await upload.mutateAsync(file));
    } catch (err) {
      const rows = rowErrorsOf(err);
      if (rows) setRowErrors(rows);
      // The backend's own words — the People App hid them behind a generic
      // message, including "Concurrent upload conflict — please retry".
      else setFailure(describeError(err));
    }
  };

  // Not while a file is uploading, as Change file isn't: its answer would be
  // shown as the new file's, and its row errors named from the new file's rows.
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!upload.isPending) void choose(e.dataTransfer.files[0]);
  };

  const tooMany = (summary?.rowCount ?? 0) > MAX_ROWS;

  return (
    <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", md: "minmax(0, 2fr) minmax(0, 3fr)" }, alignItems: "start" }}>
      <HowItWorks />

      <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {result ? (
          <Card variant="outlined" sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
              Upload complete
            </Typography>
            <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", mb: 2.5 }}>
              <Figure value={result.created} label={`${result.created === 1 ? "employee" : "employees"} created`} tone="success.main" />
              {result.skipped > 0 && (
                <Figure value={result.skipped} label={`empty ${result.skipped === 1 ? "row" : "rows"} skipped`} tone="warning.main" />
              )}
            </Box>
            <Button variant="outlined" onClick={reset}>
              Upload another file
            </Button>
          </Card>
        ) : (
          <Card
            variant="outlined"
            onDragOver={(e) => {
              e.preventDefault();
              if (!upload.isPending) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            sx={{
              p: 3,
              borderStyle: "dashed",
              borderWidth: 2,
              borderColor: dragging ? "primary.main" : "divider",
              bgcolor: dragging ? "action.hover" : undefined,
              textAlign: "center",
            }}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              hidden
              aria-label="CSV file"
              onChange={(e) => void choose(e.target.files?.[0])}
            />
            {file && summary ? (
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                <FileTextIcon size={32} />
                <Typography sx={{ fontWeight: 600 }}>{file.name}</Typography>
                <Typography sx={{ fontSize: 13, color: tooMany ? "error.main" : "text.secondary" }}>
                  {`${summary.rowCount} data row${summary.rowCount !== 1 ? "s" : ""} detected`}
                  {tooMany ? ` — at most ${MAX_ROWS} can be uploaded at once` : ""}
                </Typography>
                <Box sx={{ display: "flex", gap: 1, mt: 1 }}>
                  <Button variant="outlined" onClick={() => inputRef.current?.click()} disabled={upload.isPending}>
                    Change file
                  </Button>
                  <Button
                    variant="contained"
                    onClick={() => void send()}
                    disabled={upload.isPending || summary.rowCount === 0 || tooMany}
                    startIcon={upload.isPending ? <CircularProgress size={14} color="inherit" /> : <UploadIcon size={16} />}
                  >
                    {upload.isPending ? "Uploading…" : "Upload & create"}
                  </Button>
                </Box>
              </Box>
            ) : (
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, py: 2 }}>
                <UploadIcon size={32} />
                <Typography sx={{ fontWeight: 600 }}>Drop your CSV here</Typography>
                <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
                  {`or choose one — .csv, up to 5 MB and ${MAX_ROWS} rows`}
                </Typography>
                <Button variant="outlined" sx={{ mt: 1 }} onClick={() => inputRef.current?.click()}>
                  Choose file
                </Button>
              </Box>
            )}
            {fileError && (
              <Alert severity="error" sx={{ mt: 2, textAlign: "left" }}>
                {fileError}
              </Alert>
            )}
          </Card>
        )}

        {failure && <Alert severity="error">{`Bulk onboarding failed. ${failure}`}</Alert>}
        {rowErrors && <RowErrorList errors={rowErrors} names={summary?.names ?? {}} />}
      </Box>
    </Box>
  );
}

function HowItWorks() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const steps: [string, string][] = [
    ["Download the template", "Get the CSV with all required and optional columns, and an example row."],
    ["Fill in your data", "Add one employee per row. Required fields must be present; optional fields can be left blank."],
    ["Upload & validate", "Drop your CSV here. All rows are validated before any employee is created."],
  ];
  return (
    <Card variant="outlined" sx={{ p: 2.5 }}>
      <Typography sx={{ fontWeight: 700, mb: 2 }}>How it works</Typography>
      {steps.map(([title, text], i) => (
        <Box key={title} sx={{ display: "flex", gap: 1.5, mb: 2 }}>
          <Box
            sx={{
              flexShrink: 0,
              width: 26,
              height: 26,
              borderRadius: "50%",
              display: "grid",
              placeItems: "center",
              bgcolor: "primary.main",
              color: "primary.contrastText",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            {i + 1}
          </Box>
          <Box>
            <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{title}</Typography>
            <Typography sx={{ fontSize: 13, color: "text.secondary" }}>{text}</Typography>
          </Box>
        </Box>
      ))}
      <Button
        variant="contained"
        startIcon={<DownloadIcon size={16} />}
        onClick={() => saveBlob(new Blob([templateCsv()], { type: "text/csv;charset=utf-8" }), TEMPLATE_FILENAME)}
      >
        Download template
      </Button>
      <Box sx={{ mt: 2, display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
          {`${REQUIRED_COLUMNS.length} required · ${OPTIONAL_COLUMNS.length} optional`}
        </Typography>
        <Button size="small" onClick={(e) => setAnchor(e.currentTarget)}>
          CSV column reference
        </Button>
      </Box>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        slotProps={{ paper: { sx: { p: 2, maxWidth: 480 } } }}
      >
        <Typography sx={{ fontWeight: 700, mb: 1 }}>CSV column reference</Typography>
        <Columns title={`Required (${REQUIRED_COLUMNS.length})`} columns={REQUIRED_COLUMNS} filled />
        <Columns title={`Optional (${OPTIONAL_COLUMNS.length})`} columns={OPTIONAL_COLUMNS} />
        {/* The People App's notes, put right: the leads are comma-separated,
            and there's no house column — it's always assigned. */}
        <Typography sx={{ fontSize: 12, color: "text.secondary", fontStyle: "italic", mt: 1.5 }}>
          additionalManagerEmails: comma-separated, in quotes · the emergency contact fields go together · the house is
          assigned automatically · fixed-term contracts are onboarded one at a time
        </Typography>
      </Popover>
    </Card>
  );
}

function Columns({ title, columns, filled }: { title: string; columns: readonly string[]; filled?: boolean }) {
  return (
    <Box sx={{ mb: 1.5 }}>
      <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>{title}</Typography>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
        {columns.map((c) => (
          <Chip key={c} label={c} size="small" variant={filled ? "filled" : "outlined"} sx={{ fontFamily: "monospace", height: 20 }} />
        ))}
      </Box>
    </Box>
  );
}

function Figure({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <Box sx={{ px: 2, py: 1.5, border: 1, borderColor: "divider", borderRadius: 1, minWidth: 140 }}>
      <Typography sx={{ fontSize: 26, fontWeight: 700, color: tone, fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
      <Typography sx={{ fontSize: 13, color: "text.secondary" }}>{label}</Typography>
    </Box>
  );
}

function RowErrorList({ errors, names }: { errors: BulkRowError[]; names: Record<number, string> }) {
  const rows = groupByRow(errors);
  const plural = (n: number, word: string) => `${n} ${word}${n !== 1 ? "s" : ""}`;
  return (
    <Card variant="outlined" sx={{ p: 2.5, borderColor: "error.main" }}>
      <Typography variant="h6" sx={{ fontWeight: 700 }}>
        Validation errors
      </Typography>
      <Typography sx={{ fontSize: 13, color: "text.secondary", mb: 2 }}>
        {`${plural(errors.length, "error")} across ${plural(rows.length, "row")}. Fix all issues listed below and re-upload — no employees were created.`}
      </Typography>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
        {rows.map(({ row, errors: rowErrors }) => (
          <Box key={row} sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.5 }}>
            <Typography sx={{ fontWeight: 600, fontSize: 14, mb: 0.5 }}>
              {`Row ${row}`}
              {names[row] && (
                <Box component="span" sx={{ fontWeight: 400, color: "text.secondary" }}>
                  {` · ${names[row]}`}
                </Box>
              )}
            </Typography>
            {rowErrors.map((e, i) => (
              <Typography key={i} sx={{ fontSize: 13 }}>
                <Box component="span" sx={{ fontFamily: "monospace", color: "text.secondary" }}>
                  {e.field}
                </Box>
                {` — ${e.message}`}
              </Typography>
            ))}
          </Box>
        ))}
      </Box>
    </Card>
  );
}
