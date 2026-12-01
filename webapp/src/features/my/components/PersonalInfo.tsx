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

import { useMemo, useState, type HTMLAttributes } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import ConfirmChangesDialog from "@features/people-ops/employees/ConfirmChangesDialog";
import { NO_VALUE, type ChangeRow } from "@features/people-ops/employees/changeRows";
import { useEditingState } from "@features/people-ops/employees/sectionLock";
import { GENDER_OPTIONS } from "../api/orgTypes";
import { COUNTRIES } from "../util/countries";
import { TITLES } from "../util/titles";
import { humanizeHttpError } from "@api/http";
import ConfirmationDialog, { type ConfirmationContent } from "@components/confirmation-dialog/ConfirmationDialog";
import { isEmailAddress } from "../util/emailAddress";
import { isPhoneNumber } from "../util/phoneNumber";
import { CONFIRM_DISCARD, CONFIRM_SAVE } from "./confirmations";
import { useNotifications } from "@context/notifications/NotificationsContext";
import type { EmployeePersonalInfo, UpdatePersonalInfoPayload } from "../api/types";
import { ageFromDob, display, formatProfileDate } from "../api/derive";
import { useUpdatePersonalInfo } from "../api/useUpdatePersonalInfo";
import EditToggle from "./EditToggle";
import FieldGrid, { type FieldDef } from "./FieldGrid";
import { withFieldHistory, type FieldHistoryRenderer } from "./fieldHistory";

// Scalar fields the current (non-admin) user can update via PATCH
// /employees/{id}/personal-info. Emergency contacts live in their own
// component (EmergencyContacts.tsx) which hits the same endpoint but only
// sends the emergencyContacts field.
type EditableKey =
  | "personalEmail"
  | "personalPhone"
  | "residentNumber"
  | "postalCode"
  | "addressLine1"
  | "addressLine2"
  | "city"
  | "stateOrProvince"
  | "country";

// The identity fields — People Ops' to change, on someone else's record.
type IdentityKey = "title" | "firstName" | "lastName" | "fullName" | "nicOrPassport" | "dob" | "gender" | "nationality";
const IDENTITY_KEYS: IdentityKey[] = ["title", "firstName", "lastName", "nicOrPassport", "fullName", "dob", "gender", "nationality"];
type FormKey = EditableKey | IdentityKey;

type FormState = Record<FormKey, string>;


