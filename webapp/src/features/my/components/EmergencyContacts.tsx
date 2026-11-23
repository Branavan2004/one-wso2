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

import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  IconButton,
  Tooltip,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { humanizeHttpError } from "@api/http";
import ConfirmationDialog, { type ConfirmationContent } from "@components/confirmation-dialog/ConfirmationDialog";
import { isPhoneNumber } from "../util/phoneNumber";
import { CONFIRM_DISCARD, CONFIRM_SAVE } from "./confirmations";
import { useNotifications } from "@context/notifications/NotificationsContext";
import type { EmergencyContact } from "../api/types";
import { display } from "../api/derive";
import { useUpdatePersonalInfo } from "../api/useUpdatePersonalInfo";
import EditToggle from "./EditToggle";
import Pager from "@features/people-ops/components/Pager";

// Read mode paginates 2 rows per page; edit mode shows all rows so the
// user can work across their whole list without being interrupted by
// paging.
const READ_PAGE_SIZE = 2;

// people-app's rules (the emergencyContacts part of its personalInfoSchema).
// The backend enforces none of them — no cap on contacts, no lengths — so
// they hold only because both screens apply them.
const MAX_CONTACTS = 4;
const NAME_MAX = 100;
const RELATIONSHIP_MAX = 50;
const MAX_CONTACTS_NOTE = `Maximum ${MAX_CONTACTS} emergency contacts reached.`;

// Client-side row wrapper. Because the backend's EmergencyContact has no
// stable identifier, we assign a synthetic `_id` at normalize / addContact
// time so React can key rows by identity — not by array index. Keying by
// index was breaking focus/IME composition every time a middle row was
// deleted (the surviving row inherited the removed row's DOM node).
// The `_id` is stripped from the payload before it ships to the backend.
interface EmergencyContactRow extends EmergencyContact {
  _id: string;
}

// Monotonic client-side row id. Only used as a React key; never persisted,
// never sent to the backend.
let _rowIdCounter = 0;
function nextRowId(): string {
  _rowIdCounter += 1;
  return `ec-${_rowIdCounter}`;
}

