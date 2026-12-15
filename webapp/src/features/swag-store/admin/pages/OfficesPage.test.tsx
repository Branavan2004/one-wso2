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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { adminOffice } from "../../testing/fixtures";

const http = vi.hoisted(() => ({ authedGet: vi.fn(), authedPost: vi.fn(), authedPatch: vi.fn() }));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "admin" }, retry: () => {} }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isSwagStoreBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedGet: http.authedGet,
  authedPost: http.authedPost,
  authedPatch: http.authedPatch,
}));

import { HttpError } from "@api/http";
import OfficesPage from "./OfficesPage";

const originalConfig = window.config;

function renderPage(client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/people-ops/swag-store/locations"]}>
        <OfficesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const hrOffices = {
  items: [
    { hrOfficeId: 7, name: "Colombo Office", country: "Sri Lanka", addresses: ["20 Palm Grove, Colombo 3"], pickupOfficeId: "office-colombo", active: true },
    { hrOfficeId: 9, name: "Kandy Office", country: "Sri Lanka", addresses: ["1 Temple Road, Kandy"], pickupOfficeId: "office-kandy", active: false },
    { hrOfficeId: 3, name: "London Office", country: "United Kingdom", addresses: ["London"], pickupOfficeId: null, active: false },
  ],
};

beforeEach(() => {
  window.config = { ...(originalConfig ?? {}), ONE_WSO2_PREVIEW_FEATURES: { swagStore: true } } as Window["config"];
  Object.values(http).forEach((f) => f.mockReset());
  http.authedGet.mockImplementation(async (url: string) =>
    url.endsWith("/admin/hr-offices")
      ? hrOffices
      : { items: [adminOffice(), adminOffice({ id: "office-kandy", hrOfficeId: 9, name: "Kandy", active: false })] },
  );
});

afterEach(() => {
  window.config = originalConfig;
});

describe("the pickup offices page", () => {
  it("lists every office with its collection point, lead time and whether it is open, without HR locations", async () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Pickup offices" })).toBeInTheDocument();
    expect(await screen.findByRole("row", { name: /Colombo.*Sri Lanka.*Reception, level 2.*2 days.*Active/ })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /Kandy.*Inactive/ })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "HR locations" })).toBeNull();
  });

  it("keeps the hidden Actions heading 1px wide, so it can't widen the table", async () => {
    renderPage();
    await screen.findByRole("row", { name: /Colombo/ });
    expect(getComputedStyle(screen.getByText("Actions")).width).toBe("1px");
  });

  it("adds an office only by picking it from HR's list", async () => {
    http.authedPost.mockResolvedValue(adminOffice({ id: "office-london", hrOfficeId: 3, name: "London Office" }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Add office" }));
    const dialog = screen.getByRole("dialog", { name: "Add office" });
    expect(within(dialog).queryByRole("textbox")).toBeNull();
    expect(await within(dialog).findByRole("radio", { name: /Kandy Office.*Adding it opens it again/ })).toBeEnabled();
    expect(within(dialog).getByRole("button", { name: "Add office" })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("radio", { name: /London Office · United Kingdom/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Add office" }));
    expect(http.authedPost).toHaveBeenCalledWith("/admin/pickup-offices", "token", { hrOfficeId: 3 });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("refreshes an open office from HR by picking it again", async () => {
    http.authedPost.mockResolvedValue(adminOffice({ name: "Colombo Office" }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Add office" }));
    const dialog = screen.getByRole("dialog", { name: "Add office" });
    expect(within(dialog).getByText(/Picking an open office again refreshes its name, address and country/)).toBeInTheDocument();
    const colombo = await within(dialog).findByRole("radio", { name: /Colombo Office.*Open for pickup\. Picking it refreshes/ });
    expect(colombo).toBeEnabled();
    await userEvent.click(colombo);
    expect(within(dialog).queryByRole("button", { name: "Add office" })).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "Refresh from HR" }));
    expect(http.authedPost).toHaveBeenCalledWith("/admin/pickup-offices", "token", { hrOfficeId: 7 });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("names an HR office with a blank name by its id, as the backend does", async () => {
    http.authedGet.mockImplementation(async (url: string) =>
      url.endsWith("/admin/hr-offices")
        ? { items: [{ hrOfficeId: 12, name: "  ", country: "Spain", addresses: [], pickupOfficeId: null, active: false }] }
        : { items: [adminOffice()] },
    );
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Add office" }));
    expect(await screen.findByRole("radio", { name: "Office 12 · Spain" })).toBeInTheDocument();
  });

  it("closes as soon as the pick is saved, without waiting for HR's list to be read again", async () => {
    http.authedPost.mockResolvedValue(adminOffice({ id: "office-london", hrOfficeId: 3, name: "London Office" }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Add office" }));
    const dialog = screen.getByRole("dialog", { name: "Add office" });
    await userEvent.click(await within(dialog).findByRole("radio", { name: /London Office/ }));
    // From here on, HR never answers.
    http.authedGet.mockImplementation((url: string) =>
      url.endsWith("/admin/hr-offices") ? new Promise(() => {}) : Promise.resolve({ items: [adminOffice()] }),
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Add office" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("reads HR's list again when the picker reopens on an old copy, though the app turns mount reads off", async () => {
    const appLike = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, refetchOnMount: false } } });
    const hrReads = () => http.authedGet.mock.calls.filter(([u]) => String(u).endsWith("/admin/hr-offices")).length;
    renderPage(appLike);
    await userEvent.click(await screen.findByRole("button", { name: "Add office" }));
    await screen.findByRole("radio", { name: /London Office/ });
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(hrReads()).toBe(1);
    const later = Date.now() + 31_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    try {
      await userEvent.click(screen.getByRole("button", { name: "Add office" }));
      await waitFor(() => expect(hrReads()).toBe(2));
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("explains a pick of an office that has left HR's list, reads the list again, and clears the error on a new choice", async () => {
    http.authedPost.mockRejectedValue(new HttpError("/admin/pickup-offices", 404, JSON.stringify({ message: "Not found." })));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Add office" }));
    const dialog = screen.getByRole("dialog", { name: "Add office" });
    await userEvent.click(await within(dialog).findByRole("radio", { name: /London Office/ }));
    const hrReads = () => http.authedGet.mock.calls.filter(([u]) => String(u).endsWith("/admin/hr-offices")).length;
    const before = hrReads();
    // London has gone from HR's list by the time it is read again.
    http.authedGet.mockImplementation(async (url: string) =>
      url.endsWith("/admin/hr-offices") ? { items: hrOffices.items.slice(0, 2) } : { items: [adminOffice()] },
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Add office" }));
    expect(await within(dialog).findByText("That office is no longer on HR's list.")).toBeInTheDocument();
    await waitFor(() => expect(hrReads()).toBe(before + 1));
    await waitFor(() => expect(within(dialog).queryByRole("radio", { name: /London Office/ })).toBeNull());
    expect(within(dialog).getByRole("button", { name: "Add office" })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("radio", { name: /Kandy Office/ }));
    expect(within(dialog).queryByText("That office is no longer on HR's list.")).toBeNull();
  });

  it("says so when HR's office list can't be read, and when a pick fails because HR is down", async () => {
    const hrDown = () =>
      new HttpError("/admin/hr-offices", 503, JSON.stringify({ errorCode: "hr_unavailable", message: "HR's office list can't be reached right now." }));
    http.authedGet.mockImplementation(async (url: string) => {
      if (url.endsWith("/admin/hr-offices")) throw hrDown();
      return { items: [adminOffice()] };
    });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Add office" }));
    expect(await within(screen.getByRole("dialog")).findByText(/Couldn't load HR's offices/)).toBeInTheDocument();

    http.authedGet.mockImplementation(async (url: string) => (url.endsWith("/admin/hr-offices") ? hrOffices : { items: [adminOffice()] }));
    http.authedPost.mockRejectedValue(hrDown());
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Retry" }));
    await userEvent.click(await within(screen.getByRole("dialog")).findByRole("radio", { name: /London Office/ }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add office" }));
    expect(await screen.findByText("HR's office list can't be reached right now. Try again in a minute.")).toBeInTheDocument();
  });

  it("edits the store's own fields; HR's details are shown, not editable", async () => {
    http.authedPatch.mockResolvedValue(adminOffice({ collectionPoint: "Security desk" }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Edit Colombo" }));
    const dialog = screen.getByRole("dialog", { name: "Edit Colombo" });
    // Collection point, Hours, Lead time and Sort: nothing HR supplies.
    expect(within(dialog).getAllByRole("textbox")).toHaveLength(4);
    expect(within(dialog).getByText("20 Palm Grove, Colombo 3")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Name, address and country come from HR's office list\. After they change in the People app, refresh/),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("textbox", { name: "HR locations" })).toBeNull();
    const field = (name: string) => within(dialog).getByRole("textbox", { name });
    expect(field("Hours")).toHaveValue("Mon–Fri, 9:00–17:00");
    expect(field("Lead time (working days)")).toHaveValue("2");
    expect(field("Sort")).toHaveValue("1");
    await userEvent.clear(field("Collection point"));
    await userEvent.type(field("Collection point"), "  Security desk ");
    await userEvent.clear(field("Hours"));
    await userEvent.type(field("Hours"), " Mon–Thu, 10:00–16:00 ");
    await userEvent.clear(field("Lead time (working days)"));
    await userEvent.type(field("Lead time (working days)"), "5");
    await userEvent.clear(field("Sort"));
    await userEvent.type(field("Sort"), "-3");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(http.authedPatch).toHaveBeenCalledWith("/admin/pickup-offices/office-colombo", "token", {
      collectionPoint: "Security desk",
      hours: "Mon–Thu, 10:00–16:00",
      leadTimeDays: 5,
      sort: -3,
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("sends an empty collection point, which the backend saves as Reception, and empty hours", async () => {
    http.authedPatch.mockResolvedValue(adminOffice({ collectionPoint: "Reception", hours: "" }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Edit Colombo" }));
    const dialog = screen.getByRole("dialog", { name: "Edit Colombo" });
    expect(within(dialog).getByText(/Left empty, it is Reception/)).toBeInTheDocument();
    await userEvent.clear(within(dialog).getByRole("textbox", { name: "Collection point" }));
    await userEvent.clear(within(dialog).getByRole("textbox", { name: "Hours" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(http.authedPatch).toHaveBeenCalledWith("/admin/pickup-offices/office-colombo", "token", {
      collectionPoint: "",
      hours: "",
      leadTimeDays: 2,
      sort: 1,
    });
  });

  it("checks the backend's limits before saving", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Edit Colombo" }));
    const dialog = screen.getByRole("dialog", { name: "Edit Colombo" });
    const field = (name: string) => within(dialog).getByRole("textbox", { name });
    const save = within(dialog).getByRole("button", { name: "Save" });
    const tryValue = async (name: string, value: string, error: string) => {
      const before = (field(name) as HTMLInputElement).value;
      fireEvent.change(field(name), { target: { value } });
      expect(field(name)).toHaveAccessibleDescription(error);
      expect(save).toBeDisabled();
      fireEvent.change(field(name), { target: { value: before } });
      expect(save).toBeEnabled();
    };
    await tryValue("Collection point", "x".repeat(201), "At most 200 characters.");
    await tryValue("Hours", "x".repeat(201), "At most 200 characters.");
    await tryValue("Lead time (working days)", "61", "A whole number from 0 to 60.");
    await tryValue("Lead time (working days)", "-1", "A whole number from 0 to 60.");
    await tryValue("Lead time (working days)", "1.5", "A whole number from 0 to 60.");
    await tryValue("Lead time (working days)", "", "A whole number from 0 to 60.");
    await tryValue("Sort", "2147483648", "A whole number from -2147483648 to 2147483647.");
    await tryValue("Sort", "x", "A whole number from -2147483648 to 2147483647.");
    // 200 characters is fine, counted after trimming, and so are the ends of each range.
    fireEvent.change(field("Hours"), { target: { value: ` ${"x".repeat(200)} ` } });
    fireEvent.change(field("Lead time (working days)"), { target: { value: "60" } });
    fireEvent.change(field("Sort"), { target: { value: "-2147483648" } });
    expect(save).toBeEnabled();
    expect(http.authedPatch).not.toHaveBeenCalled();
  });

  it("marks an office added by hand, and says how to link or close it", async () => {
    http.authedGet.mockImplementation(async (url: string) =>
      url.endsWith("/admin/hr-offices")
        ? hrOffices
        : { items: [adminOffice(), adminOffice({ id: "office-galle", hrOfficeId: null, name: "Galle" })] },
    );
    renderPage();
    expect(await screen.findByRole("row", { name: /Galle.*Added by hand/ })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /Colombo/ })).not.toHaveTextContent("Added by hand");
    await userEvent.click(screen.getByRole("button", { name: "Edit Galle" }));
    const dialog = screen.getByRole("dialog", { name: "Edit Galle" });
    expect(within(dialog).getByText(/added by hand, before offices came from HR's office list/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Adding the HR office with the same name links it to this one\. Otherwise, close/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/come from HR's office list\. After they change/)).toBeNull();
  });

  it("holds the field while saving and shows the backend's refusal", async () => {
    let refuse: (e: Error) => void = () => {};
    http.authedPatch.mockReturnValue(new Promise((_, reject) => (refuse = reject)));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Edit Colombo" }));
    const dialog = screen.getByRole("dialog", { name: "Edit Colombo" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByRole("textbox", { name: "Collection point" })).toBeDisabled();
    refuse(new HttpError("/admin/pickup-offices/office-colombo", 400, JSON.stringify({ message: "collectionPoint is too long." })));
    expect(await within(dialog).findByText("collectionPoint is too long.")).toBeInTheDocument();
  });

  it("asks before closing an open office, and reopens a closed one in one click", async () => {
    http.authedPatch.mockResolvedValue(adminOffice());
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Close Colombo" }));
    let confirm = screen.getByRole("dialog", { name: "Close Colombo for pickup?" });
    expect(confirm).toHaveTextContent("Shoppers won't be able to choose it.");
    await userEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(http.authedPatch).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Close Colombo" }));
    confirm = screen.getByRole("dialog", { name: "Close Colombo for pickup?" });
    await userEvent.click(within(confirm).getByRole("button", { name: "Close" }));
    expect(http.authedPatch).toHaveBeenCalledWith("/admin/pickup-offices/office-colombo", "token", { active: false });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // Every toggle is disabled while one is saving, so wait for the first to settle.
    const reopen = screen.getByRole("button", { name: "Reopen Kandy" });
    await waitFor(() => expect(reopen).toBeEnabled());
    await userEvent.click(reopen);
    expect(http.authedPatch).toHaveBeenCalledWith("/admin/pickup-offices/office-kandy", "token", { active: true });
  });

  it("shows a failure with Retry, never as no offices", async () => {
    http.authedGet.mockRejectedValue(new HttpError("/admin/pickup-offices", 503, JSON.stringify({ message: "Database is down." })));
    renderPage();
    expect(await screen.findByText(/Couldn't load the offices/)).toBeInTheDocument();
  });
});