// Personal info block. Identity fields (admin-only) sit up top labelled
// "Personal details (restricted)". Contact/address flips between a
// read-only FieldGrid and controlled text inputs via the top-right Edit /
// Cancel edit toggle. Save/Discard bar at the bottom in edit mode.
//
// `viewOnly` renders the card without any way into edit mode — used by the
// People Ops employee detail page, which shows a colleague's profile. Named
// `viewOnly` rather than `readOnly` only because a local `readOnly` field
// list already exists below and shadowing it would read badly.
export default function PersonalInfo({
  personalInfo,
  employeeId,
  isLoading,
  viewOnly = false,
  canEditIdentity = false,
  locked = false,
  onEditingChange,
  fieldHistory,
}: {
  personalInfo?: EmployeePersonalInfo;
  employeeId?: string;
  isLoading?: boolean;
  viewOnly?: boolean;
  /**
   * People Ops on someone else's record: the identity fields can be changed
   * too, the country is picked from the People App's list, and the save
   * lists each change before it's made.
   */
  canEditIdentity?: boolean;
  /** Another section of the record is being edited — one at a time. */
  locked?: boolean;
  onEditingChange?: (editing: boolean) => void;
  /** Each field's history control, on someone else's record; absent on your own. */
  fieldHistory?: FieldHistoryRenderer;
}) {
  const initial = useMemo<FormState>(() => toFormState(personalInfo), [personalInfo]);
  const [form, setForm] = useState<FormState>(initial);
  // What the edit opened with — the record, plus a full name offered for one
  // that has none (see withFullName) — so closing asks first only when the
  // admin has changed something themselves.
  const [opened, setOpened] = useState<FormState>(initial);
  const [editing, setEditing] = useEditingState(onEditingChange);
  const [confirmingChanges, setConfirmingChanges] = useState(false);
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

  if (!personalInfo) {
    return (
      <Card variant="outlined" sx={{ p: 2 }}>
        {isLoading ? (
          <Stack spacing={1.5}>
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} variant="rectangular" height={38} sx={{ borderRadius: 1 }} />
            ))}
          </Stack>
        ) : (
          <Typography sx={{ fontSize: 13, color: "text.secondary", py: 1 }}>
            Personal information isn&apos;t available right now.
          </Typography>
        )}
      </Card>
    );
  }

  const p = personalInfo;
  // Dirty only when something would actually be sent. Comparing the raw
  // fields made an edit that only added spaces look like a change, though
  // the trimmed patch was empty — saving it sent {} and said "updated".
  const isDirty = Object.keys(buildPatch(initial, form, canEditIdentity)).length > 0;
  const validation = validate(form, initial, canEditIdentity);
  const hasValidationError = Object.values(validation).some(Boolean);
  const canSave = editing && isDirty && !hasValidationError && !mutation.isPending && Boolean(employeeId);

  const enterEdit = () => {
    const start = canEditIdentity ? withFullName(initial) : initial;
    setForm(start);
    setOpened(start);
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
    const changedSinceOpening = Object.keys(buildPatch(opened, form, canEditIdentity)).length > 0;
    if (!isDirty || !changedSinceOpening) discardEdit();
    else setConfirmation({ ...CONFIRM_DISCARD, confirmAction: discardEdit });
  };
  const submit = () => {
    if (!canSave) return;
    setError(null);
    mutation.mutate(buildPatch(initial, form, canEditIdentity), {
      onSuccess: () => {
        setEditing(false);
        showSuccess("Personal information updated");
      },
      onError: (err) => {
        const msg = humanizeHttpError(err);
        setError(msg);
        showError(msg);
      },
    });
  };

  const readOnly: FieldDef[] = [
    { label: "Title", value: display(p.title) },
    { label: "First name", value: display(p.firstName) },
    { label: "Last name", value: display(p.lastName) },
    { label: "Full name", value: display(p.fullName) },
    { label: "NIC", value: display(p.nicOrPassport) },
    { label: "Date of birth", value: formatProfileDate(p.dob) },
    { label: "Age", value: ageFromDob(p.dob) },
    { label: "Gender", value: display(p.gender) },
    { label: "Nationality", value: display(p.nationality) },
  ];

  const setScalar = (key: FormKey) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <Card variant="outlined" sx={{ p: 2, position: "relative" }}>
      {!viewOnly && (
        <Box sx={{ position: "absolute", top: 8, right: 8, zIndex: 1 }}>
          <EditToggle
            editing={editing}
            onEnter={enterEdit}
            onCancel={askDiscard}
            canEdit={Boolean(employeeId) && !locked}
            lockedReason={locked ? "Finish editing the other section first" : undefined}
            pending={mutation.isPending}
          />
        </Box>
      )}
      {editing && !canEditIdentity && (
        <Typography sx={{ fontSize: 11, color: "primary.dark", fontStyle: "italic", mb: 0.75 }}>
          Identity fields (name, DOB, gender, nationality, NIC) are managed by the people operations team.
        </Typography>
      )}
      {editing && canEditIdentity ? (
        // Clear of the corner's ✕.
        <Box sx={{ pt: 4 }}>
          <IdentityEditGrid form={form} onChange={setScalar} validation={validation} disabled={mutation.isPending} />
        </Box>
      ) : (
        <FieldGrid fields={editing ? readOnly : withFieldHistory(readOnly, AUDIT_FIELDS, fieldHistory)} />
      )}

      <Box sx={{ mt: 2.25 }}>
        {editing ? (
          <EditableGrid
            form={form}
            onScalarChange={setScalar}
            validation={validation}
            countries={canEditIdentity ? withValue(COUNTRIES, initial.country) : undefined}
            // Locked while saving, as in the People App: anything typed now
            // wouldn't be sent, and would vanish when the card closes.
            disabled={mutation.isPending}
          />
        ) : (
          <ReadOnlyContactGrid form={form} fieldHistory={fieldHistory} />
        )}
      </Box>

      {editing && (
        <>
          {error && (
            <Alert severity="error" sx={{ mt: 2, fontSize: 12.5 }}>
              {error}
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
              onClick={() =>
                canEditIdentity ? setConfirmingChanges(true) : setConfirmation({ ...CONFIRM_SAVE, confirmAction: submit })
              }
              disabled={!canSave}
            >
              {mutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          </Stack>
        </>
      )}
      <ConfirmationDialog content={confirmation} onClose={() => setConfirmation(null)} />
      {canEditIdentity && (
        <ConfirmChangesDialog
          open={confirmingChanges}
          section="Personal information"
          rows={personalChangeRows(initial, form)}
          onConfirm={() => {
            setConfirmingChanges(false);
            submit();
          }}
          onClose={() => setConfirmingChanges(false)}
        />
      )}
    </Card>
  );
}
// ---- helpers ---------------------------------------------------------------

function toFormState(p?: EmployeePersonalInfo): FormState {
  return {
    personalEmail: p?.personalEmail ?? "",
    personalPhone: p?.personalPhone ?? "",
    residentNumber: p?.residentNumber ?? "",
    postalCode: p?.postalCode ?? "",
    addressLine1: p?.addressLine1 ?? "",
    addressLine2: p?.addressLine2 ?? "",
    city: p?.city ?? "",
    stateOrProvince: p?.stateOrProvince ?? "",
    country: p?.country ?? "",
    title: p?.title ?? "",
    firstName: p?.firstName ?? "",
    lastName: p?.lastName ?? "",
    fullName: p?.fullName ?? "",
    nicOrPassport: p?.nicOrPassport ?? "",
    dob: (p?.dob ?? "").slice(0, 10),
    gender: p?.gender ?? "",
    nationality: p?.nationality ?? "",
  };
}

// Only send fields that actually changed; unchanged values are omitted.
//
// A cleared value goes as "", not null. The backend treats a field it is sent
// as null the same as one it is not sent — it leaves the column alone — and
// only "" sets it to NULL (updateEmployeePersonalInfo in people-app's
// db_queries.bal). Sending null showed "Personal information updated" while
// nothing had been cleared.
//
// Email, phone and resident number can't reach here empty once they were
// saved: validate() stops that, because the backend refuses "" for them.
function buildPatch(initial: FormState, current: FormState, withIdentity = false): UpdatePersonalInfoPayload {
  const patch: UpdatePersonalInfoPayload = {};
  const keys: FormKey[] = [
    "personalEmail",
    "personalPhone",
    "residentNumber",
    "postalCode",
    "addressLine1",
    "addressLine2",
    "city",
    "stateOrProvince",
    "country",
    ...(withIdentity ? IDENTITY_KEYS : []),
  ];
  // A personal email is stored lower-case, as the People App stores it, so
  // one address is never kept in two casings.
  const normal = (key: FormKey, value: string) => (key === "personalEmail" ? value.trim().toLowerCase() : value.trim());
  for (const key of keys) {
    const before = normal(key, initial[key] ?? "");
    const after = normal(key, current[key] ?? "");
    if (before === after) continue;
    patch[key] = after;
  }
  return patch;
}

// The backend has the final say and any 4xx message is surfaced verbatim;
// these only catch what it would refuse before a request is made. Email and
// phone numbers follow the backend's own patterns — see isEmailAddress and
// isPhoneNumber.

// people-app's limits (its personalInfoSchema in view/me/index.tsx), checked
// against the trimmed value because that is what buildPatch sends. The two
// phone limits are the backend's: people-app leaves them to it.
const MAX_LENGTHS: Partial<Record<EditableKey, { label: string; max: number }>> = {
  personalEmail: { label: "Personal email", max: 254 },
  personalPhone: { label: "Personal phone", max: 100 },
  residentNumber: { label: "Resident number", max: 100 },
  addressLine1: { label: "Address line 1", max: 255 },
  addressLine2: { label: "Address line 2", max: 255 },
  city: { label: "City", max: 100 },
  stateOrProvince: { label: "State / province", max: 100 },
  country: { label: "Country", max: 100 },
  postalCode: { label: "Postal code", max: 20 },
};

type ValidationErrors = Partial<Record<FormKey, string>>;

// The backend checks these three against a pattern that "" fails, so it
// refuses to empty them: once saved, one can be replaced but not removed.
const NOT_REMOVABLE: Partial<Record<EditableKey, string>> = {
  personalEmail: "Personal email",
  personalPhone: "Personal phone",
  residentNumber: "Resident number",
};

function validate(f: FormState, saved: FormState, withIdentity = false): ValidationErrors {
  const errors: ValidationErrors = {};
  // Checked only once changed, as the identity fields are: only what buildPatch
  // sends reaches the backend, so an old phone or email that wouldn't pass
  // today doesn't stop an address from being corrected.
  const sent = buildPatch(saved, f);
  const changed = (key: EditableKey) => key in sent;
  for (const [key, label] of Object.entries(NOT_REMOVABLE) as [EditableKey, string][]) {
    if (saved[key].trim() && !f[key].trim()) errors[key] = `${label} can't be removed, only changed`;
  }
  for (const [key, limit] of Object.entries(MAX_LENGTHS) as [EditableKey, { label: string; max: number }][]) {
    if (changed(key) && f[key].trim().length > limit.max) {
      errors[key] = `${limit.label} must be at most ${limit.max} characters`;
    }
  }
  const invalid = (key: keyof typeof NOT_REMOVABLE, ok: (value: string) => boolean) =>
    !errors[key] && changed(key) && f[key].trim() !== "" && !ok(f[key].trim());
  if (invalid("personalEmail", isEmailAddress)) errors.personalEmail = "Enter a valid email address";
  if (invalid("personalPhone", isPhoneNumber)) errors.personalPhone = "Enter a valid phone number";
  if (invalid("residentNumber", isPhoneNumber)) errors.residentNumber = "Enter a valid resident number";
  if (withIdentity) validateIdentity(f, saved, errors);
  return errors;
}

// people-app's personalInfoValidationSchema for the identity fields. Checked
// only once changed: only a changed field is sent, so an old value that
// wouldn't pass today doesn't stop an address from being corrected.
const IDENTITY_RULES: Record<IdentityKey, { label: string; max?: number }> = {
  title: { label: "Title" },
  firstName: { label: "First name", max: 100 },
  lastName: { label: "Last name", max: 100 },
  fullName: { label: "Full name", max: 255 },
  nicOrPassport: { label: "NIC/Passport", max: 20 },
  dob: { label: "Date of birth" },
  gender: { label: "Gender" },
  nationality: { label: "Nationality", max: 100 },
};

function validateIdentity(f: FormState, saved: FormState, errors: ValidationErrors) {
  for (const key of IDENTITY_KEYS) {
    const value = f[key].trim();
    if (value === saved[key].trim()) continue;
    const { label, max } = IDENTITY_RULES[key];
    if (!value) errors[key] = `${label} is required`;
    else if (max && value.length > max) errors[key] = `${label} must be at most ${max} characters`;
  }
  const nic = f.nicOrPassport.trim();
  if (!errors.nicOrPassport && nic && nic !== saved.nicOrPassport.trim() && !/^[A-Za-z0-9\- ]{5,20}$/.test(nic)) {
    errors.nicOrPassport = "NIC/Passport must contain only letters, numbers, hyphens, or spaces (5-20 characters)";
  }
  const gender = f.gender.trim();
  if (!errors.gender && gender && !(GENDER_OPTIONS as readonly string[]).includes(gender)) {
    errors.gender = "Invalid gender selected";
  }
}

const CHANGE_LABELS: Record<FormKey, string> = {
  title: "Title",
  firstName: "First name",
  lastName: "Last name",
  nicOrPassport: "NIC/Passport",
  fullName: "Full name",
  dob: "Date of birth",
  gender: "Gender",
  nationality: "Nationality",
  personalEmail: "Personal email",
  personalPhone: "Personal phone",
  residentNumber: "Resident number",
  addressLine1: "Address line 1",
  addressLine2: "Address line 2",
  city: "City",
  stateOrProvince: "State / province",
  country: "Country",
  postalCode: "Postal code",
};

/** People Ops' confirmation: each change, before → after. */
function personalChangeRows(initial: FormState, current: FormState): ChangeRow[] {
  const patch = buildPatch(initial, current, true) as Partial<Record<FormKey, string>>;
  const show = (key: FormKey, value: string) =>
    key === "dob" ? formatProfileDate(value, NO_VALUE) : value.trim() || NO_VALUE;
  return (Object.keys(patch) as FormKey[]).map((key) => ({
    label: CHANGE_LABELS[key],
    from: show(key, initial[key]),
    to: show(key, patch[key] ?? ""),
  }));
}

/**
 * A record with no full name is offered first + last for it when an admin
 * edits it, as the People App's editor did (decided 2026-11-27). It's a
 * change like any other: listed in the confirmation, and the admin's to
 * change or clear. A full name already on the record is never touched.
 */
function withFullName(f: FormState): FormState {
  if (f.fullName.trim()) return f;
  const offered = `${f.firstName.trim()} ${f.lastName.trim()}`.trim();
  return offered ? { ...f, fullName: offered } : f;
}

/** A list of choices that still offers the value already saved, if it isn't one of them. */
function withValue(options: readonly string[], value: string): string[] {
  const v = value.trim();
  return v && !options.includes(v) ? [...options, v] : [...options];
}


// ---- subcomponents ---------------------------------------------------------

function EditableGrid({
  form,
  onScalarChange,
  validation,
  countries,
  disabled,
}: {
  form: FormState;
  onScalarChange: (key: FormKey) => (e: React.ChangeEvent<HTMLInputElement>) => void;
  validation: ValidationErrors;
  /** Picked from this list when given, rather than typed. */
  countries?: string[];
  disabled: boolean;
}) {
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" },
        gap: "14px 22px",
      }}
    >
      <LabelledInput disabled={disabled} label="Personal email" value={form.personalEmail} onChange={onScalarChange("personalEmail")} error={validation.personalEmail} inputMode="email" />
      <LabelledInput disabled={disabled} label="Personal phone" value={form.personalPhone} onChange={onScalarChange("personalPhone")} error={validation.personalPhone} inputMode="tel" />
      <LabelledInput disabled={disabled} label="Resident number" value={form.residentNumber} onChange={onScalarChange("residentNumber")} error={validation.residentNumber} inputMode="tel" />
      {/* people-app's order: the address top to bottom, postal code last. */}
      <LabelledInput disabled={disabled} label="Address line 1" value={form.addressLine1} onChange={onScalarChange("addressLine1")} span={2} error={validation.addressLine1} />
      <LabelledInput disabled={disabled} label="Address line 2" value={form.addressLine2} onChange={onScalarChange("addressLine2")} span={2} error={validation.addressLine2} />
      <LabelledInput disabled={disabled} label="City" value={form.city} onChange={onScalarChange("city")} error={validation.city} />
      <LabelledInput disabled={disabled} label="State / province" value={form.stateOrProvince} onChange={onScalarChange("stateOrProvince")} error={validation.stateOrProvince} />
      <LabelledInput disabled={disabled} label="Country" value={form.country} onChange={onScalarChange("country")} error={validation.country} options={countries} />
      <LabelledInput disabled={disabled} label="Postal code" value={form.postalCode} onChange={onScalarChange("postalCode")} error={validation.postalCode} />
    </Box>
  );
}

