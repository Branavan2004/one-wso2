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

// The All Employees table: the People App's nine columns, server-side sort
// and paging, and a row that opens the employee's record.

import type { JSX } from "react";
import {
  Box,
  Button,
  Chip,
  Link,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { Link as RouterLink, useNavigate } from "react-router";
import { formatProfileDate, fullName } from "@features/my/api/derive";
import EmployeeAvatar from "@features/my/my-team/components/EmployeeAvatar";
import { employeeStatusMeta } from "@features/my/my-team/util/employeeStatus";
import type { SortableField } from "@features/my/my-team/util/teamSearch";
import type { Employee } from "../api/peopleOpsTypes";
import { employeeDetailPath } from "../reports/reportRoutes";
import { DIRECTORY_PAGE_SIZES, type DirectoryPageSize, type DirectorySort } from "./directoryState";

interface Column {
  label: string;
  /** The backend sort field; absent where the backend can't sort (it 400s). */
  sortField?: SortableField;
  width?: number;
  cell: (e: Employee) => JSX.Element | string;
}

const textOrNa = (value: string | null | undefined) => (value && value.trim() ? value : "N/A");

// A long value is cut short with its whole text on hover, as in the People App.
function Clipped({ text }: { text: string }) {
  return (
    <Tooltip title={text} enterDelay={600}>
      <Box component="span" sx={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {text}
      </Box>
    </Tooltip>
  );
}

const COLUMNS: Column[] = [
  { label: "Employee ID", sortField: "employeeId", width: 110, cell: (e) => e.employeeId },
  {
    label: "Employee",
    sortField: "fullName",
    width: 200,
    cell: (e) => (
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
        <EmployeeAvatar employee={e} size={28} />
        {/* A real link, so the row opens by keyboard and in a new tab too. */}
        <Link
          component={RouterLink}
          to={employeeDetailPath(e.employeeId)}
          underline="hover"
          color="inherit"
          sx={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
        >
          {fullName(e) || e.employeeId}
        </Link>
      </Box>
    ),
  },
  { label: "Email", sortField: "workEmail", width: 190, cell: (e) => <Clipped text={e.workEmail} /> },
  { label: "Team", sortField: "team", width: 130, cell: (e) => <Clipped text={textOrNa(e.team)} /> },
  // The combined designation the backend sends, as the People App shows it.
  { label: "Designation", sortField: "designation", width: 170, cell: (e) => <Clipped text={textOrNa(e.designation)} /> },
  // Not sortable: the backend refuses this field (a People App bug).
  { label: "External designation", width: 140, cell: (e) => <Clipped text={textOrNa(e.externalDesignation)} /> },
  { label: "Start date", sortField: "startDate", width: 110, cell: (e) => formatProfileDate(e.startDate, "-") },
  {
    label: "Employment type",
    sortField: "employmentType",
    width: 130,
    cell: (e) => <Clipped text={textOrNa(e.employmentType)} />,
  },
  {
    label: "Status",
    sortField: "employeeStatus",
    width: 110,
    cell: (e) => {
      const meta = employeeStatusMeta(e.employeeStatus);
      return <Chip label={meta.label} color={meta.color} size="small" variant="outlined" sx={{ fontWeight: 600 }} />;
    },
  },
];

export default function EmployeeDirectoryTable({
  rows,
  total,
  page,
  pageSize,
  sort,
  isLoading,
  emptyState,
  onSort,
  onPageChange,
  onPageSizeChange,
}: {
  rows: Employee[];
  total: number;
  page: number;
  pageSize: DirectoryPageSize;
  sort: DirectorySort;
  isLoading: boolean;
  /** What an empty result says, and how to widen it. */
  emptyState: { message: string; action?: { label: string; onClick: () => void } };
  onSort: (field: SortableField) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: DirectoryPageSize) => void;
}) {
  const navigate = useNavigate();

  return (
    <Box>
      <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: 1, bgcolor: "background.paper" }}>
        <Table size="small" sx={{ tableLayout: "fixed", minWidth: 1200 }}>
          <TableHead>
            <TableRow>
              {COLUMNS.map((col) => (
                <TableCell key={col.label} sx={{ fontWeight: 700, width: col.width }}>
                  {col.sortField ? (
                    <TableSortLabel
                      active={sort.field === col.sortField}
                      direction={sort.field === col.sortField ? (sort.order === "ASC" ? "asc" : "desc") : "asc"}
                      onClick={() => onSort(col.sortField as SortableField)}
                    >
                      {col.label}
                    </TableSortLabel>
                  ) : (
                    col.label
                  )}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading ? (
              Array.from({ length: Math.min(pageSize, 10) }).map((_, i) => (
                <TableRow key={`skeleton-${i}`}>
                  {COLUMNS.map((col) => (
                    <TableCell key={col.label}>
                      <Skeleton variant="text" width="70%" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={COLUMNS.length} sx={{ borderBottom: 0 }}>
                  <Box sx={{ textAlign: "center", py: 5 }}>
                    <Typography sx={{ fontSize: 13, color: "text.disabled", mb: emptyState.action ? 1.5 : 0 }}>
                      {emptyState.message}
                    </Typography>
                    {emptyState.action && (
                      <Button size="small" variant="outlined" onClick={emptyState.action.onClick}>
                        {emptyState.action.label}
                      </Button>
                    )}
                  </Box>
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.employeeId}
                  hover
                  // The whole row opens the record, as in the People App and
                  // the report tables. The name stays a real link, for the
                  // keyboard and for opening in a new tab, so the row leaves
                  // alone a click on a link (it navigates already: handling it
                  // too would push two history entries) and a middle or
                  // modified click (meant for a new tab or window).
                  onClick={(event) => {
                    if (event.defaultPrevented) return;
                    if (event.button !== 0) return;
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    if ((event.target as HTMLElement).closest("a")) return;
                    navigate(employeeDetailPath(row.employeeId));
                  }}
                  sx={{ cursor: "pointer" }}
                >
                  {COLUMNS.map((col) => (
                    <TableCell key={col.label} sx={{ overflow: "hidden" }}>
                      {col.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {total > 0 && (
        <TablePagination
          component="div"
          count={total}
          page={page}
          rowsPerPage={pageSize}
          rowsPerPageOptions={[...DIRECTORY_PAGE_SIZES]}
          onPageChange={(_, next) => onPageChange(next)}
          onRowsPerPageChange={(event) => onPageSizeChange(Number(event.target.value) as DirectoryPageSize)}
        />
      )}
    </Box>
  );
}
