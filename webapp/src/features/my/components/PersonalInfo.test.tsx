/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EmployeePersonalInfo } from "../api/types";

// One spy for every render, so a test can see whether a save was sent.
const mutate = vi.hoisted(() => vi.fn());
// Whether a save is in flight; a test sets it and re-renders.
const saving = vi.hoisted(() => ({ pending: false }));
vi.mock("../api/useUpdatePersonalInfo", () => ({
  useUpdatePersonalInfo: () => ({ mutate, isPending: saving.pending }),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: PersonalInfo } = await import("./PersonalInfo");

const info = (city: string): EmployeePersonalInfo => ({
  id: 1,
  nicOrPassport: "N1",
  firstName: "Jane",
  lastName: "Doe",
  fullName: "Jane Doe",
  title: "Ms",
  dob: "1990-01-01",
  gender: "Female",
  personalEmail: null,
  personalPhone: null,
  residentNumber: null,
  addressLine1: null,
  addressLine2: null,
  city,
  stateOrProvince: null,
  postalCode: null,
  country: null,
  nationality: "Sri Lankan",
  emergencyContacts: null,
});

const card = (personalInfo: EmployeePersonalInfo) => (
  <NotificationsProvider>
    <PersonalInfo personalInfo={personalInfo} employeeId="E1" />
  </NotificationsProvider>
);

// The card also shows a colleague's details, where "your account" is wrong.
describe("PersonalInfo with nothing to show", () => {
  it("says so without assuming whose record it is", () => {
    render(
      <NotificationsProvider>
        <PersonalInfo employeeId="E1" />
      </NotificationsProvider>,
    );
    expect(screen.getByText("Personal information isn't available right now.")).toBeInTheDocument();
  });
});

describe("PersonalInfo", () => {
  it("shows refreshed details while not editing", () => {
    const { rerender } = render(card(info("Colombo")));
    expect(screen.getByText("Colombo")).toBeInTheDocument();

    rerender(card(info("Kandy")));

    expect(screen.getByText("Kandy")).toBeInTheDocument();
  });

  it("keeps an edit in progress when the details refresh", async () => {
    const { rerender } = render(card(info("Colombo")));
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const city = screen.getByDisplayValue("Colombo");
    await userEvent.clear(city);
    await userEvent.type(city, "Galle");

    rerender(card(info("Kandy")));

    expect(screen.getByDisplayValue("Galle")).toBeInTheDocument();
  });

  it("returns to the latest details when an edit is cancelled", async () => {
    const { rerender } = render(card(info("Colombo")));
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.type(screen.getByDisplayValue("Colombo"), "x");
    rerender(card(info("Kandy")));

    await userEvent.click(screen.getByRole("button", { name: "Cancel edit" }));
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));

    expect(screen.getByText("Kandy")).toBeInTheDocument();
  });

  // people-app's order: contact details, then the address top to bottom,
  // ending with the postal code.
  const PEOPLE_APP_ORDER = [
    "Personal email",
    "Personal phone",
    "Resident number",
    "Address line 1",
    "Address line 2",
    "City",
    "State / province",
    "Country",
    "Postal code",
  ];

  it("lists the editable fields in people-app's order", async () => {
    render(card(info("Colombo")));
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));

    const names = screen.getAllByRole("textbox").map((input) => input.getAttribute("aria-label"));
    expect(names).toEqual(PEOPLE_APP_ORDER);
  });

  // A phone shows an email keyboard or a number pad, as the People App's Me page did.
  it("asks a phone for the email keyboard or number pad where they fit", async () => {
    render(card(info("Colombo")));
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const modeOf = (name: string) => screen.getByRole("textbox", { name }).getAttribute("inputmode");
    expect(modeOf("Personal email")).toBe("email");
    expect(modeOf("Personal phone")).toBe("tel");
    expect(modeOf("Resident number")).toBe("tel");
    expect(modeOf("City")).toBeNull();
  });

  it("shows them in the same order when not editing", () => {
    render(card(info("Colombo")));

    const shown = PEOPLE_APP_ORDER.map((label) => screen.getByText(label));
    shown.slice(1).forEach((label, i) => {
      expect(shown[i].compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });

  it("shows the date of birth as people-app does", () => {
    render(card(info("Colombo")));

    expect(screen.getByText("1 Jan 1990")).toBeInTheDocument();
  });

  describe("discarding", () => {
    const startEditing = async () => {
      render(card(info("Colombo")));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    };
    const changeCity = async () => {
      const field = screen.getByRole("textbox", { name: "City" });
      await userEvent.clear(field);
      await userEvent.type(field, "Galle");
    };

    it("asks before throwing away unsaved changes", async () => {
      await startEditing();
      await changeCity();

      await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

      expect(
        screen.getByText("Are you sure you want to discard all unsaved changes? This action cannot be undone."),
      ).toBeInTheDocument();
    });

    it("keeps the edit when asked to", async () => {
      await startEditing();
      await changeCity();
      await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

      await userEvent.click(screen.getByRole("button", { name: "Keep changes" }));

      expect(screen.getByRole("textbox", { name: "City" })).toHaveValue("Galle");
    });

    it("throws the edit away once confirmed", async () => {
      await startEditing();
      await changeCity();
      await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

      await userEvent.click(screen.getByRole("button", { name: "Discard" }));

      expect(screen.queryByRole("textbox", { name: "City" })).not.toBeInTheDocument();
      expect(screen.getByText("Colombo")).toBeInTheDocument();
    });

    it("asks the same when the edit is closed from the corner", async () => {
      await startEditing();
      await changeCity();

      await userEvent.click(screen.getByRole("button", { name: "Cancel edit" }));

      expect(screen.getByRole("button", { name: "Keep changes" })).toBeInTheDocument();
    });

    it("closes without asking when nothing was changed", async () => {
      await startEditing();

      await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

      expect(screen.queryByRole("button", { name: "Keep changes" })).not.toBeInTheDocument();
      expect(screen.queryByRole("textbox", { name: "City" })).not.toBeInTheDocument();
    });
  });

  // The backend refuses "" for these three — each has a pattern an empty
  // value fails — so once one is saved it can be changed but not removed.
  describe.each([
    { field: "Personal email", key: "personalEmail", saved: "jane@gmail.com" },
    { field: "Personal phone", key: "personalPhone", saved: "0771234567" },
    { field: "Resident number", key: "residentNumber", saved: "0112345678" },
  ] as const)("$field", ({ field, key, saved }) => {
    it("can't be emptied once saved, and says so", async () => {
      render(card({ ...info("Colombo"), [key]: saved }));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));

      await userEvent.clear(screen.getByRole("textbox", { name: field }));

      expect(screen.getByText(`${field} can't be removed, only changed`)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });

    it("may stay empty when there was nothing saved", async () => {
      render(card(info("Colombo")));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      const input = screen.getByRole("textbox", { name: field });
      await userEvent.type(input, "1");
      await userEvent.clear(input);

      expect(screen.queryByText(`${field} can't be removed, only changed`)).not.toBeInTheDocument();
    });
  });

  // The backend's EMAIL_PATTERN. Anything it would refuse at save time is
  // refused here first, so the reason shows on the field.
  // Only a changed field is sent, so an old value that wouldn't pass today
  // doesn't stop someone correcting their address.
  it("doesn't hold an unchanged email, phone or address to today's rules", async () => {
    mutate.mockReset();
    render(
      card({
        ...info("Colombo"),
        personalEmail: "jane@",
        personalPhone: "call me",
        residentNumber: "N/A",
        addressLine1: "a".repeat(256),
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.type(screen.getByRole("textbox", { name: "City" }), " North");
    expect(screen.queryByText(/Enter a valid|must be at most/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mutate).toHaveBeenCalledWith({ city: "Colombo North" }, expect.anything());
  });

  it("still holds a changed phone to today's rules", async () => {
    render(card({ ...info("Colombo"), personalPhone: "call me" }));
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Personal phone" }), " now");
    expect(screen.getByText("Enter a valid phone number")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  describe("Personal email", () => {
    const enter = async (value: string) => {
      render(card(info("Colombo")));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      await userEvent.click(screen.getByRole("textbox", { name: "Personal email" }));
      await userEvent.paste(value);
    };

    // As the People App stores it, so one address is never kept in two casings.
    it("is saved lower-case", async () => {
      mutate.mockReset();
      await enter(" Jane.Doe@Gmail.com ");
      await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      expect(mutate).toHaveBeenCalledWith({ personalEmail: "jane.doe@gmail.com" }, expect.anything());
    });

    it.each(["jane@gmail.com", "jane.doe+hr@wso2.co.uk", "j_d%1@mail-server.lk"])("accepts %s", async (value) => {
      await enter(value);

      expect(screen.queryByText("Enter a valid email address")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    });

    it.each([
      "a@b.c", // last part one letter
      "jane@gmail.c0m", // digit in the last part
      "jäne@gmail.com", // a letter outside A–Z
      "jane!@gmail.com", // a symbol the backend doesn't allow
      "jane@gmail", // no last part at all
    ])("refuses %s", async (value) => {
      await enter(value);

      expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });
  });

  // The backend's PHONE_PATTERN, which people-app also checks: digits,
  // spaces and + - ( ), with at least one digit. Nothing about length or
  // what it starts with.
  describe.each([
    { field: "Personal phone", message: "Enter a valid phone number" },
    { field: "Resident number", message: "Enter a valid resident number" },
  ])("$field", ({ field, message }) => {
    const enter = async (value: string) => {
      render(card(info("Colombo")));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      const input = screen.getByRole("textbox", { name: field });
      await userEvent.click(input);
      await userEvent.paste(value);
    };

    it.each(["(011) 234 5678", "+94 77 123 4567", "12345", "077-1234567"])("accepts %s", async (value) => {
      await enter(value);

      expect(screen.queryByText(message)).not.toBeInTheDocument();
    });

    it.each(["abc", "077 123 abc", "+-()"])("refuses %s", async (value) => {
      await enter(value);

      expect(screen.getByText(message)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });
  });

  describe("saving", () => {
    beforeEach(() => {
      mutate.mockClear();
      saving.pending = false;
    });

    // As in the People App: anything typed during the save wouldn't be sent,
    // and would vanish when the card closes.
    it("locks every field while the save is in flight", async () => {
      const adminCard = () => (
        <NotificationsProvider>
          <PersonalInfo personalInfo={info("Colombo")} employeeId="E1" canEditIdentity />
        </NotificationsProvider>
      );
      const { rerender } = render(adminCard());
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.getByRole("textbox", { name: "City" })).toBeEnabled();

      saving.pending = true;
      rerender(adminCard());
      for (const name of ["City", "Personal email", "Address line 1", "First name", "NIC/Passport"]) {
        expect(screen.getByRole("textbox", { name })).toBeDisabled();
      }
      expect(screen.getByLabelText("Date of birth")).toBeDisabled();
      // The pick lists: a disabled MUI select marks its visible box.
      for (const name of ["Title", "Gender", "Country"]) {
        expect(screen.getByRole("combobox", { name })).toHaveAttribute("aria-disabled", "true");
      }
      expect(screen.getByRole("button", { name: "Discard changes" })).toBeDisabled();

      // A failed save hands the fields back.
      saving.pending = false;
      rerender(adminCard());
      expect(screen.getByRole("textbox", { name: "City" })).toBeEnabled();
    });

    const editCity = async (city: string) => {
      render(card(info("Colombo")));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      const field = screen.getByRole("textbox", { name: "City" });
      await userEvent.clear(field);
      await userEvent.type(field, city);
      await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    };

    it("asks before saving, and saves only once confirmed", async () => {
      await editCity("Galle");

      expect(screen.getByText("Are you sure you want to save these changes?")).toBeInTheDocument();
      expect(mutate).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(mutate).toHaveBeenCalledTimes(1);
      expect(mutate.mock.calls[0][0]).toEqual({ city: "Galle" });
    });

    // Only spaces added: nothing would be saved (the values are trimmed), so
    // it mustn't offer to save and then report "updated".
    it("doesn't count added spaces as a change", async () => {
      render(card(info("Colombo")));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      await userEvent.type(screen.getByRole("textbox", { name: "City" }), "  ");
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });

    // The backend leaves a field alone when it is sent null, and clears it
    // when sent "" — so a cleared field has to go as "".
    it("really clears an address field that is emptied", async () => {
      render(card(info("Colombo")));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      await userEvent.clear(screen.getByRole("textbox", { name: "City" }));
      await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await userEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(mutate.mock.calls[0][0]).toEqual({ city: "" });
    });

    it("saves nothing when the confirmation is cancelled, and keeps the edit", async () => {
      await editCity("Galle");

      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(mutate).not.toHaveBeenCalled();
      expect(screen.getByRole("textbox", { name: "City" })).toHaveValue("Galle");
    });
  });

  // people-app's limits, field by field: the longest value accepted, and the
  // message for one character more.
  describe.each([
    { field: "Personal email", max: 254, fill: (n: number) => `${"a".repeat(n - "@example.com".length)}@example.com` },
    { field: "Address line 1", max: 255, fill: (n: number) => "a".repeat(n) },
    { field: "Address line 2", max: 255, fill: (n: number) => "a".repeat(n) },
    { field: "City", max: 100, fill: (n: number) => "a".repeat(n) },
    { field: "State / province", max: 100, fill: (n: number) => "a".repeat(n) },
    { field: "Country", max: 100, fill: (n: number) => "a".repeat(n) },
    { field: "Postal code", max: 20, fill: (n: number) => "1".repeat(n) },
    // Not checked by people-app, but the backend refuses more than 100.
    { field: "Personal phone", max: 100, fill: (n: number) => "1".repeat(n) },
    { field: "Resident number", max: 100, fill: (n: number) => "1".repeat(n) },
  ])("$field", ({ field, max, fill }) => {
    const enter = async (value: string) => {
      render(card(info("Colombo")));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      const input = screen.getByRole("textbox", { name: field });
      await userEvent.clear(input);
      await userEvent.click(input);
      await userEvent.paste(value);
    };

    it(`accepts ${max} characters`, async () => {
      await enter(fill(max));

      expect(screen.queryByText(`${field} must be at most ${max} characters`)).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    });

    it(`refuses ${max + 1} characters`, async () => {
      await enter(fill(max + 1));

      expect(screen.getByText(`${field} must be at most ${max} characters`)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });
  });
});

// People Ops on a colleague's record: the identity fields too, the country
// from the People App's list, and each change listed before it's saved.
describe("PersonalInfo for People Ops", () => {
  const adminCard = (personalInfo: EmployeePersonalInfo) => (
    <NotificationsProvider>
      <PersonalInfo personalInfo={personalInfo} employeeId="E1" canEditIdentity />
    </NotificationsProvider>
  );

  beforeEach(() => mutate.mockReset());

  it("edits the identity fields, listing each change before saving only what changed", async () => {
    render(adminCard(info("Colombo")));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.queryByText(/are managed by the people operations team/)).toBeNull();
    const last = screen.getByRole("textbox", { name: "Last name" });
    await user.clear(last);
    await user.type(last, "Perera");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    const dialog = screen.getByRole("dialog", { name: "Confirm update" });
    expect(dialog).toHaveTextContent("Update Personal information?");
    expect(dialog).toHaveTextContent("Last name");
    expect(dialog).toHaveTextContent("Doe");
    expect(dialog).toHaveTextContent("Perera");
    await user.click(screen.getByRole("button", { name: "Update" }));
    expect(mutate).toHaveBeenCalledWith({ lastName: "Perera" }, expect.anything());
  });

  // As the People App's editor did (decided 2026-11-27).
  it("offers first + last for a record with no full name, listed like any change", async () => {
    render(adminCard({ ...info("Colombo"), fullName: "" }));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("textbox", { name: "Full name" })).toHaveValue("Jane Doe");

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    const dialog = screen.getByRole("dialog", { name: "Confirm update" });
    expect(dialog).toHaveTextContent("Full name");
    expect(dialog).toHaveTextContent("Jane Doe");
    await user.click(screen.getByRole("button", { name: "Update" }));
    expect(mutate).toHaveBeenCalledWith({ fullName: "Jane Doe" }, expect.anything());
  });

  it("leaves a full name already on the record alone", async () => {
    render(adminCard({ ...info("Colombo"), fullName: "Jane Amara Doe" }));
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("textbox", { name: "Full name" })).toHaveValue("Jane Amara Doe");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  // The offered name isn't the admin's change, so there's nothing of theirs to lose.
  it("closes without asking when only the offered full name differs", async () => {
    render(adminCard({ ...info("Colombo"), fullName: "" }));
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByText(/discard all unsaved changes/)).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Full name" })).toBeNull();
  });

  // As the People App and onboarding mark them.
  it("marks each required identity field", async () => {
    render(adminCard(info("Colombo")));
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    for (const name of ["First name", "Last name", "NIC/Passport", "Full name", "Nationality"]) {
      expect(screen.getByRole("textbox", { name })).toHaveAttribute("aria-required", "true");
    }
    expect(screen.getByRole("textbox", { name: "City" })).not.toHaveAttribute("aria-required");
    expect(screen.getByText("Title").textContent).toBe("Title*");
    expect(screen.getByText("City").textContent).toBe("City");
  });

  it("holds the identity fields to the People App's rules", async () => {
    render(adminCard(info("Colombo")));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.clear(screen.getByRole("textbox", { name: "Nationality" }));
    const nic = screen.getByRole("textbox", { name: "NIC/Passport" });
    await user.clear(nic);
    await user.type(nic, "AB#1");
    expect(screen.getByText("Nationality is required")).toBeInTheDocument();
    expect(
      screen.getByText("NIC/Passport must contain only letters, numbers, hyphens, or spaces (5-20 characters)"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  // An old value that wouldn't pass today isn't sent, so it doesn't block.
  it("doesn't hold an unchanged identity field to today's rules", async () => {
    render(adminCard({ ...info("Colombo"), nicOrPassport: "N1" }));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.type(screen.getByRole("textbox", { name: "City" }), " North");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("picks the country from the People App's list", async () => {
    render(adminCard(info("Colombo")));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("combobox", { name: "Country" })).toBeInTheDocument();
  });

  it("isn't offered to the employee themselves", async () => {
    render(card(info("Colombo")));
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.queryByRole("textbox", { name: "Last name" })).toBeNull();
    expect(screen.getByText(/are managed by the people operations team/)).toBeInTheDocument();
  });
});