function ReadOnlyContactGrid({ form, fieldHistory }: { form: FormState; fieldHistory?: FieldHistoryRenderer }) {
  const rows: FieldDef[] = [
    { label: "Personal email", value: display(form.personalEmail) },
    { label: "Personal phone", value: display(form.personalPhone) },
    { label: "Resident number", value: display(form.residentNumber) },
    { label: "Address line 1", value: display(form.addressLine1), span: 2 },
    { label: "Address line 2", value: display(form.addressLine2), span: 2 },
    { label: "City", value: display(form.city) },
    { label: "State / province", value: display(form.stateOrProvince) },
    { label: "Country", value: display(form.country) },
    { label: "Postal code", value: display(form.postalCode) },
  ];
  return <FieldGrid fields={withFieldHistory(rows, AUDIT_FIELDS, fieldHistory)} />;
}

// The personal_info_audit columns each label's history is kept under — the
// People App's AUDIT_FIELDS. Full name and age have none.
const AUDIT_FIELDS: Record<string, string> = {
  Title: "title",
  "First name": "first_name",
  "Last name": "last_name",
  NIC: "nic_or_passport",
  "Date of birth": "dob",
  Gender: "gender",
  Nationality: "nationality",
  "Personal email": "personal_email",
  "Personal phone": "personal_phone",
  "Resident number": "resident_number",
  "Address line 1": "address_line_1",
  "Address line 2": "address_line_2",
  City: "city",
  "State / province": "state_or_province",
  "Postal code": "postal_code",
  Country: "country",
};

