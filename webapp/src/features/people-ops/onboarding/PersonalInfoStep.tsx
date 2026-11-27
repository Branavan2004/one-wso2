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

// Onboarding's first step: who the joiner is, how to reach them, and who to
// call in an emergency — the People App's Personal Info step.

import { Box, Button, IconButton, MenuItem, TextField, Tooltip, Typography } from "@wso2/oxygen-ui";
import { PlusIcon, TrashIcon } from "@wso2/oxygen-ui-icons-react";
import type { EmergencyContact } from "@features/my/api/types";
import { GENDER_OPTIONS } from "@features/my/api/orgTypes";
import { COUNTRIES } from "@features/my/util/countries";
import { TITLES } from "@features/my/util/titles";
import {
  MAX_CONTACTS,
  contactFieldProblems,
  contactListProblem,
  type ContactField,
} from "@features/my/util/emergencyContacts";
import FieldGroup from "../employees/FieldGroup";
import { updatePersonal, type PersonalDraft, type PersonalProblems } from "./onboarding";

const EMPTY_CONTACT: EmergencyContact = { name: "", relationship: "", telephone: "", mobile: "" };

export default function PersonalInfoStep({
  draft,
  onChange,
  errors,
}: {
  draft: PersonalDraft;
  onChange: (next: PersonalDraft) => void;
  /** The problems to show now — the wizard decides when each is due. */
  errors: PersonalProblems;
}) {
  const set = (patch: Partial<PersonalDraft>) => onChange(updatePersonal(draft, patch));
  type TextKey = Exclude<keyof PersonalProblems, "emergencyContacts">;

  const field = (
    key: TextKey,
    label: string,
    opts: {
      required?: boolean;
      options?: readonly string[];
      type?: "date";
      /** The keyboard a phone shows; a hint only, the value isn't checked by the browser. */
      inputMode?: "email" | "tel";
      span?: boolean;
      onBlur?: () => void;
    } = {},
  ) => (
    <TextField
      size="small"
      fullWidth
      required={opts.required}
      label={label}
      value={draft[key]}
      onChange={(e) => set({ [key]: e.target.value })}
      onBlur={opts.onBlur}
      error={Boolean(errors[key])}
      helperText={errors[key]}
      select={Boolean(opts.options)}
      type={opts.type}
      sx={opts.span ? { gridColumn: { md: "span 2" } } : undefined}
      slotProps={
        opts.type === "date"
          ? { inputLabel: { shrink: true }, htmlInput: { max: "9999-12-31" } }
          : opts.inputMode
            ? { htmlInput: { inputMode: opts.inputMode } }
            : undefined
      }
    >
      {opts.options?.map((o) => (
        <MenuItem key={o} value={o}>
          {o}
        </MenuItem>
      ))}
    </TextField>
  );

  const contacts = draft.emergencyContacts;
  const setContact = (index: number, patch: Partial<EmergencyContact>) =>
    set({ emergencyContacts: contacts.map((c, i) => (i === index ? { ...c, ...patch } : c)) });
  // Each contact's problems under its own fields, as on the profile cards and
  // across One WSO2 — once the wizard says the contacts' problems are due.
  const contactProblems = errors.emergencyContacts ? contactFieldProblems(contacts) : [];
  const shown = (index: number, field: ContactField) => ({
    error: Boolean(contactProblems[index]?.[field]),
    helperText: contactProblems[index]?.[field],
  });

  return (
    <Box>
      <FieldGroup title="Identity">
        {field("title", "Title", { required: true, options: TITLES })}
        {field("firstName", "First name", { required: true })}
        {field("lastName", "Last name", { required: true })}
        {field("nicOrPassport", "NIC/Passport", { required: true })}
        {field("fullName", "Full name", { required: true, span: true })}
      </FieldGroup>

      <FieldGroup title="Birth & nationality">
        {field("dob", "Date of birth", { required: true, type: "date" })}
        {field("gender", "Gender", { required: true, options: GENDER_OPTIONS })}
        {field("nationality", "Nationality", { required: true })}
      </FieldGroup>

      <FieldGroup title="Contact">
        {/* Stored lower-case, so one address is never kept in two casings. */}
        {field("personalEmail", "Personal email", {
          inputMode: "email",
          onBlur: () => set({ personalEmail: draft.personalEmail.trim().toLowerCase() }),
        })}
        {field("personalPhone", "Personal phone", { inputMode: "tel" })}
        {field("residentNumber", "Resident number", { inputMode: "tel" })}
      </FieldGroup>

      <FieldGroup title="Address">
        {field("addressLine1", "Address line 1", { span: true })}
        {field("addressLine2", "Address line 2", { span: true })}
        {field("city", "City")}
        {field("stateOrProvince", "State / province")}
        {field("postalCode", "Postal code")}
        {/* Picked, not typed, so the values match what's already on record. */}
        {field("country", "Country", { options: COUNTRIES })}
      </FieldGroup>

      <FieldGroup title={`Emergency contacts (${contacts.length}/${MAX_CONTACTS})`}>
        <Box sx={{ gridColumn: "1 / -1" }}>
          {contacts.map((contact, index) => (
            <Box
              key={index}
              sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(4, 1fr) auto" }, alignItems: "start", mb: 1.5 }}
            >
              <TextField
                size="small"
                required
                label="Name"
                value={contact.name}
                onChange={(e) => setContact(index, { name: e.target.value })}
                {...shown(index, "name")}
              />
              <TextField
                size="small"
                required
                label="Relationship"
                value={contact.relationship}
                onChange={(e) => setContact(index, { relationship: e.target.value })}
                {...shown(index, "relationship")}
              />
              <TextField
                size="small"
                required
                label="Mobile"
                value={contact.mobile}
                onChange={(e) => setContact(index, { mobile: e.target.value })}
                {...shown(index, "mobile")}
                slotProps={{ htmlInput: { inputMode: "tel" } }}
              />
              <TextField
                size="small"
                label="Telephone"
                value={contact.telephone ?? ""}
                onChange={(e) => setContact(index, { telephone: e.target.value })}
                {...shown(index, "telephone")}
                slotProps={{ htmlInput: { inputMode: "tel" } }}
              />
              <Tooltip title="Remove contact">
                <IconButton
                  size="small"
                  aria-label={`Remove contact ${index + 1}`}
                  onClick={() => set({ emergencyContacts: contacts.filter((_, i) => i !== index) })}
                  sx={{ mt: 0.5 }}
                >
                  <TrashIcon size={16} />
                </IconButton>
              </Tooltip>
            </Box>
          ))}
          {errors.emergencyContacts && contactListProblem(contacts) && (
            <Typography sx={{ fontSize: 12.5, color: "error.main", mb: 1 }}>{contactListProblem(contacts)}</Typography>
          )}
          <Button
            size="small"
            startIcon={<PlusIcon size={16} />}
            onClick={() => set({ emergencyContacts: [...contacts, { ...EMPTY_CONTACT }] })}
            disabled={contacts.length >= MAX_CONTACTS}
          >
            Add contact
          </Button>
          {contacts.length >= MAX_CONTACTS && (
            <Typography sx={{ fontSize: 12, color: "text.secondary", mt: 0.5 }}>
              {`Maximum ${MAX_CONTACTS} emergency contacts reached.`}
            </Typography>
          )}
        </Box>
      </FieldGroup>
    </Box>
  );
}
