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
  Alert,
  Autocomplete,
  Avatar,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  InputAdornment,
  Paper,
  Skeleton,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { SearchIcon } from "@wso2/oxygen-ui-icons-react";
import { describeError } from "@api/errors";
import { useNotifications } from "@context/notifications/NotificationsContext";
import {
  useAddBudgetApprover,
  useBudgetApproverSettings,
  useChangeBudgetApprover,
  useDirectorySearch,
  useReferenceSettings,
} from "../../api/useProcurement";
import { MIN_DIRECTORY_QUERY } from "../../request-form/requestFormModel";
import type {
  BudgetApproverScopes,
  BudgetApproverSetting,
  Choice,
  Person,
  ReferenceKind,
  ReferenceSetting,
} from "../../types";

/** A person as the employee search lists them: their name, then their email in brackets. */
const personLabel = (person: Person): string => `${person.name} (${person.email})`;

/** The list's options, plus any saved code the list does not hold, which stays chosen and shows as its code. */
const withSaved = (list: Choice[], codes: string[]): Choice[] => [
  ...list,
  ...codes.filter((code) => !list.some((c) => c.value === code)).map((code) => ({ value: code, label: code })),
];

/** The options of one list as choices, switched-off ones included, so a saved scope keeps its name. */
const choicesOf = (options: ReferenceSetting[], kind: ReferenceKind): Choice[] =>
  options.filter((o) => o.kind === kind).map(({ code, label }) => ({ value: code, label }));

/** The options of one list that a checklist shows: those requesters are offered, and the ones already covered. */
const checklistChoicesOf = (options: ReferenceSetting[], kind: ReferenceKind, covered: string[]): Choice[] =>
  options
    .filter((o) => o.kind === kind && (o.isActive || covered.includes(o.code)))
    .map(({ code, label }) => ({ value: code, label }));

/** The label of the option with this code, or the code itself when the list does not have it. */
const labelOf = (list: Choice[], code: string): string => list.find((c) => c.value === code)?.label ?? code;

/** The first letters of the first two words of a name, for an avatar. */
const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

/** Labels as a phrase: "A", "A or B", "A, B or C". */
const joinWithOr = (labels: string[]): string =>
  labels.length < 2 ? labels.join("") : `${labels.slice(0, -1).join(", ")} or ${labels[labels.length - 1]}`;

const SHOWN_CHIPS = 2;

/** The first few scopes as chips, and the rest as a "+N" chip that names them on hover. */
function ScopeChips({ scopes }: { scopes: Choice[] }) {
  if (scopes.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        None
      </Typography>
    );
  }
  const rest = scopes.slice(SHOWN_CHIPS).map((scope) => scope.label);
  return (
    <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
      {scopes.slice(0, SHOWN_CHIPS).map((scope) => (
        <Chip key={scope.value} size="small" label={scope.label} />
      ))}
      {rest.length > 0 && (
        <Tooltip title={rest.join(", ")}>
          <Chip
            size="small"
            variant="outlined"
            label={`+${rest.length}`}
            aria-label={`${rest.length} more: ${rest.join(", ")}`}
          />
        </Tooltip>
      )}
    </Stack>
  );
}

