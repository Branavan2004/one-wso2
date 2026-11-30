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

import { describe, expect, it } from "vitest";
import { HttpError } from "@api/http";
import { fileProblem, groupByRow, rowErrorsOf, summarizeCsv, templateCsv } from "./bulk";
import { OPTIONAL_COLUMNS, REQUIRED_COLUMNS, TEMPLATE_HEADERS } from "./bulkTemplate";

describe("the template", () => {
  it("has the People App's 37 columns and an example row", () => {
    const lines = templateCsv().split(/\r?\n/);
    expect(lines).toHaveLength(2);
    expect(lines[0].split(",")).toEqual([...TEMPLATE_HEADERS]);
    expect(lines[1]).toContain('"manager1@wso2.com,manager2@wso2.com"');
  });

  // The backend doesn't require a sub team; the People App said it did.
  it("asks for what the backend requires", () => {
    expect(REQUIRED_COLUMNS).toHaveLength(15);
    expect(REQUIRED_COLUMNS).not.toContain("subTeam");
    expect(OPTIONAL_COLUMNS).toContain("subTeam");
    expect(REQUIRED_COLUMNS.length + OPTIONAL_COLUMNS.length).toBe(37);
  });
});

describe("a chosen file", () => {
  it("must be a CSV of at most 5 MB", () => {
    expect(fileProblem({ name: "people.xlsx", size: 10 })).toBe("Only .csv files are supported.");
    expect(fileProblem({ name: "people.csv", size: 6 * 1024 * 1024 })).toBe("File too large (max 5 MB)");
    expect(fileProblem({ name: "People.CSV", size: 10 })).toBeNull();
  });

  // As ballerina/data.csv 0.8.2 numbers them (run against it): an empty or
  // spaces-only line isn't a row; a line of only commas is, though it's then
  // skipped as empty \u2014 so it doesn't count, but the rows after it move down one.
  it("counts its rows and names each, by the row number the backend uses", () => {
    const csv =
      "\uFEFFfirstName,lastName,workEmail\nJane,Perera,jane@example.com\n\n,,\n   \n" +
      "Sam,,sam@example.com\nAli,Khan,ali@example.com\n\n";
    expect(summarizeCsv(csv)).toEqual({ rowCount: 3, names: { 2: "Jane Perera", 4: "Sam", 5: "Ali Khan" } });
  });

  it("numbers rows the same with Windows line endings", () => {
    const csv = "firstName,lastName\r\nJane,Perera\r\n\r\n , \r\nSam,Silva\r\n";
    expect(summarizeCsv(csv)).toEqual({ rowCount: 2, names: { 2: "Jane Perera", 4: "Sam Silva" } });
  });

  it("has no rows when there's only a header, or nothing", () => {
    expect(summarizeCsv("firstName,lastName\n,\n")).toEqual({ rowCount: 0, names: {} });
    expect(summarizeCsv("")).toEqual({ rowCount: 0, names: {} });
  });
});

describe("the backend's verdict", () => {
  it("reads a refused file's rows, and nothing else as rows", () => {
    const rows = [{ row: 3, field: "team", message: "Unknown team" }];
    expect(rowErrorsOf(new HttpError("u", 400, JSON.stringify(rows)))).toEqual(rows);
    expect(rowErrorsOf(new HttpError("u", 400, JSON.stringify({ message: "CSV exceeds 100-row limit" })))).toBeNull();
    expect(rowErrorsOf(new HttpError("u", 500, JSON.stringify(rows)))).toBeNull();
  });

  it("groups them by row, in order", () => {
    const grouped = groupByRow([
      { row: 4, field: "a", message: "x" },
      { row: 2, field: "b", message: "y" },
      { row: 4, field: "c", message: "z" },
    ]);
    expect(grouped.map((g) => [g.row, g.errors.length])).toEqual([
      [2, 1],
      [4, 2],
    ]);
  });
});
