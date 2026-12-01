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

// config.js, as a deployment sets it, before the config module loads.
vi.hoisted(() => {
  window.config = { ...(window.config ?? {}), ONE_WSO2_NOVERA_URL: "https://novera.example/v1//" } as Window["config"];
});

import { isNoveraConfigured, noveraUrl, noveraUrls } from "@config/apiConfig";

describe("Novera config", () => {
  it("reads ONE_WSO2_NOVERA_URL without its trailing slashes, and builds the two endpoints", () => {
    expect(noveraUrl).toBe("https://novera.example/v1");
    expect(isNoveraConfigured()).toBe(true);
    expect(noveraUrls).toEqual({ chat: "https://novera.example/v1/chat", health: "https://novera.example/v1/health" });
  });
});
