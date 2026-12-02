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
import { afterEach, describe, expect, it, vi } from "vitest";

const originalConfig = window.config;
afterEach(() => {
  window.config = originalConfig;
});

// The client id is read when the config module loads, so each case loads fresh.
async function load(clientId: string | undefined) {
  vi.resetModules();
  window.config = { ...(originalConfig ?? {}), ONE_WSO2_CSM_CLIENT_ID: clientId } as Window["config"];
  return (await import("./csmTokenRequest")).csmTokenRequest;
}

describe("csmTokenRequest", () => {
  it("lets through a request for CSM's own client id and its scopes", async () => {
    const check = await load("csm-client");
    const request = { clientId: "csm-client", scopes: ["openid", "email", "groups", "profile", "roles"] };
    expect(check(request)).toBe(request);
    expect(check({ clientId: "csm-client", scopes: ["openid"] })).toMatchObject({ scopes: ["openid"] });
  });

  it("keeps the token a backend refused, so it is not handed back", async () => {
    const check = await load("csm-client");
    expect(check({ clientId: "csm-client", scopes: ["openid"], rejectedToken: "old" }).rejectedToken).toBe("old");
  });

  it("refuses any other client id, whatever the loaded app asks for", async () => {
    const check = await load("csm-client");
    expect(() => check({ clientId: "leave-client", scopes: ["openid"] })).toThrow(/only be exchanged for the CSM/);
    expect(() => check({ clientId: "", scopes: ["openid"] })).toThrow();
  });

  it("refuses a scope that is not on CSM's list, and names it", async () => {
    const check = await load("csm-client");
    expect(() => check({ clientId: "csm-client", scopes: ["openid", "internal_org_user_mgt_list"] })).toThrow(
      /internal_org_user_mgt_list/,
    );
  });

  it("refuses everything when CSM's client id is not configured", async () => {
    for (const unset of [undefined, "", "   "]) {
      const check = await load(unset);
      expect(() => check({ clientId: unset ?? "", scopes: ["openid"] })).toThrow();
      expect(() => check({ clientId: "csm-client", scopes: ["openid"] })).toThrow();
    }
  });
});
