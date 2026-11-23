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
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@api/http";

// The profile query is the network boundary: each test sets how it failed.
const profile = vi.hoisted(() => ({ error: undefined as unknown }));
vi.mock("../api/useMeProfile", () => ({
  isPeopleBackendConfigured: () => true,
  useMeProfile: () => ({
    data: undefined,
    isLoading: false,
    isError: true,
    error: profile.error,
    refetch: vi.fn(),
    isFetching: false,
  }),
  useMePersonalInfo: () => ({ data: undefined, isPending: true, isError: false, refetch: vi.fn(), isFetching: false }),
}));
// Sections with their own backends, none of which this page's failure is about.
vi.mock("../components/ConnectedServices", () => ({ default: () => null }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));

const { default: MyProfilePage } = await import("./MyProfilePage");

beforeEach(() => {
  profile.error = undefined;
});

describe("MyProfilePage", () => {
  // people-app's "Profile Not Found": a new joiner whose record isn't set up
  // yet is told what to do, not shown an error that reads as a fault.
  it("tells someone with no employee profile yet to contact People Operations", () => {
    profile.error = new HttpError("https://people.example/user-info", 404, "");
    render(<MyProfilePage />);

    const heading = screen.getByRole("heading", { name: "Profile not found" });
    // "People Operations" is emphasised, so the sentence spans elements.
    expect(heading.parentElement).toHaveTextContent(
      "We couldn't find your employee profile yet. Please contact the People Operations team to set up your profile, then try signing in again.",
    );
    expect(screen.queryByText(/Couldn't load your profile/)).not.toBeInTheDocument();
  });

  it("shows the usual error, with a retry, for any other failure", () => {
    profile.error = new HttpError("https://people.example/user-info", 500, "");
    render(<MyProfilePage />);

    expect(screen.getByText(/Couldn't load your profile/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Profile not found" })).not.toBeInTheDocument();
    // An internal service name means nothing to the reader.
    expect(screen.queryByText(/people-app backend/)).not.toBeInTheDocument();
  });
});
