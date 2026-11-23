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

// The QR dialog stays closed in these tests, so it never fetches — but it
// still reads a token getter from Asgardeo, which has no provider here.
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));

const { default: ProfileHero } = await import("./ProfileHero");

// Only the fields the header reads; the rest of the record is irrelevant here.
const employee = (overrides: Partial<Employee> = {}): Employee =>
  ({
    employeeId: "LK0123",
    firstName: "Jane",
    lastName: "Doe",
    workEmail: "jane@wso2.com",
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
  workEmail: "jane@wso2.com",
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
    expect(screen.getByText("jane@wso2.com")).toBeInTheDocument();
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
    expect(screen.getByText("jane@wso2.com")).toBeInTheDocument();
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

  // The photo host refuses a request that carries a Referer, and the avatar
  // then quietly falls back to initials.
  it("asks for the photo without a referrer, which the photo host requires", () => {
    const { container } = render(
      <ProfileHero employee={employee({ employeeThumbnail: "https://photos.example/jane.jpg" })} />,
    );

    expect(container.querySelector("img")).toHaveAttribute("referrerpolicy", "no-referrer");
  });
});
