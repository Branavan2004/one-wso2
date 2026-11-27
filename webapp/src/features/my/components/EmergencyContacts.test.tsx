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

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EmergencyContact } from "../api/types";

// One spy for every render, so a test can see whether a save was sent.
const mutate = vi.hoisted(() => vi.fn());
// Whether a save is in flight; a test sets it and re-renders.
const saving = vi.hoisted(() => ({ pending: false }));
vi.mock("../api/useUpdatePersonalInfo", () => ({
  useUpdatePersonalInfo: () => ({ mutate, isPending: saving.pending }),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: EmergencyContacts } = await import("./EmergencyContacts");

// Each with a number of their own: a person's contacts can't share a mobile.
let mobileSeq = 0;
const contact = (name: string): EmergencyContact => ({
  name,
  relationship: "Sibling",
  telephone: null,
  mobile: `07712345${String(10 + (mobileSeq++ % 90))}`,
});

const card = (contacts: EmergencyContact[]) => (
  <NotificationsProvider>
    <EmergencyContacts contacts={contacts} employeeId="E1" />
  </NotificationsProvider>
);

describe("EmergencyContacts", () => {
  it("shows refreshed contacts while not editing", () => {
    const { rerender } = render(card([contact("Asha")]));
    expect(screen.getByText("Asha")).toBeInTheDocument();

    rerender(card([contact("Ravi")]));

    expect(screen.getByText("Ravi")).toBeInTheDocument();
  });

  // As the People App: at most four, so all on show rather than two a page.
  it("shows every contact while not editing, with nothing to page through", () => {
    render(card([contact("Asha"), contact("Ravi"), contact("Nimal"), contact("Kumari")]));
    for (const name of ["Asha", "Ravi", "Nimal", "Kumari"]) expect(screen.getByText(name)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next page" })).toBeNull();
  });

  it("keeps an edit in progress when the contacts refresh", async () => {
    const { rerender } = render(card([contact("Asha")]));
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const name = screen.getByDisplayValue("Asha");
    await userEvent.clear(name);
    await userEvent.type(name, "Nimal");

    rerender(card([contact("Ravi")]));

    expect(screen.getByDisplayValue("Nimal")).toBeInTheDocument();
  });

  describe("saving", () => {
    beforeEach(() => {
      mutate.mockClear();
      saving.pending = false;
    });

    // As in the People App: a change made during the save wouldn't be sent,
    // and would vanish when the card closes.
    it("locks the contacts, Add and Remove while the save is in flight", async () => {
      const contacts = [contact("Asha"), contact("Ravi")];
      const { rerender } = render(card(contacts));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.getAllByRole("button", { name: "Remove contact" })[0]).toBeEnabled();

      saving.pending = true;
      rerender(card(contacts));
      for (const name of ["Name", "Relationship", "Telephone", "Mobile"]) {
        for (const field of screen.getAllByRole("textbox", { name })) expect(field).toBeDisabled();
      }
      for (const remove of screen.getAllByRole("button", { name: "Remove contact" })) expect(remove).toBeDisabled();
      expect(screen.getByRole("button", { name: "Add contact" })).toBeDisabled();

      // A failed save hands them back.
      saving.pending = false;
      rerender(card(contacts));
      expect(screen.getAllByRole("textbox", { name: "Name" })[0]).toBeEnabled();
      expect(screen.getByRole("button", { name: "Add contact" })).toBeEnabled();
    });

    const renameFirst = async (contacts: EmergencyContact[], name: string) => {
      render(card(contacts));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      const field = screen.getAllByRole("textbox", { name: "Name" })[0];
      await userEvent.clear(field);
      await userEvent.click(field);
      await userEvent.paste(name);
    };

    it("asks before saving, and saves only once confirmed", async () => {
      const asha = contact("Asha");
      await renameFirst([asha], "Nimal");
      await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

      expect(screen.getByText("Are you sure you want to save these changes?")).toBeInTheDocument();
      expect(mutate).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(mutate).toHaveBeenCalledTimes(1);
      expect(mutate.mock.calls[0][0]).toEqual({
        emergencyContacts: [{ name: "Nimal", relationship: "Sibling", telephone: null, mobile: asha.mobile }],
      });
    });

    // On someone's record, as the record's other editors confirm: each
    // contact changed, removed or added, before → after.
    it("lists each change before → after for an admin, and saves once confirmed", async () => {
      const asha = { name: "Asha", relationship: "Sister", telephone: null, mobile: "0771111111" };
      const ravi = { name: "Ravi", relationship: "Brother", telephone: "0112222222", mobile: "0772222222" };
      const kamal = { name: "Kamal", relationship: "Father", telephone: null, mobile: "0773333333" };
      const mina = { name: "Mina", relationship: "Mother", telephone: null, mobile: "0775555555" };
      render(
        <NotificationsProvider>
          <EmergencyContacts contacts={[asha, ravi, kamal, mina]} employeeId="E1" listChanges />
        </NotificationsProvider>,
      );
      const user = userEvent.setup();
      // Pasted rather than typed key by key: quicker under a loaded test run.
      const enter = async (field: string, row: number, value: string) => {
        const input = screen.getAllByRole("textbox", { name: field })[row];
        await user.clear(input);
        await user.click(input);
        await user.paste(value);
      };
      await user.click(screen.getByRole("button", { name: "Edit" }));
      // Asha: only her mobile. Ravi: renamed. Kamal: removed. Mina: as she was. Sam: added.
      await enter("Mobile", 0, "0779999999");
      await enter("Name", 1, "Ravindu");
      await user.click(screen.getAllByRole("button", { name: "Remove contact" })[2]);
      await user.click(screen.getByRole("button", { name: "Add contact" }));
      await enter("Name", 3, "Sam");
      await enter("Relationship", 3, "Brother");
      await enter("Mobile", 3, "0774444444");
      await user.click(screen.getByRole("button", { name: "Save changes" }));

      expect(screen.queryByText("Are you sure you want to save these changes?")).toBeNull();
      const dialog = screen.getByRole("dialog", { name: "Confirm update" });
      expect(within(dialog).getByText("Update Emergency contacts?")).toBeInTheDocument();
      const rows = Array.from(dialog.querySelectorAll("dt")).map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
      expect(rows).toEqual([
        ["Changed: Asha", "Asha (Sister) · 0771111111  →  Asha (Sister) · 0779999999"],
        ["Changed: Ravi", "Ravi (Brother) · 0772222222, 0112222222  →  Ravindu (Brother) · 0772222222, 0112222222"],
        ["Removed", "Kamal (Father) · 0773333333  →  —"],
        ["Added", "—  →  Sam (Brother) · 0774444444"],
      ]);
      expect(mutate).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole("button", { name: "Update" }));
      expect(mutate).toHaveBeenCalledTimes(1);
      expect(mutate.mock.calls[0][0].emergencyContacts.map((c: EmergencyContact) => c.name)).toEqual([
        "Asha",
        "Ravindu",
        "Mina",
        "Sam",
      ]);
    });

    // A phone shows a number pad for the numbers, as the People App's Me page did.
    it("asks a phone for the number pad on the numbers", async () => {
      render(card([contact("Asha")]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.getByRole("textbox", { name: "Telephone" })).toHaveAttribute("inputmode", "tel");
      expect(screen.getByRole("textbox", { name: "Mobile" })).toHaveAttribute("inputmode", "tel");
      expect(screen.getByRole("textbox", { name: "Name" })).not.toHaveAttribute("inputmode");
    });

    it("saves nothing when the confirmation is cancelled, and keeps the edit", async () => {
      await renameFirst([contact("Asha")], "Nimal");
      await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(mutate).not.toHaveBeenCalled();
      expect(screen.getByDisplayValue("Nimal")).toBeInTheDocument();
    });

    // The database's limits (decided 2026-11-27).
    it("accepts a name of 150 characters and refuses 151", async () => {
      await renameFirst([contact("Asha")], "a".repeat(150));
      expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();

      await userEvent.type(screen.getAllByRole("textbox", { name: "Name" })[0], "a");

      expect(screen.getByText("Name must be at most 150 characters")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });

    it("accepts a relationship of 100 characters and refuses 101", async () => {
      render(card([contact("Asha")]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      const field = screen.getByRole("textbox", { name: "Relationship" });
      await userEvent.clear(field);
      await userEvent.click(field);
      await userEvent.paste("a".repeat(100));
      expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();

      await userEvent.type(field, "a");

      expect(screen.getByText("Relationship must be at most 100 characters")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });

    // Stored through the People App's admin form, longer than its Me page allowed.
    it("saves a list holding a contact named as long as the database allows", async () => {
      const long = { ...contact("Asha"), name: "a".repeat(140), relationship: "r".repeat(90) };
      await renameFirst([contact("Ravi"), long], "Ravindu");
      expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    });
  });

  // As across One WSO2: each problem under its own field, in the People App's words.
  describe("what's wrong, field by field", () => {
    const edit = async (contacts: EmergencyContact[]) => {
      render(card(contacts));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    };
    const field = (name: string, row = 0) => screen.getAllByRole("textbox", { name })[row];

    it("says each problem under the field it's about", async () => {
      await edit([contact("Asha"), contact("Ravi")]);
      await userEvent.clear(field("Name", 0));
      await userEvent.clear(field("Mobile", 1));
      await userEvent.type(field("Mobile", 1), "07x");

      expect(field("Name", 0)).toHaveAccessibleDescription("Name is required");
      expect(field("Mobile", 1)).toHaveAccessibleDescription("Invalid mobile number format");
      expect(field("Name", 1)).not.toHaveAccessibleDescription();
      expect(screen.queryByText(/Fill in every required field/)).toBeNull();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });

    it("says a shared mobile under the later contact's", async () => {
      const asha = contact("Asha");
      await edit([asha, contact("Ravi")]);
      await userEvent.clear(field("Mobile", 1));
      await userEvent.type(field("Mobile", 1), asha.mobile);

      expect(field("Mobile", 1)).toHaveAccessibleDescription("Another contact already has this mobile number");
      expect(field("Mobile", 0)).not.toHaveAccessibleDescription();
    });

    // A row just added would otherwise open on three "… is required" lines.
    it("only outlines a new, empty row, and names its problems as it's filled in", async () => {
      await edit([contact("Asha")]);
      await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
      expect(field("Name", 1)).toHaveAttribute("aria-invalid", "true");
      expect(field("Name", 1)).not.toHaveAccessibleDescription();

      await userEvent.type(field("Name", 1), "Sam");
      expect(field("Relationship", 1)).toHaveAccessibleDescription("Relationship is required");
      expect(field("Mobile", 1)).toHaveAccessibleDescription("Mobile is required");
      expect(field("Telephone", 1)).not.toHaveAccessibleDescription();
    });
  });

  describe("discarding", () => {
    const renameAsha = async () => {
      render(card([contact("Asha")]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      const field = screen.getByRole("textbox", { name: "Name" });
      await userEvent.clear(field);
      await userEvent.type(field, "Nimal");
    };

    it("asks before throwing away unsaved changes, and keeps them when asked to", async () => {
      await renameAsha();
      await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

      expect(
        screen.getByText("Are you sure you want to discard all unsaved changes? This action cannot be undone."),
      ).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Keep changes" }));

      expect(screen.getByDisplayValue("Nimal")).toBeInTheDocument();
    });

    it("throws the edit away once confirmed, from either button", async () => {
      await renameAsha();
      await userEvent.click(screen.getByRole("button", { name: "Cancel edit" }));

      await userEvent.click(screen.getByRole("button", { name: "Discard" }));

      expect(screen.queryByRole("textbox", { name: "Name" })).not.toBeInTheDocument();
      expect(screen.getByText("Asha")).toBeInTheDocument();
    });

    it("closes without asking when nothing was changed", async () => {
      render(card([contact("Asha")]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));

      await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

      expect(screen.queryByRole("button", { name: "Keep changes" })).not.toBeInTheDocument();
      expect(screen.queryByRole("textbox", { name: "Name" })).not.toBeInTheDocument();
    });

    // An empty telephone is "none" whether it was never typed or typed and
    // deleted; only the second used to count as a change.
    it("doesn't count a telephone typed and deleted again as a change", async () => {
      render(card([contact("Asha")]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      const telephone = screen.getAllByRole("textbox", { name: "Telephone" })[0];
      await userEvent.type(telephone, "0112");
      await userEvent.clear(telephone);

      await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));

      expect(screen.queryByRole("button", { name: "Keep changes" })).not.toBeInTheDocument();
    });
  });

  // people-app checks both numbers against the backend's PHONE_PATTERN —
  // the backend itself checks neither on a contact.
  describe.each([
    { field: "Mobile", message: "Invalid mobile number format" },
    { field: "Telephone", message: "Invalid telephone number format" },
  ])("$field", ({ field, message }) => {
    const enter = async (value: string) => {
      render(card([contact("Asha")]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      const input = screen.getByRole("textbox", { name: field });
      await userEvent.clear(input);
      await userEvent.click(input);
      await userEvent.paste(value);
    };

    it.each(["(011) 234 5678", "+94 77 123 4567", "077-1234567"])("accepts %s", async (value) => {
      await enter(value);

      expect(screen.queryByText(message)).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    });

    it.each(["abc", "077 123 abc", "+-()"])("refuses %s", async (value) => {
      await enter(value);

      expect(screen.getByText(message)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });
  });

  it("lets the telephone be left empty", async () => {
    render(card([{ ...contact("Asha"), telephone: "0112345678" }]));
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));

    await userEvent.clear(screen.getByRole("textbox", { name: "Telephone" }));

    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  describe("how many contacts", () => {
    it("stops at four: no fifth contact can be added", async () => {
      render(card([contact("Asha"), contact("Ravi"), contact("Nimal"), contact("Kumari")]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));

      expect(screen.getByRole("button", { name: "Add contact" })).toBeDisabled();
      expect(screen.getByText("Maximum 4 emergency contacts reached.")).toBeInTheDocument();
    });

    it("lets a fourth be added to three", async () => {
      render(card([contact("Asha"), contact("Ravi"), contact("Nimal")]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));

      expect(screen.getByRole("button", { name: "Add contact" })).toBeEnabled();
    });

    // Contacts saved before the cap existed: the list can be edited, but not
    // saved until it is back within it.
    it("won't save more than four", async () => {
      render(card([contact("Asha"), contact("Ravi"), contact("Nimal"), contact("Kumari"), contact("Saman")]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      await userEvent.type(screen.getAllByRole("textbox", { name: "Name" })[0], "x");

      expect(screen.getByText("Maximum 4 emergency contacts reached.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();

      await userEvent.click(screen.getAllByRole("button", { name: "Remove contact" })[4]);

      expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    });

    // people-app disables Remove on the last row, so the rule shows before
    // anyone acts on it rather than only blocking Save afterwards.
    it("keeps the last contact: it can't be removed, and says why", async () => {
      render(card([contact("Asha")]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));

      const remove = screen.getByRole("button", { name: "Remove contact" });
      expect(remove).toBeDisabled();

      await userEvent.hover(remove.parentElement!);
      expect(await screen.findByText("At least one emergency contact is required")).toBeInTheDocument();
    });

    it("keeps a contact that was just added to an empty list", async () => {
      render(card([]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));

      await userEvent.click(screen.getByRole("button", { name: "Add contact" }));

      expect(screen.getByRole("button", { name: "Remove contact" })).toBeDisabled();
    });

    it("counts the contacts against the limit as they change", async () => {
      render(card([contact("Asha"), contact("Ravi")]));
      expect(screen.getByText("2/4 contacts")).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      await userEvent.click(screen.getByRole("button", { name: "Add contact" }));

      expect(screen.getByText("3/4 contacts")).toBeInTheDocument();
    });

    it("says when there are none yet", async () => {
      render(card([]));
      expect(screen.getByText("No emergency contacts added yet.")).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Edit" }));

      expect(screen.getByText("No emergency contacts added yet.")).toBeInTheDocument();
    });

    it("lets one of two be removed", async () => {
      render(card([contact("Asha"), contact("Ravi")]));
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));

      await userEvent.click(screen.getAllByRole("button", { name: "Remove contact" })[1]);

      expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    });
  });
});
