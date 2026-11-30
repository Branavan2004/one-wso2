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

import { describe, expect, it } from "vitest";
import { searchApps } from "./appSearch";

// No preview flags are on when this file loads (unlike AskNoveraPalette.test.tsx),
// so preview-gated apps are not in the Switch-app list, as in a deployment that
// has not turned them on.
describe("app search with preview flags off", () => {
  it("does not offer preview-gated apps", () => {
    expect(searchApps("amplify")?.app.title).not.toBe("Amplify");
    expect(searchApps("swag")?.app.title).not.toBe("Swag Store");
  });

  it("Legal has no NDA screen while the nda flag is off", () => {
    const legal = searchApps("legal");
    expect(legal?.app.title).toBe("Legal");
    expect(legal?.screens.map((s) => s.title)).not.toContain("NDA");
  });
});