function IdentityEditGrid({
  form,
  onChange,
  validation,
  disabled,
}: {
  form: FormState;
  onChange: (key: FormKey) => (e: React.ChangeEvent<HTMLInputElement>) => void;
  validation: ValidationErrors;
  disabled: boolean;
}) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" }, gap: "14px 22px" }}>
      {/* Each marked required, as the People App and onboarding mark them. */}
      <LabelledInput required disabled={disabled} label="Title" value={form.title} onChange={onChange("title")} error={validation.title} options={withValue(TITLES, form.title)} />
      <LabelledInput required disabled={disabled} label="First name" value={form.firstName} onChange={onChange("firstName")} error={validation.firstName} />
      <LabelledInput required disabled={disabled} label="Last name" value={form.lastName} onChange={onChange("lastName")} error={validation.lastName} />
      <LabelledInput required disabled={disabled} label="NIC/Passport" value={form.nicOrPassport} onChange={onChange("nicOrPassport")} error={validation.nicOrPassport} />
      <LabelledInput required disabled={disabled} label="Full name" value={form.fullName} onChange={onChange("fullName")} span={2} error={validation.fullName} />
      <LabelledInput required disabled={disabled} label="Date of birth" value={form.dob} onChange={onChange("dob")} error={validation.dob} type="date" />
      <LabelledInput
        required
        disabled={disabled}
        label="Gender"
        value={form.gender}
        onChange={onChange("gender")}
        error={validation.gender}
        options={withValue(GENDER_OPTIONS, form.gender)}
      />
      <LabelledInput required disabled={disabled} label="Nationality" value={form.nationality} onChange={onChange("nationality")} error={validation.nationality} />
    </Box>
  );
}

