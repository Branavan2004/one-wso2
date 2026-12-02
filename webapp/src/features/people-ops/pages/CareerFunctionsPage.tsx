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

// Master Data → Career Functions, the People App's screen: the career
// functions on the left, the chosen one's designations on the right, and
// adding or changing either. Admin only.
//
// Designations from before every one had to belong to a career function are
// listed under "Unassigned", where they can be edited into one.

import { useState, type ReactNode } from "react";
import {
  Box,
  Button,
  Card,
  Chip,
  IconButton,
  InputAdornment,
  MenuItem,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { InboxIcon, PencilIcon, PlusIcon, SearchIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useNotifications } from "@context/notifications/NotificationsContext";
import PeopleOpsShell from "../components/PeopleOpsShell";
import {
  useAllCareerFunctions,
  useAllDesignations,
  useSaveCareerFunction,
  useSaveDesignation,
} from "../api/useMasterDataLists";
import NameStatusDialog from "../masterdata/NameStatusDialog";
import DesignationDialog from "../masterdata/DesignationDialog";
import { lastRealPage } from "../components/paging";
import {
  NAME_MAX_LENGTH,
  careerFunctionDeactivationBlocked,
  careerFunctionNameProblem,
  careerFunctionPatch,
  designationPatch,
  firstSelection,
  jobBandRange,
  showsUnassigned,
  sortDesignations,
  unassignedEmployeeCount,
  visibleCareerFunctions,
  visibleDesignations,
  type CareerFunction,
  type Designation,
  type DesignationSort,
  type DesignationSortKey,
  type StatusFilter,
} from "../masterdata/careerFunctions";

const PAGE_SIZES = [10, 25, 50];

export default function CareerFunctionsPage() {
  return (
    <PeopleOpsShell
      title="Career Functions"
      subtitle="The career functions and the designations in each — choose one to see its designations."
    >
      <CareerFunctions />
    </PeopleOpsShell>
  );
}

function CareerFunctions() {
  const careerFunctions = useAllCareerFunctions();
  const designations = useAllDesignations();
  const saveCareerFunction = useSaveCareerFunction();
  const saveDesignation = useSaveDesignation();
  const { showSuccess } = useNotifications();

  // undefined: nothing chosen yet — the first one is opened once both lists
  // are in; null: the unassigned designations; a number: that career function.
  const [chosen, setChosen] = useState<number | null | undefined>(undefined);
  const [cfDialog, setCfDialog] = useState<CareerFunction | "new" | null>(null);
  const [designationDialog, setDesignationDialog] = useState<Designation | "new" | null>(null);

  const allCfs = careerFunctions.data ?? [];
  const allDesignations = designations.data ?? [];
  const loaded = careerFunctions.isSuccess && designations.isSuccess;
  const selected = chosen !== undefined ? chosen : loaded ? firstSelection(allCfs, allDesignations) : undefined;
  const selectedCf = selected != null ? allCfs.find((cf) => cf.id === selected) : undefined;
  const isUnassigned = selected === null;
  const listed = selected === undefined ? [] : allDesignations.filter((d) => d.careerFunctionId === selected);
  const editingCf = cfDialog && cfDialog !== "new" ? cfDialog : null;
  const editingDesignation = designationDialog && designationDialog !== "new" ? designationDialog : undefined;

  const failed = careerFunctions.isError ? careerFunctions : designations.isError ? designations : null;

  return (
    <>
      {failed && (
        <ErrorNotice error={failed.error} onRetry={() => void failed.refetch()} sx={{ mb: 1.5 }}>
          Couldn&apos;t load the career functions.
        </ErrorNotice>
      )}
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "320px minmax(0, 1fr)" }, alignItems: "start" }}>
        <CareerFunctionList
          careerFunctions={allCfs}
          designations={allDesignations}
          isLoading={careerFunctions.isPending || designations.isPending}
          selected={selected}
          onSelect={setChosen}
          onAdd={() => setCfDialog("new")}
          onEdit={setCfDialog}
        />
        <DesignationPanel
          // A new career function starts the panel's own search and paging afresh.
          key={String(selected)}
          designations={listed}
          heading={isUnassigned ? "Unassigned" : (selectedCf?.careerFunction ?? "")}
          isUnassigned={isUnassigned}
          retired={Boolean(selectedCf && !selectedCf.isActive)}
          isLoading={!loaded}
          onAdd={() => setDesignationDialog("new")}
          onEdit={setDesignationDialog}
        />
      </Box>

      {cfDialog && (
        <NameStatusDialog
          title={editingCf ? `Edit career function: ${editingCf.careerFunction}` : "Add career function"}
          nameLabel="Career function name"
          nameMaxLength={NAME_MAX_LENGTH}
          initialName={editingCf?.careerFunction ?? ""}
          initialActive={editingCf?.isActive}
          offLabel="Inactive"
          nameProblem={(name) => careerFunctionNameProblem(name, allCfs, editingCf?.id)}
          blockedReason={(activeNow) => careerFunctionDeactivationBlocked(editingCf, activeNow)}
          onSave={async (name, isActive) => {
            if (editingCf) {
              await saveCareerFunction.mutateAsync({ id: editingCf.id, body: careerFunctionPatch(editingCf, name, isActive) });
              showSuccess("Career function updated");
            } else {
              await saveCareerFunction.mutateAsync({ body: { careerFunction: name } });
              showSuccess("Career function created");
            }
          }}
          onClose={() => setCfDialog(null)}
        />
      )}

      {designationDialog && (
        <DesignationDialog
          designation={editingDesignation}
          defaultCareerFunctionId={selectedCf?.isActive ? selectedCf.id : null}
          careerFunctions={allCfs}
          designations={allDesignations}
          onSave={async (draft) => {
            if (editingDesignation) {
              await saveDesignation.mutateAsync({ id: editingDesignation.id, body: designationPatch(editingDesignation, draft) });
              showSuccess("Designation updated");
            } else {
              await saveDesignation.mutateAsync({
                body: {
                  designation: draft.designation,
                  jobBand: draft.jobBand.trim() === "" ? null : Number(draft.jobBand),
                  careerFunctionId: draft.careerFunctionId as number,
                },
              });
              showSuccess("Designation created");
            }
          }}
          onClose={() => setDesignationDialog(null)}
        />
      )}
    </>
  );
}