// Emergency contacts card. Uses the same backend endpoint as PersonalInfo
// (PATCH /employees/{id}/personal-info) but only sends the emergencyContacts
// field. Backend replaces the whole array atomically, so a Save here rewrites
// the full list — deletes, edits, and adds all fold into one request.
//
// `viewOnly` drops the edit affordance entirely — see the same prop on
// PersonalInfo. Used by the People Ops employee detail page.
export default function EmergencyContacts({
  contacts,
  employeeId,
  isLoading,
  viewOnly = false,
  locked = false,
  onEditingChange,
}: {
  contacts?: EmergencyContact[];
  employeeId?: string;
  isLoading?: boolean;
  viewOnly?: boolean;
  /** Another section of the record is being edited — one at a time. */
  locked?: boolean;
  onEditingChange?: (editing: boolean) => void;
}) {
  const initial = useMemo<EmergencyContactRow[]>(() => normalize(contacts), [contacts]);
  const [form, setForm] = useState<EmergencyContactRow[]>(initial);
  const [editing, setEditingState] = useState(false);
  const setEditing = (value: boolean) => {
    setEditingState(value);
    onEditingChange?.(value);
  };
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<ConfirmationContent | null>(null);
  const mutation = useUpdatePersonalInfo(employeeId);
  const { showSuccess, showError } = useNotifications();

  // Outside an edit, the form follows the latest saved details.
  const [prevInitial, setPrevInitial] = useState(initial);
  const [prevEditing, setPrevEditing] = useState(editing);
  if (prevInitial !== initial || prevEditing !== editing) {
    setPrevInitial(initial);
    setPrevEditing(editing);
    if (!editing) setForm(initial);
  }

  if (!contacts && isLoading) {
    return (
      <Card variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={1.5}>
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} variant="rectangular" height={38} sx={{ borderRadius: 1 }} />
          ))}
        </Stack>
      </Card>
    );
  }

  // Compared as they would be saved — trimmed, an empty telephone as none —
  // so only a change that would reach the backend counts. Comparing the raw
  // rows made a telephone typed and deleted again ("" against null) look
  // like an edit, and saving it reported "updated" for nothing.
  const isDirty =
    JSON.stringify(form.map(toSaved)) !== JSON.stringify(initial.map(toSaved));
  // "At least one" is not checked here: the last row's Remove is disabled
  // (see EditRow), so a list can't be emptied, only left empty.
  const problem = isDirty ? contactsProblem(form) : null;
  const canSave =
    editing && isDirty && !problem && !mutation.isPending && Boolean(employeeId);
  const atMax = form.length >= MAX_CONTACTS;

  const enterEdit = () => {
    setForm(initial);
    setError(null);
    setEditing(true);
  };
  const discardEdit = () => {
    setForm(initial);
    setError(null);
    setEditing(false);
  };
  // Both ways out of an edit — Discard changes and the corner ✕ — throw it
  // away, so both ask first when there is something to lose.
  const askDiscard = () => {
    if (!isDirty) discardEdit();
    else setConfirmation({ ...CONFIRM_DISCARD, confirmAction: discardEdit });
  };
  const submit = () => {
    if (!canSave) return;
    setError(null);
    mutation.mutate(
      {
        emergencyContacts: form.map(toSaved),
      },
      {
        onSuccess: () => {
          setEditing(false);
          showSuccess("Emergency contacts updated");
        },
        onError: (err) => {
          const msg = humanizeHttpError(err);
          setError(msg);
          showError(msg);
        },
      },
    );
  };

  const pageCount = Math.max(1, Math.ceil(form.length / READ_PAGE_SIZE));
  const clampedPage = Math.min(page, pageCount - 1);
  const visible = editing
    ? form
    : form.slice(clampedPage * READ_PAGE_SIZE, (clampedPage + 1) * READ_PAGE_SIZE);

  const addContact = () =>
    setForm((f) => [
      ...f,
      { _id: nextRowId(), name: "", relationship: "", telephone: null, mobile: "" },
    ]);

  // Show per-field red border on required-and-empty fields as soon as the
  // form is dirty — so when Save disables, the user can see *which*
  // fields need attention (previously they only saw a greyed-out button).
  const showRowErrors = isDirty;

  return (
    <Card variant="outlined" sx={{ p: 2, position: "relative" }}>
      {/* Floating top-right cluster: pager (read mode only) + pencil/close.
          Sits in line with the first row of content instead of a full-width
          header row. */}
      <Box
        sx={{
          position: "absolute",
          top: 8,
          right: 8,
          display: "flex",
          alignItems: "center",
          gap: 0.75,
          zIndex: 1,
        }}
      >
        {!editing && form.length > READ_PAGE_SIZE && (
          <Pager
            total={form.length}
            page={clampedPage}
            pageCount={pageCount}
            onPrev={() => setPage((p) => Math.max(0, p - 1))}
            onNext={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
          />
        )}
        {!viewOnly && (
          <EditToggle
            editing={editing}
            canEdit={Boolean(employeeId) && !locked}
            lockedReason={locked ? "Finish editing the other section first" : undefined}
            pending={mutation.isPending}
            onEnter={enterEdit}
            onCancel={askDiscard}
          />
        )}
      </Box>

      {/* people-app's "(2/4)" beside its heading: how full the list is, as
          it changes during an edit. */}
      <Typography sx={{ fontSize: 11.5, color: "text.secondary", fontWeight: 600, mb: 0.5 }}>
        {form.length}/{MAX_CONTACTS} contacts
      </Typography>
      {editing && <RequiredLegend />}
      {form.length > 0 && <GridHeader showRequired={editing} />}

      {form.length === 0 ? (
        <Typography sx={{ fontSize: 12.5, color: "text.disabled", py: 1.25 }}>
          No emergency contacts added yet.
        </Typography>
      ) : editing ? (
        visible.map((c, idx) => (
          <EditRow
            key={c._id}
            contact={c}
            showErrors={showRowErrors}
            onChange={(updated) =>
              setForm((f) => f.map((x) => (x._id === c._id ? { ...updated, _id: c._id } : x)))
            }
            onRemove={() => setForm((f) => f.filter((x) => x._id !== c._id))}
            canRemove={form.length > 1}
            last={idx === visible.length - 1}
          />
        ))
      ) : (
        visible.map((c, idx) => (
          <ReadRow key={c._id} contact={c} last={idx === visible.length - 1} />
        ))
      )}

      {editing && (
        <Stack direction="row" alignItems="center" spacing={1.25} sx={{ mt: 1.25 }}>
          <Button
            variant="outlined"
            size="small"
            onClick={addContact}
            disabled={atMax}
            startIcon={<PlusIcon />}
            sx={{
              fontSize: 12,
              fontWeight: 600,
              borderStyle: "dashed",
              borderColor: "primary.main",
              color: "primary.main",
              "&:hover": { bgcolor: "primary.light", borderStyle: "solid" },
            }}
          >
            Add contact
          </Button>
          {atMax && (
            <Typography sx={{ fontSize: 12, color: "text.secondary" }}>{MAX_CONTACTS_NOTE}</Typography>
          )}
        </Stack>
      )}

      {editing && (
        <>
          {(error || problem) && (
            <Alert severity={error ? "error" : "warning"} sx={{ mt: 2, fontSize: 12.5 }}>
              {error ?? problem}
            </Alert>
          )}
          <Stack
            direction="row"
            spacing={1}
            justifyContent="flex-end"
            sx={{ mt: 2.25, pt: 1.75, borderTop: 1, borderColor: "divider" }}
          >
            <Button variant="outlined" size="small" onClick={askDiscard} disabled={mutation.isPending}>
              Discard changes
            </Button>
            <Button
              variant="contained"
              size="small"
              // Asked first, as people-app asks — see CONFIRM_SAVE.
              onClick={() => setConfirmation({ ...CONFIRM_SAVE, confirmAction: submit })}
              disabled={!canSave}
            >
              {mutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          </Stack>
        </>
      )}
      <ConfirmationDialog content={confirmation} onClose={() => setConfirmation(null)} />
    </Card>
  );
}

// ---- helpers ---------------------------------------------------------------

function normalize(contacts?: EmergencyContact[]): EmergencyContactRow[] {
  return (contacts ?? []).map((c) => ({
    _id: nextRowId(),
    name: c.name ?? "",
    relationship: c.relationship ?? "",
    telephone: c.telephone ?? null,
    mobile: c.mobile ?? "",
  }));
}

/** A row as it is sent to the backend: no client id, trimmed, empty telephone as null. */
function toSaved(c: EmergencyContactRow): EmergencyContact {
  return {
    name: c.name.trim(),
    relationship: c.relationship.trim(),
    telephone: c.telephone && c.telephone.trim() !== "" ? c.telephone.trim() : null,
    mobile: c.mobile.trim(),
  };
}

function rowIsIncomplete(c: EmergencyContact): boolean {
  return !c.name.trim() || !c.relationship.trim() || !c.mobile.trim();
}

// The telephone is optional: only a filled-in one is checked.
function hasBadTelephone(c: EmergencyContact): boolean {
  const telephone = (c.telephone ?? "").trim();
  return telephone !== "" && !isPhoneNumber(telephone);
}

// The first thing stopping a save, or null when there is nothing. One at a
// time, in the order a person would fix them.
function contactsProblem(rows: EmergencyContact[]): string | null {
  if (rows.length > MAX_CONTACTS) return `Remove contacts until there are ${MAX_CONTACTS} or fewer to save.`;
  if (rows.some(rowIsIncomplete)) return "Fill in every required field (name, relationship, mobile) to save.";
  if (rows.some((c) => !isPhoneNumber(c.mobile.trim()))) return "Invalid mobile number format";
  if (rows.some(hasBadTelephone)) return "Invalid telephone number format";
  if (rows.some((c) => c.name.trim().length > NAME_MAX)) return `Name must be at most ${NAME_MAX} characters`;
  if (rows.some((c) => c.relationship.trim().length > RELATIONSHIP_MAX))
    return `Relationship must be at most ${RELATIONSHIP_MAX} characters`;
  return null;
}


// ---- subcomponents ---------------------------------------------------------

// Emergency-contact column headers. Red asterisks appear only when
// showRequired is true (edit mode) — asterisks mean "required" which is
// meaningless when the row is read-only.
function GridHeader({ showRequired }: { showRequired: boolean }) {
  const cols: Array<{ label: string; required: boolean }> = [
    { label: "Name", required: true },
    { label: "Relationship", required: true },
    { label: "Telephone", required: false },
    { label: "Mobile", required: true },
  ];
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "1.4fr 1fr 1fr 1fr 28px",
        gap: 1,
        pb: 0.5,
      }}
    >
      {cols.map((c) => (
        <Typography
          key={c.label}
          sx={{
            fontSize: 10.5,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            color: "text.disabled",
            fontWeight: 600,
            px: 0.25,
          }}
        >
          {c.label}
          {showRequired && c.required && (
            <Box component="span" sx={{ color: "error.main", ml: 0.25 }} aria-hidden>
              *
            </Box>
          )}
        </Typography>
      ))}
      <span />
    </Box>
  );
}

