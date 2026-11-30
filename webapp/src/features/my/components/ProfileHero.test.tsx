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

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Employee, UserInfo } from "../api/types";

// The QR dialog reads a token getter from Asgardeo, which has no provider
// here. When a test opens it, the backend fails to make the image.
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  fetchWithReauth: vi.fn(
    async () => new Response(JSON.stringify({ message: "Error occurred while generating QR code" }), { status: 500 }),
  ),
}));

const { default: ProfileHero } = await import("./ProfileHero");

// Only the fields the header reads; the rest of the record is irrelevant here.
const employee = (overrides: Partial<Employee> = {}): Employee =>
  ({
    employeeId: "LK0123",
    firstName: "Jane",
    lastName: "Doe",
    workEmail: "jane@example.com",
    employeeThumbnail: null,
    designation: "Senior Software Engineer",
    businessUnit: "Engineering",
    employeeStatus: "Active",
    house: "Phoenix",
    ...overrides,
  }) as Employee;

const userInfo: UserInfo = {
  id: 1,
  employeeId: "LK0123",
  firstName: "Jane",
  lastName: "Doe",
  workEmail: "jane@example.com",
  employeeThumbnail: null,
  designation: "Senior Software Engineer",
  privileges: [],
};

describe("ProfileHero", () => {
  it("shows the status, ID, designation, work email and business unit, as people-app does", () => {
    render(<ProfileHero employee={employee()} />);

    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("ID: LK0123")).toBeInTheDocument();
    expect(screen.getByText("Senior Software Engineer")).toBeInTheDocument();
    expect(screen.getByText("jane@example.com")).toBeInTheDocument();
    expect(screen.getByText("Engineering")).toBeInTheDocument();
  });

  it("names a new joiner's status", () => {
    render(<ProfileHero employee={employee({ employeeStatus: "New joiner" })} />);

    expect(screen.getByText("New joiner")).toBeInTheDocument();
  });

  // The Me page renders before the employee record arrives, and keeps going
  // without it when the people backend is unreachable.
  it("falls back to the signed-in user's ID, designation and email without the employee record", () => {
    render(<ProfileHero userInfo={userInfo} />);

    expect(screen.getByText("ID: LK0123")).toBeInTheDocument();
    expect(screen.getByText("Senior Software Engineer")).toBeInTheDocument();
    expect(screen.getByText("jane@example.com")).toBeInTheDocument();
  });

  it("greys out the QR code for someone with no house, and says why", async () => {
    render(<ProfileHero employee={employee({ house: null })} />);

    const qr = screen.getByRole("button", { name: "View QR code" });
    expect(qr).toBeDisabled();

    // A disabled button takes no pointer events, so the tooltip hangs off the
    // wrapper around it — which is where a reader's pointer lands.
    await userEvent.hover(qr.parentElement!);
    expect(await screen.findByText("QR code unavailable: no house assigned")).toBeInTheDocument();
  });

  it("offers the QR code to someone with a house", () => {
    render(<ProfileHero employee={employee({ house: "Phoenix" })} />);

    expect(screen.getByRole("button", { name: "View QR code" })).toBeEnabled();
  });

  // Whether there's a house isn't known until the record arrives; the People
  // App only shows the button once it has. Clicking earlier could only fail.
  it("doesn't offer the QR code before the record has loaded", () => {
    render(<ProfileHero userInfo={userInfo} />);
    expect(screen.getByRole("button", { name: "View QR code" })).toBeDisabled();
  });

  describe("when the QR code can't be generated", () => {
    it("talks about your record on your own profile", async () => {
      render(<ProfileHero userInfo={userInfo} employee={employee()} />);
      await userEvent.click(screen.getByRole("button", { name: "View QR code" }));
      expect(await screen.findByText("Couldn't generate your QR code")).toBeInTheDocument();
    });

    // On a colleague's page "your record" points the reader at the wrong one.
    it("doesn't call a colleague's record yours", async () => {
      render(<ProfileHero employee={employee()} />);
      await userEvent.click(screen.getByRole("button", { name: "View QR code" }));
      expect(await screen.findByText("Couldn't generate the QR code")).toBeInTheDocument();
      expect(screen.queryByText(/your record/)).toBeNull();
    });
  });

  // The photo host refuses a request that carries a Referer, and the avatar
  // then quietly falls back to initials.
  it("asks for the photo without a referrer, which the photo host requires", () => {
    const { container } = render(
      <ProfileHero employee={employee({ employeeThumbnail: "https://photos.example/jane.jpg" })} />,
    );

    expect(container.querySelector("img")).toHaveAttribute("referrerpolicy", "no-referrer");
  });
});