function LabelledInput({
  label,
  value,
  onChange,
  span,
  error,
  options,
  type,
  inputMode,
  required,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  span?: 1 | 2;
  error?: string;
  /** A pick list instead of free text. */
  options?: string[];
  type?: "date";
  /**
   * The keyboard a phone shows — as the People App's Me page had it. A hint
   * only: `type="email"` would also have the browser trim and check the
   * value, against the card's own rules.
   */
  inputMode?: "email" | "tel";
  /** Marked with a red `*` beside the label, and announced as required. */
  required?: boolean;
  disabled: boolean;
}) {
  return (
    <Box sx={{ gridColumn: span === 2 ? "span 2" : undefined }}>
      <Typography
        sx={{
          fontSize: 10.5,
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          color: "text.disabled",
          fontWeight: 600,
          mb: 0.375,
        }}
      >
        {label}
        {required && (
          <Box component="span" aria-hidden sx={{ color: "error.main", fontWeight: 700, ml: 0.25 }}>
            *
          </Box>
        )}
      </Typography>
      <TextField
        size="small"
        fullWidth
        value={value}
        onChange={onChange}
        disabled={disabled}
        error={Boolean(error)}
        helperText={error}
        select={Boolean(options)}
        type={type}
        // The visible label above is a Typography, not a <label>, so the
        // input is named here — otherwise a screen reader announces it bare.
        // A date is capped, or Chrome takes a six-digit year when typed.
        slotProps={{
          htmlInput: {
            "aria-label": label,
            "aria-required": required || undefined,
            inputMode,
            ...(type === "date" && { max: "9999-12-31" }),
          },
          // A pick list's visible box is what's announced, so it's named too.
          ...(options && { select: { SelectDisplayProps: { "aria-label": label } as HTMLAttributes<HTMLDivElement> } }),
        }}
      >
        {options?.map((option) => (
          <MenuItem key={option} value={option}>
            {option}
          </MenuItem>
        ))}
      </TextField>
    </Box>
  );
}
