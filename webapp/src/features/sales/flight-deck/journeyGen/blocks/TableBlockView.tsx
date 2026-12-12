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

import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from "@wso2/oxygen-ui";
import type { TableRow as Row } from "../blockShapes";
import { PartSources } from "../SourceLinks";

/** A table of short texts, such as "Say" against "Instead of". */
export default function TableBlockView({ columns, rows }: { columns: string[]; rows: Row[] }) {
  return (
    <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: "10px" }}>
      <Table size="small">
        <TableHead>
          <TableRow>{columns.map((c, i) => <TableCell key={i} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row, r) => (
            <TableRow key={r}>
              {row.cells.map((cell, c) => (
                <TableCell key={c} sx={{ verticalAlign: "top", overflowWrap: "anywhere" }}>
                  {cell}
                  {c === row.cells.length - 1 && <PartSources numbers={row.sources} />}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