/** A box of checkboxes for one list, with a count and a Select all that becomes Clear once everything is chosen. */
function ScopeChecklist({
  label,
  list,
  codes,
  disabled,
  onChange,
}: {
  label: string;
  list: Choice[];
  codes: string[];
  disabled: boolean;
  onChange: (codes: string[]) => void;
}) {
  const options = withSaved(list, codes);
  const all = options.length > 0 && codes.length === options.length;
  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="baseline">
        <Typography variant="subtitle2" component="span">
          {label}{" "}
          <Typography variant="caption" color="text.secondary" component="span">
            · {codes.length} of {options.length}
          </Typography>
        </Typography>
        <Button
          size="small"
          disabled={disabled || options.length === 0}
          onClick={() => onChange(all ? [] : options.map((o) => o.value))}
        >
          {all ? "Clear" : "Select all"}
        </Button>
      </Stack>
      <Box
        role="group"
        aria-label={label}
        sx={{ border: 1, borderColor: "divider", borderRadius: 1, height: 196, overflowY: "auto", px: 1.5, mt: 0.5 }}
      >
        <Stack>
          {options.map((o) => (
            <FormControlLabel
              key={o.value}
              label={o.label}
              disabled={disabled}
              control={
                <Checkbox
                  size="small"
                  checked={codes.includes(o.value)}
                  onChange={(_, checked) =>
                    onChange(checked ? [...codes, o.value] : codes.filter((code) => code !== o.value))
                  }
                />
              }
            />
          ))}
        </Stack>
      </Box>
    </Box>
  );
}

