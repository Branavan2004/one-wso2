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

import { describe, expect, it, vi } from "vitest";

// Set before the app code loads, as config.js does: the Switch-app list reads
// the preview flags and the linked apps' addresses once, when it loads.
vi.hoisted(() => {
  window.config = {
    ...(window.config ?? {}),
    ONE_WSO2_PREVIEW_FEATURES: { nda: true },
    ONE_WSO2_OTHER_APP_URLS: { "wso2-github": "https://github.example.test/wso2" },
  } as Window["config"];
});

import { searchApps } from "./appSearch";

describe("app search: linked apps inside a group", () => {
  it("lists a group of linked apps, opening its address in a new tab", () => {
    const sourceCode = searchApps("engineering")?.screens.find((s) => s.title === "Source Code");
    expect(sourceCode).toMatchObject({ href: "https://github.example.test/wso2", isExternal: true });
  });
});