function RequiredLegend() {
  return (
    <Typography
      sx={{ fontSize: 11, color: "text.disabled", fontStyle: "italic", mb: 0.5 }}
    >
      Fields marked{" "}
      <Box component="span" sx={{ color: "error.main", fontWeight: 700 }} aria-hidden>
        *
      </Box>{" "}
      are required.
    </Typography>
  );
}

function EditRow({
  contact,
  onChange,
  onRemove,
  canRemove,
  last,
  showErrors,
}: {
  contact: EmergencyContactRow;
  onChange: (updated: EmergencyContactRow) => void;
  onRemove: () => void;
  /** False on the only row: people-app keeps at least one contact. */
  canRemove: boolean;
  last: boolean;
  showErrors: boolean;
}) {
  // Only render the red-error state once the user has made changes AND the
  // field is empty when required, too long, or not a phone number. Suppresses
  // noise on rows that are brand-new-and-untouched, but still calls out
  // required-and-cleared.
  const nameError = showErrors && (!contact.name.trim() || contact.name.trim().length > NAME_MAX);
  const relError =
    showErrors && (!contact.relationship.trim() || contact.relationship.trim().length > RELATIONSHIP_MAX);
  const mobileError = showErrors && !isPhoneNumber(contact.mobile.trim());
  const telephoneError = showErrors && hasBadTelephone(contact);

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "1.4fr 1fr 1fr 1fr 28px",
        gap: 1,
        py: 1,
        alignItems: "center",
        borderBottom: last ? 0 : 1,
        borderColor: "divider",
      }}
    >
      <TextField
        size="small"
        value={contact.name}
        onChange={(e) => onChange({ ...contact, name: e.target.value })}
        placeholder="Full name"
        error={nameError}
        slotProps={{ htmlInput: { "aria-label": "Name" } }}
      />
      <TextField
        size="small"
        value={contact.relationship}
        onChange={(e) => onChange({ ...contact, relationship: e.target.value })}
        placeholder="e.g. Spouse"
        error={relError}
        slotProps={{ htmlInput: { "aria-label": "Relationship" } }}
      />
      <TextField
        size="small"
        value={contact.telephone ?? ""}
        onChange={(e) => onChange({ ...contact, telephone: e.target.value })}
        placeholder="Optional"
        error={telephoneError}
        slotProps={{ htmlInput: { "aria-label": "Telephone" } }}
      />
      <TextField
        size="small"
        value={contact.mobile}
        onChange={(e) => onChange({ ...contact, mobile: e.target.value })}
        error={mobileError}
        slotProps={{ htmlInput: { "aria-label": "Mobile" } }}
      />
      <Tooltip title={canRemove ? "Remove contact" : "At least one emergency contact is required"}>
        {/* A disabled button takes no pointer events, so the tooltip hangs
            off this wrapper instead. */}
        <span>
          <IconButton
            size="small"
            aria-label="Remove contact"
            onClick={onRemove}
            disabled={!canRemove}
            sx={{
              width: 26,
              height: 26,
              border: 1,
              borderColor: "divider",
              borderRadius: 0.75,
              color: "text.secondary",
              "&:hover": { color: "error.main", borderColor: "error.main" },
            }}
          >
            <TrashIcon />
          </IconButton>
        </span>
      </Tooltip>
    </Box>
  );
}

function ReadRow({ contact, last }: { contact: EmergencyContactRow; last: boolean }) {
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "1.4fr 1fr 1fr 1fr 28px",
        gap: 1,
        py: 1.1,
        alignItems: "center",
        borderBottom: last ? 0 : 1,
        borderColor: "divider",
        fontSize: 13,
      }}
    >
      <span>{display(contact.name)}</span>
      <span>{display(contact.relationship)}</span>
      <span>{display(contact.telephone)}</span>
      <span>{display(contact.mobile)}</span>
      <span />
    </Box>
  );
}

function PlusIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
      <line x1={12} y1={5} x2={12} y2={19} />
      <line x1={5} y1={12} x2={19} y2={12} />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a2 2 0 012-2h2a2 2 0 012 2v2" />
    </svg>
  );
}