function Toolbar({
  search,
  onSearch,
  status,
  onStatus,
  placeholder,
  label = placeholder,
  children,
}: {
  search: string;
  onSearch: (value: string) => void;
  status: StatusFilter;
  onStatus: (value: StatusFilter) => void;
  placeholder: string;
  /** The field's name for screen readers, when the placeholder is shortened to fit. */
  label?: string;
  children?: ReactNode;
}) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1, p: 1.5, borderBottom: 1, borderColor: "divider" }}>
      <TextField
        size="small"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        placeholder={placeholder}
        sx={{ flex: "1 1 160px" }}
        slotProps={{
          htmlInput: { "aria-label": label },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon size={16} />
              </InputAdornment>
            ),
            endAdornment: search ? (
              <InputAdornment position="end">
                <IconButton size="small" aria-label="Clear search" onClick={() => onSearch("")}>
                  <XIcon size={14} />
                </IconButton>
              </InputAdornment>
            ) : null,
          },
        }}
      />
      <Select
        size="small"
        value={status}
        onChange={(e) => onStatus(e.target.value as StatusFilter)}
        aria-label="Filter by status"
        sx={{ minWidth: 110 }}
      >
        <MenuItem value="all">All</MenuItem>
        <MenuItem value="active">Active</MenuItem>
        <MenuItem value="inactive">Inactive</MenuItem>
      </Select>
      {children}
    </Box>
  );
}

const employeesTitle = (n: number) => `${n} active ${n === 1 ? "employee or new joiner" : "employees or new joiners"}`;

