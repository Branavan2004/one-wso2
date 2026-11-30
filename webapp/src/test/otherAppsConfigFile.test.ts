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

import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";

// public/other-apps.js may hold ONE_WSO2_OTHER_APP_URLS in place of config.js.
// The bundle reads the key once, at load, so the file must run after config.js
// and before the bundle.

const scriptSources = (): string[] =>
  [...readFileSync("index.html", "utf8").matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((match) => match[1]);

type ConfigWindow = { config?: Record<string, unknown> };

const runCommittedFile = () => {
  // Runs the shipped file as the browser would.
  new Function(readFileSync("public/other-apps.js", "utf8"))();
};

afterEach(() => {
  (window as unknown as ConfigWindow).config = undefined;
});

describe("other-apps.js", () => {
  it("loads after config.js and before the bundle", () => {
    const sources = scriptSources();
    const otherApps = sources.indexOf("/other-apps.js");

    expect(otherApps).toBeGreaterThan(sources.indexOf("/config.js"));
    expect(otherApps).toBeLessThan(sources.indexOf("/src/main.tsx"));
    expect(sources.indexOf("/config.js")).toBeGreaterThanOrEqual(0);
  });

  it("as committed, leaves the addresses from config.js as they are", () => {
    const fromConfig = { netsuite: "https://netsuite.example/" };
    (window as unknown as ConfigWindow).config = { ONE_WSO2_OTHER_APP_URLS: fromConfig };

    runCommittedFile();

    expect((window as unknown as ConfigWindow).config).toEqual({ ONE_WSO2_OTHER_APP_URLS: fromConfig });
  });

  it("as committed, runs without a config.js", () => {
    expect(runCommittedFile).not.toThrow();
    expect((window as unknown as ConfigWindow).config).toBeUndefined();
  });
});
