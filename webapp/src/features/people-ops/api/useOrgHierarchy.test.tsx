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

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedPost: vi.fn(async () => null),
}));

const { useCreateMapping } = await import("./useOrgHierarchy");

describe("placing a team under a business unit", () => {
  // My Team's and the reports' Team list is the teams under the business
  // unit chosen — which is exactly what a placement changes.
  it("refetches the shared filter lists My Team and the reports use", async () => {
    const client = new QueryClient();
    const refetch = vi.spyOn(client, "refetchQueries");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useCreateMapping("team"), { wrapper });

    await result.current.mutateAsync({ businessUnitId: 1, teamId: 2, headEmail: "" });

    expect(refetch).toHaveBeenCalledWith({ queryKey: ["people", "org"] });
  });
});
