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
import type { Capability } from "@constants/appMenu";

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

const lead = new Set<Capability>(["employee", "lead"]);
const titles = (query: string, caps?: Set<Capability>) => searchApps(query, caps)?.screens.map((s) => s.title) ?? [];

describe("app search: screens inside a group", () => {
  it("offers a group's later screen when the text matches it (credit card approvals)", () => {
    const match = searchApps("credit card approvals", lead);
    expect(match?.app.title).toBe("Finance");
    const approve = match?.screens.find((s) => s.title === "Credit Card Expenses › Approve Submissions");
    expect(approve?.href).toBe("/finance/cc/approve");
  });

  it("finds a group's first screen by its own name (pending submissions)", () => {
    const match = searchApps("pending submissions", lead);
    expect(match?.app.title).toBe("Finance");
    // The group's card, which opens at that screen, comes first.
    expect(match?.screens[0]).toMatchObject({ title: "Credit Card Expenses", href: "/finance/cc/new" });
    // The group's own name still finds it.
    expect(titles("credit card expenses", lead)[0]).toBe("Credit Card Expenses");
  });

  it("puts the matching screen of a group first (trade references)", () => {
    expect(titles("trade references")[0]).toBe("Due Diligence › Trade References");
  });

  it("does not list every screen of a group just because the text names the app", () => {
    expect(titles("legal").some((t) => t.includes("›"))).toBe(false);
  });
});

describe("app search: linked apps inside a group", () => {
  it("lists a group of linked apps, opening its address in a new tab", () => {
    const sourceCode = searchApps("engineering")?.screens.find((s) => s.title === "Source Code");
    expect(sourceCode).toMatchObject({ href: "https://github.example.test/wso2", isExternal: true });
  });
});
