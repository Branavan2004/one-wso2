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

// Bulk onboarding's file handling: the template, what's in a chosen CSV, and
// the backend's verdict on one it refused.

import Papa from "papaparse";
import { HttpError } from "@api/http";
import type { BulkRowError } from "../api/useOnboarding";
import { MAX_FILE_BYTES, TEMPLATE_EXAMPLE_ROW, TEMPLATE_HEADERS } from "./bulkTemplate";

export function templateCsv(): string {
  return Papa.unparse([[...TEMPLATE_HEADERS], [...TEMPLATE_EXAMPLE_ROW]]);
}

/** Why a chosen file can't be sent, before it is. */
export function fileProblem(file: { name: string; size: number }): string | null {
  if (!file.name.toLowerCase().endsWith(".csv")) return "Only .csv files are supported.";
  if (file.size > MAX_FILE_BYTES) return `File too large (max ${MAX_FILE_BYTES / 1024 / 1024} MB)`;
  return null;
}

/** A chosen file's text — through FileReader, which every browser has. */
export function readText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read the file"));
    reader.readAsText(file);
  });
}

export interface CsvSummary {
  /** Rows with something in them, the header not counted. */
  rowCount: number;
  /** Each row's employee, by the row number the backend reports (the header is row 1). */
  names: Record<number, string>;
}

/** A line with no comma and nothing but spaces: no row at all to the backend. */
const isBlankLine = (row: string[]) => row.length === 1 && row[0].trim() === "";

export function summarizeCsv(text: string): CsvSummary {
  // Excel saves CSVs with a byte-order mark, which would stick to the first header.
  //
  // Rows are numbered as the backend's CSV reader (ballerina/data.csv 0.8.2)
  // numbers them, or a refused row would be named after someone else: an
  // empty or spaces-only line isn't a row, but a line of only commas \u2014 what
  // Excel leaves of a cleared row \u2014 is one. The backend then skips it as
  // empty, yet it has taken a number.
  const rows = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: false }).data.filter(
    (row) => !isBlankLine(row),
  );
  if (rows.length === 0) return { rowCount: 0, names: {} };
  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));
  const first = headers.indexOf("firstname");
  const last = headers.indexOf("lastname");
  const names: Record<number, string> = {};
  let rowCount = 0;
  rows.slice(1).forEach((row, i) => {
    if (row.some((cell) => cell.trim() !== "")) rowCount += 1;
    const name = [first >= 0 ? row[first] : "", last >= 0 ? row[last] : ""].map((s) => (s ?? "").trim()).filter(Boolean).join(" ");
    if (name) names[i + 2] = name;
  });
  return { rowCount, names };
}

/**
 * The rows the backend refused, when that's what it said: a 400 whose body
 * is a list of {row, field, message}. Anything else is an ordinary failure.
 */
export function rowErrorsOf(err: unknown): BulkRowError[] | null {
  if (!(err instanceof HttpError) || err.status !== 400) return null;
  try {
    const body: unknown = JSON.parse(err.responseBody);
    return Array.isArray(body) && body.every((e) => e && typeof e === "object" && "row" in e && "message" in e)
      ? (body as BulkRowError[])
      : null;
  } catch {
    return null;
  }
}

export interface RowErrors {
  row: number;
  errors: BulkRowError[];
}

/** By row, in row order — the order someone works through the file. */
export function groupByRow(errors: BulkRowError[]): RowErrors[] {
  const byRow = new Map<number, BulkRowError[]>();
  for (const e of errors) byRow.set(e.row, [...(byRow.get(e.row) ?? []), e]);
  return [...byRow.entries()].sort(([a], [b]) => a - b).map(([row, errs]) => ({ row, errors: errs }));
}