function CareerFunctionList({
  careerFunctions,
  designations,
  isLoading,
  selected,
  onSelect,
  onAdd,
  onEdit,
}: {
  careerFunctions: CareerFunction[];
  designations: Designation[];
  isLoading: boolean;
  selected: number | null | undefined;
  onSelect: (id: number | null) => void;
  onAdd: () => void;
  onEdit: (cf: CareerFunction) => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const rows = visibleCareerFunctions(careerFunctions, search, status);
  const unassigned = showsUnassigned(designations, search);

  const row = (key: string, isSelected: boolean, label: ReactNode, count: number, onClick: () => void, action?: ReactNode) => (
    <Box
      key={key}
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        minHeight: 44,
        pl: 1.75,
        pr: 0.5,
        cursor: "pointer",
        borderBottom: 1,
        borderColor: "divider",
        borderLeft: 3,
        borderLeftColor: isSelected ? "primary.main" : "transparent",
        bgcolor: isSelected ? "action.selected" : undefined,
        "&:hover": { bgcolor: isSelected ? "action.selected" : "action.hover" },
        "&:last-of-type": { borderBottom: 0 },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>{label}</Box>
      <Typography
        title={employeesTitle(count)}
        sx={{ fontSize: 13, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}
      >
        {count}
      </Typography>
      <Box sx={{ width: 32, display: "flex", justifyContent: "center" }}>{action}</Box>
    </Box>
  );

  return (
    <Card variant="outlined" sx={{ overflow: "hidden" }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, minHeight: 52, borderBottom: 1, borderColor: "divider" }}>
        <Typography sx={{ fontWeight: 700, fontSize: 14 }}>Career functions</Typography>
        <Tooltip title="Add career function">
          <IconButton size="small" color="primary" aria-label="Add career function" onClick={onAdd}>
            <PlusIcon size={16} />
          </IconButton>
        </Tooltip>
      </Box>
      <Toolbar
        search={search}
        onSearch={setSearch}
        status={status}
        onStatus={setStatus}
        placeholder="Search functions"
        label="Search career functions"
      />
      <Box sx={{ display: "flex", px: 2, py: 0.75, borderBottom: 1, borderColor: "divider", bgcolor: "action.hover" }}>
        <Typography sx={{ flex: 1, fontSize: 12, color: "text.secondary" }}>Name</Typography>
        <Typography sx={{ fontSize: 12, color: "text.secondary", mr: 5 }}>Employees</Typography>
      </Box>
      <Box sx={{ maxHeight: { md: 560 }, overflowY: "auto" }}>
        {isLoading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <Box key={i} sx={{ px: 2, py: 1.25 }}>
              <Skeleton variant="text" width="70%" />
            </Box>
          ))
        ) : rows.length === 0 && !unassigned ? (
          <Typography sx={{ px: 2, py: 3, fontSize: 14, color: "text.secondary", textAlign: "center" }}>
            {careerFunctions.length ? "No career functions match." : "No career functions yet."}
          </Typography>
        ) : (
          <>
            {rows.map((cf) =>
              row(
                String(cf.id),
                selected === cf.id,
                <Typography
                  noWrap
                  title={cf.careerFunction}
                  sx={{
                    fontSize: 14,
                    fontWeight: selected === cf.id ? 600 : 400,
                    color: cf.isActive ? "text.primary" : "text.disabled",
                    textDecoration: cf.isActive ? "none" : "line-through",
                  }}
                >
                  {cf.careerFunction}
                </Typography>,
                cf.activeEmployeeCount,
                () => onSelect(cf.id),
                <Tooltip title={`Edit ${cf.careerFunction}`}>
                  <IconButton
                    size="small"
                    aria-label={`Edit ${cf.careerFunction}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(cf);
                    }}
                  >
                    <PencilIcon size={14} />
                  </IconButton>
                </Tooltip>,
              ),
            )}
            {unassigned &&
              row(
                "unassigned",
                selected === null,
                <Typography sx={{ fontSize: 14, fontStyle: "italic", color: "text.secondary" }}>Unassigned</Typography>,
                unassignedEmployeeCount(designations),
                () => onSelect(null),
              )}
          </>
        )}
      </Box>
    </Card>
  );
}

function DesignationPanel({
  designations,
  heading,
  isUnassigned,
  retired,
  isLoading,
  onAdd,
  onEdit,
}: {
  designations: Designation[];
  heading: string;
  isUnassigned: boolean;
  /** The chosen career function has been retired. */
  retired: boolean;
  isLoading: boolean;
  onAdd: () => void;
  onEdit: (d: Designation) => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<DesignationSort>(null);
  const [askedPage, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const rows = sortDesignations(visibleDesignations(designations, search, status), sort);
  const employees = rows.reduce((sum, d) => sum + d.activeEmployeeCount, 0);
  // An edit that moves a designation away can shrink the list past this page.
  const page = lastRealPage(askedPage, rows.length, pageSize);
  const pageRows = rows.slice(page * pageSize, page * pageSize + pageSize);
  // Held back while loading, so stale counts never sit above a skeleton.
  const figure = (value: string | number) => (isLoading ? "—" : value);

  // As on the Org Structure tabs: a first click sorts ascending, clicking the
  // same heading again reverses it, and either goes back to the first page.
  // Picking another career function remounts this panel, so the sort resets
  // with the search.
  const sortBy = (key: DesignationSortKey) => {
    setSort((prev) =>
      prev?.key === key ? { key, direction: prev.direction === "asc" ? "desc" : "asc" } : { key, direction: "asc" },
    );
    setPage(0);
  };
  const sortHeading = (key: DesignationSortKey, text: string, align: "left" | "right" | "center", width?: number) => (
    <TableCell
      sx={{ fontWeight: 700, width, whiteSpace: "nowrap" }}
      align={align}
      sortDirection={sort?.key === key ? sort.direction : false}
    >
      <TableSortLabel
        active={sort?.key === key}
        direction={sort?.key === key ? sort.direction : "asc"}
        onClick={() => sortBy(key)}
      >
        {text}
      </TableSortLabel>
    </TableCell>
  );

  return (
    <Card variant="outlined" sx={{ overflow: "hidden" }}>
      <Box sx={{ px: 2.5, pt: 2, pb: 1.5, borderBottom: 1, borderColor: "divider" }}>
        <Typography variant="overline" sx={{ color: "text.secondary", lineHeight: 1.5 }}>
          {isUnassigned ? "Designations" : "Career function"}
        </Typography>
        <Typography variant="h6" sx={{ fontWeight: 700 }}>
          {isLoading ? <Skeleton width={180} /> : heading || "—"}
        </Typography>
        <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
          {isLoading ? "—" : `${rows.length} designations · ${employees} employees`}
        </Typography>
      </Box>
      <Box sx={{ display: "flex", gap: 4, px: 2.5, py: 1.5, borderBottom: 1, borderColor: "divider" }}>
        {[
          ["Designations", figure(rows.length)],
          ["Employees", figure(employees)],
          ["Job bands", figure(jobBandRange(rows))],
        ].map(([label, value]) => (
          <Box key={label as string}>
            <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary" }}>
              {label}
            </Typography>
            <Typography sx={{ fontSize: 18, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
          </Box>
        ))}
      </Box>
      <Toolbar
        search={search}
        onSearch={(value) => {
          setSearch(value);
          setPage(0);
        }}
        status={status}
        onStatus={(value) => {
          setStatus(value);
          setPage(0);
        }}
        placeholder="Search designations"
      >
        {/* Every designation belongs to a career function: none is added to
            "Unassigned", nor to a retired career function. */}
        {!isUnassigned && (
          <Tooltip title={retired ? "Reactivate this career function to add designations to it" : ""}>
            <span>
              <Button variant="contained" startIcon={<PlusIcon size={16} />} onClick={onAdd} disabled={isLoading || retired}>
                Add designation
              </Button>
            </span>
          </Tooltip>
        )}
      </Toolbar>
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              {sortHeading("designation", "Designation", "left")}
              {sortHeading("jobBand", "Job band", "right", 110)}
              {sortHeading("employees", "Employees", "right", 170)}
              {sortHeading("status", "Status", "center", 110)}
              <TableCell sx={{ width: 60 }} />
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={5}>
                    <Skeleton variant="text" width="60%" />
                  </TableCell>
                </TableRow>
              ))
            ) : pageRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} sx={{ borderBottom: 0 }}>
                  <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, py: 5, color: "text.disabled" }}>
                    <InboxIcon size={32} />
                    <Typography variant="body2">No designations found.</Typography>
                  </Box>
                </TableCell>
              </TableRow>
            ) : (
              pageRows.map((d) => (
                <TableRow key={d.id} hover>
                  <TableCell sx={{ fontWeight: 500 }}>{d.designation}</TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {d.jobBand ?? "—"}
                  </TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {d.activeEmployeeCount}
                  </TableCell>
                  <TableCell align="center">
                    <Chip
                      label={d.isActive ? "Active" : "Inactive"}
                      size="small"
                      variant="outlined"
                      color={d.isActive ? "success" : "default"}
                      sx={{ fontWeight: 600 }}
                    />
                  </TableCell>
                  <TableCell align="center">
                    <Tooltip title={`Edit ${d.designation}`}>
                      <IconButton size="small" aria-label={`Edit ${d.designation}`} onClick={() => onEdit(d)}>
                        <PencilIcon size={15} />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
      {rows.length > PAGE_SIZES[0] && (
        <TablePagination
          component="div"
          count={rows.length}
          page={page}
          onPageChange={(_, next) => setPage(next)}
          rowsPerPage={pageSize}
          onRowsPerPageChange={(e) => {
            setPageSize(Number(e.target.value));
            setPage(0);
          }}
          rowsPerPageOptions={PAGE_SIZES}
        />
      )}
    </Card>
  );
}
