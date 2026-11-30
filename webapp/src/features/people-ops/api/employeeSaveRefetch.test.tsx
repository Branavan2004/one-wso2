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

// What each employee save fetches again. Fetched, not just marked stale: the
// app sets refetchOnMount: false, so a stale list that isn't on screen would
// be shown as it was when next opened.

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedPatch: vi.fn(async () => undefined),
  authedPost: vi.fn(async () => undefined),
  authedPostForm: vi.fn(async () => ({ created: 1, skipped: 0 })),
}));

const { useUpdatePersonalInfo } = await import("@features/my/api/useUpdatePersonalInfo");
const { useUpdateJobInfo } = await import("./useUpdateJobInfo");
const { useRecordResignation } = await import("./useRecordResignation");
const { useCreateEmployee, useBulkOnboard } = await import("./useOnboarding");

function setUp<T>(useHook: () => { mutateAsync: (input: T) => Promise<unknown> }) {
  const client = new QueryClient();
  const refetch = vi.spyOn(client, "refetchQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(useHook, { wrapper });
  const fetched = () => refetch.mock.calls.map(([filters]) => JSON.stringify(filters?.queryKey));
  return { run: (input: T) => result.current.mutateAsync(input), fetched };
}

const EMPLOYEE_LISTS = [
  JSON.stringify(["people-ops", "employee-search"]),
  JSON.stringify(["my-team"]),
  JSON.stringify(["me-profile"]),
  JSON.stringify(["employee-history"]),
];
// The lists whose counts block a Retire or Deactivate.
const ORG_COUNTS = [
  JSON.stringify(["people", "org", "career-functions", "with-inactive"]),
  JSON.stringify(["people", "org", "designations", "with-inactive"]),
  JSON.stringify(["people", "org", "leadership-groups"]),
  JSON.stringify(["people-ops", "org-chart"]),
  JSON.stringify(["people-ops", "org-hierarchy"]),
];

describe("saving personal information", () => {
  // A name, email or phone changed on a record showed the old value in All
  // Employees, My Team and an earlier-opened History until a reload.
  it("fetches the employee lists and the record again", async () => {
    const { run, fetched } = setUp(() => useUpdatePersonalInfo("LK100001"));
    await run({ firstName: "Asha" });
    expect(fetched()).toEqual(expect.arrayContaining([...EMPLOYEE_LISTS, JSON.stringify(["me-personal"])]));
  });
});

describe("saving what moves the Master Data counts", () => {
  // A leadership attribute taken off its last holder stayed "held", so Retire
  // stayed disabled until a reload.
  it("fetches the counts again after a General information save", async () => {
    const { run, fetched } = setUp(() => useUpdateJobInfo("LK100001"));
    await run({ leadershipGroupIds: [] });
    expect(fetched()).toEqual(expect.arrayContaining([...EMPLOYEE_LISTS, ...ORG_COUNTS]));
  });

  it("fetches the counts again after a resignation", async () => {
    const { run, fetched } = setUp(() => useRecordResignation("LK100001"));
    await run({ finalDayInOffice: "2026-12-31", finalDayOfEmployment: "2026-12-31", resignationReason: "Higher studies" });
    expect(fetched()).toEqual(expect.arrayContaining(ORG_COUNTS));
  });

  it("fetches the counts again after onboarding, one or a file of them", async () => {
    const single = setUp(() => useCreateEmployee());
    await single.run({} as never);
    expect(single.fetched()).toEqual(expect.arrayContaining(ORG_COUNTS));

    const bulk = setUp(() => useBulkOnboard());
    await bulk.run(new File(["firstName\n"], "joiners.csv", { type: "text/csv" }));
    expect(bulk.fetched()).toEqual(expect.arrayContaining(ORG_COUNTS));
  });

  // A personal detail moves no count.
  it("leaves the counts alone after a personal information save", async () => {
    const { run, fetched } = setUp(() => useUpdatePersonalInfo("LK100001"));
    await run({ city: "Colombo" });
    expect(fetched()).not.toEqual(expect.arrayContaining([ORG_COUNTS[0]]));
  });
});