/** The pop-up for adding a budget approver, or changing one, which cannot be dismissed while a save runs. */
function ApproverForm({
  approver,
  referenceOptions,
  onClose,
}: {
  approver: BudgetApproverSetting | null;
  referenceOptions: ReferenceSetting[];
  onClose: () => void;
}) {
  const add = useAddBudgetApprover();
  const change = useChangeBudgetApprover();
  const { showSuccess } = useNotifications();
  const [chosen, setChosen] = useState<Person | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [isActive, setIsActive] = useState(approver?.isActive ?? true);
  const [scopes, setScopes] = useState<BudgetApproverScopes>({
    businessUnits: approver?.businessUnits ?? [],
    regions: approver?.regions ?? [],
  });
  const search = useDirectorySearch(query, false);
  const saving = add.isPending || change.isPending;
  const failure = add.error ?? change.error;
  const clearSaveError = () => {
    add.reset();
    change.reset();
  };
  const options = [...(search.data ?? []), ...(chosen ? [chosen] : [])].filter(
    (person, index, all) =>
      all.findIndex((other) => other.email.toLowerCase() === person.email.toLowerCase()) === index,
  );
  const person: { name: string; email: string } | null = approver ?? chosen;
  const hasScope = scopes.businessUnits.length + scopes.regions.length > 0;
  const unitChoices = choicesOf(referenceOptions, "BUSINESS_UNIT");
  const regionChoices = choicesOf(referenceOptions, "REGION");
  const covered = [
    ...scopes.businessUnits.map((code) => labelOf(unitChoices, code)),
    ...scopes.regions.map((code) => labelOf(regionChoices, code)),
  ];
  const offeredMessage = !hasScope
    ? "Choose at least one business unit or region, so there is someone for requesters to be offered this approver."
    : isActive
      ? `Requesters in ${joinWithOr(covered)} will be offered ${person?.name ?? "this person"} as a budget approver.`
      : `${person?.name ?? "This person"} is switched off, so requesters will not be offered them.`;
  const closeWithMessage = (message: string) => ({
    onSuccess: () => {
      showSuccess(message);
      onClose();
    },
  });
  const save = () => {
    if (approver)
      change.mutate(
        { id: approver.id, change: { isActive, ...scopes } },
        closeWithMessage(`${approver.name} was updated.`),
      );
    else if (chosen)
      add.mutate({ email: chosen.email, scopes }, closeWithMessage(`${chosen.name} is now a budget approver.`));
  };

  return (
    <Dialog open fullWidth maxWidth="md" onClose={() => !saving && onClose()}>
      <DialogTitle>{approver ? `Change ${approver.name}` : "Add a budget approver"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          {person ? (
            <Stack
              direction="row"
              spacing={1.5}
              alignItems="center"
              sx={{ border: 1, borderColor: "divider", borderRadius: 1, px: 1.5, py: 1 }}
            >
              <Avatar sx={{ width: 36, height: 36, fontSize: 13 }}>{initials(person.name)}</Avatar>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" fontWeight={500}>
                  {person.name}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {person.email}
                </Typography>
              </Box>
              {!approver && (
                <Button
                  size="small"
                  disabled={saving}
                  onClick={() => {
                    clearSaveError();
                    setChosen(null);
                  }}
                >
                  Change
                </Button>
              )}
            </Stack>
          ) : (
            <Autocomplete
              size="small"
              open={open && query.trim().length >= MIN_DIRECTORY_QUERY}
              onOpen={() => setOpen(true)}
              onClose={() => setOpen(false)}
              options={options}
              value={chosen}
              disabled={saving}
              loading={search.isFetching}
              getOptionLabel={personLabel}
              isOptionEqualToValue={(a, b) => a.email.toLowerCase() === b.email.toLowerCase()}
              filterOptions={(all) => all}
              noOptionsText="No matching employee"
              onChange={(_, next) => {
                clearSaveError();
                setChosen(next);
              }}
              onInputChange={(_, next, reason) => setQuery(reason === "input" ? next : "")}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Employee"
                  placeholder="Search by email"
                  slotProps={{ inputLabel: { ...params.InputLabelProps, shrink: true }, htmlInput: params.inputProps }}
                />
              )}
            />
          )}
          {search.isError && <Alert severity="error">{describeError(search.error)}</Alert>}
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2.5}>
            <ScopeChecklist
              label="Business units"
              list={checklistChoicesOf(referenceOptions, "BUSINESS_UNIT", approver?.businessUnits ?? [])}
              codes={scopes.businessUnits}
              disabled={saving}
              onChange={(businessUnits) => {
                clearSaveError();
                setScopes((s) => ({ ...s, businessUnits }));
              }}
            />
            <ScopeChecklist
              label="Regions"
              list={checklistChoicesOf(referenceOptions, "REGION", approver?.regions ?? [])}
              codes={scopes.regions}
              disabled={saving}
              onChange={(regions) => {
                clearSaveError();
                setScopes((s) => ({ ...s, regions }));
              }}
            />
          </Stack>
          <Alert severity="info" icon={false} sx={{ bgcolor: "action.hover" }}>
            {offeredMessage}
          </Alert>
          {approver && (
            <FormControlLabel
              control={
                <Switch
                  checked={isActive}
                  disabled={saving}
                  onChange={(_, checked) => {
                    clearSaveError();
                    setIsActive(checked);
                  }}
                />
              }
              label="Offered to requesters"
            />
          )}
          {failure && <Alert severity="error">{describeError(failure)}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" disabled={saving} onClick={onClose}>
          Cancel
        </Button>
        <Button variant="contained" disabled={saving || !hasScope || (!approver && !chosen)} onClick={save}>
          {saving ? "Saving…" : approver ? "Save changes" : "Add approver"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Which approvers the table shows: all of them, those requesters are offered, or those they are not. */
type OfferedFilter = "all" | "offered" | "off";

/** Who can be chosen as a budget approver on a request, and for which business units and regions. */
export default function BudgetApproversSettings() {
  const approvers = useBudgetApproverSettings();
  const reference = useReferenceSettings();
  const switchOffered = useChangeBudgetApprover();
  const { showSuccess } = useNotifications();
  const [editing, setEditing] = useState<BudgetApproverSetting | "new" | null>(null);
  const [search, setSearch] = useState("");
  const [offeredFilter, setOfferedFilter] = useState<OfferedFilter>("all");

  if (approvers.isError) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={() => void approvers.refetch()}>
            Retry
          </Button>
        }
      >
        {describeError(approvers.error)}
      </Alert>
    );
  }
  if (!approvers.data || (!reference.data && !reference.isError)) return <Skeleton variant="rounded" height={240} />;

  const unitChoices = choicesOf(reference.data ?? [], "BUSINESS_UNIT");
  const regionChoices = choicesOf(reference.data ?? [], "REGION");
  const openDialog = (target: BudgetApproverSetting | "new") => {
    switchOffered.reset();
    setEditing(target);
  };
  const offeredCount = approvers.data.filter((a) => a.isActive).length;
  const term = search.trim().toLowerCase();
  const rows = approvers.data.filter(
    (a) =>
      (offeredFilter === "all" || a.isActive === (offeredFilter === "offered")) &&
      (term === "" || a.name.toLowerCase().includes(term) || a.email.toLowerCase().includes(term)),
  );
  const saveOffered = (approver: BudgetApproverSetting, isActive: boolean) =>
    switchOffered.mutate(
      { id: approver.id, change: { isActive, businessUnits: approver.businessUnits, regions: approver.regions } },
      { onSuccess: () => showSuccess(`${approver.name} is ${isActive ? "now" : "no longer"} offered to requesters.`) },
    );

  return (
    <>
      {reference.isError && (
        <Alert
          severity="warning"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" onClick={() => void reference.refetch()}>
              Retry
            </Button>
          }
        >
          The business units and regions could not be loaded, so they show as codes, and approvers cannot be added or
          changed until they load. {describeError(reference.error)}
        </Alert>
      )}
      {switchOffered.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {describeError(switchOffered.error)}
        </Alert>
      )}
      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ mb: 2 }}>
        <TextField
          size="small"
          label="Search approvers"
          placeholder="Name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ width: 300 }}
          slotProps={{
            inputLabel: { shrink: true },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon size={16} />
                </InputAdornment>
              ),
            },
          }}
        />
        <ToggleButtonGroup
          size="small"
          exclusive
          value={offeredFilter}
          onChange={(_, next: OfferedFilter | null) => next && setOfferedFilter(next)}
          aria-label="Show"
        >
          <ToggleButton value="all">All {approvers.data.length}</ToggleButton>
          <ToggleButton value="offered">Offered {offeredCount}</ToggleButton>
          <ToggleButton value="off">Not offered {approvers.data.length - offeredCount}</ToggleButton>
        </ToggleButtonGroup>
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" disabled={!reference.data} onClick={() => openDialog("new")}>
          Add budget approver
        </Button>
      </Stack>
      {approvers.data.length === 0 ? (
        <Alert severity="info">There are no budget approvers yet.</Alert>
      ) : rows.length === 0 ? (
        <Alert severity="info">No budget approver matches.</Alert>
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
          <Table size="small" aria-label="Budget approvers">
            <TableHead>
              <TableRow>
                <TableCell>Approver</TableCell>
                <TableCell>Business units</TableCell>
                <TableCell>Regions</TableCell>
                <TableCell>Offered</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((approver) => (
                <TableRow key={approver.id} sx={approver.isActive ? undefined : { opacity: 0.65 }}>
                  <TableCell>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Avatar sx={{ width: 36, height: 36, fontSize: 13 }}>{initials(approver.name)}</Avatar>
                      <Box>
                        <Typography variant="body2" fontWeight={500}>
                          {approver.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {approver.email}
                        </Typography>
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <ScopeChips
                      scopes={approver.businessUnits.map((code) => ({
                        value: code,
                        label: labelOf(unitChoices, code),
                      }))}
                    />
                  </TableCell>
                  <TableCell>
                    <ScopeChips
                      scopes={approver.regions.map((code) => ({ value: code, label: labelOf(regionChoices, code) }))}
                    />
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={approver.isActive}
                      disabled={switchOffered.isPending}
                      slotProps={{ input: { role: "switch", "aria-label": `Offered to requesters, ${approver.name}` } }}
                      onChange={(_, checked) => saveOffered(approver, checked)}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={switchOffered.isPending || !reference.data}
                      aria-label={`Change ${approver.name}`}
                      onClick={() => openDialog(approver)}
                    >
                      Change
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {editing && reference.data && (
        <ApproverForm
          approver={editing === "new" ? null : editing}
          referenceOptions={reference.data}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
