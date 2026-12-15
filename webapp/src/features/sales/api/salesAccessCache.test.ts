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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SIGNING_OUT_EVENT } from "@constants/appEvents";
import {
  MAX_AGE_DAYS,
  SALES_ACCESS_KEY_PREFIX,
  SIGNED_OUT_AT_KEY,
  __resetForTests,
  forgetSalesAccess,
  readSalesAccess,
  saveSalesAccess,
} from "./salesAccessCache";

const KEY = `${SALES_ACCESS_KEY_PREFIX}.sub-a`;
const access = { privileges: [762], workEmail: "a@example.com" };
const DAY = 86_400_000;
const NOW = 1_800_000_000_000;

beforeEach(() => {
  window.localStorage.clear();
  __resetForTests();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("salesAccessCache", () => {
  it("gives back what was saved, for that account only", () => {
    saveSalesAccess("sub-a", access, NOW);
    expect(readSalesAccess("sub-a", NOW + 1_000)).toEqual({ access, savedAt: NOW });
    expect(readSalesAccess("sub-b", NOW + 1_000)).toBeUndefined();
  });

  it("keeps one account's answer at a time: saving or reading for another removes it", () => {
    saveSalesAccess("sub-a", access, NOW);
    saveSalesAccess("sub-b", access, NOW);
    expect(window.localStorage.getItem(KEY)).toBeNull();

    // A shared browser: the next person's first visit to Sales clears the last one's.
    readSalesAccess("sub-c", NOW);
    expect(window.localStorage.getItem(`${SALES_ACCESS_KEY_PREFIX}.sub-b`)).toBeNull();
  });

  it("stores only the privileges and the work email, not the rest of /user-info", () => {
    const fullUserInfo = {
      ...access,
      employeeId: "LK000001",
      firstName: "A",
      lastName: "B",
      jobRole: "Engineer",
      employeeThumbnail: "https://example.com/a.png",
    };
    saveSalesAccess("sub-a", fullUserInfo, NOW);
    expect(JSON.parse(window.localStorage.getItem(KEY) as string)).toEqual({ access, savedAt: NOW });
  });

  it("uses an answer for 14 days", () => {
    expect(MAX_AGE_DAYS).toBe(14);
    saveSalesAccess("sub-a", access, NOW);
    expect(readSalesAccess("sub-a", NOW + MAX_AGE_DAYS * DAY)).toEqual({ access, savedAt: NOW });
  });

  it(`drops an answer older than ${MAX_AGE_DAYS} days`, () => {
    saveSalesAccess("sub-a", access, NOW);
    expect(readSalesAccess("sub-a", NOW + MAX_AGE_DAYS * DAY + 1)).toBeUndefined();
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it("drops an answer saved in the future (a clock change or an edit)", () => {
    saveSalesAccess("sub-a", access, NOW + DAY);
    expect(readSalesAccess("sub-a", NOW)).toBeUndefined();
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it.each([
    ["not JSON", "{"],
    ["no savedAt", JSON.stringify({ access })],
    [
      "privileges not numbers",
      JSON.stringify({ access: { privileges: ["762"], workEmail: "a@example.com" }, savedAt: NOW }),
    ],
    ["no work email", JSON.stringify({ access: { privileges: [762] }, savedAt: NOW })],
    ["null", "null"],
  ])("drops an unreadable entry (%s)", (_label, raw) => {
    window.localStorage.setItem(KEY, raw);
    expect(readSalesAccess("sub-a", NOW)).toBeUndefined();
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it("forgets an account's answer", () => {
    saveSalesAccess("sub-a", access, NOW);
    forgetSalesAccess("sub-a");
    expect(readSalesAccess("sub-a", NOW)).toBeUndefined();
  });

  it("removes every account's answer on sign-out, and saves nothing after it", () => {
    saveSalesAccess("sub-a", access, NOW);
    // An entry left by another build or session, which the sign-out must not miss.
    window.localStorage.setItem(`${SALES_ACCESS_KEY_PREFIX}.sub-b`, JSON.stringify({ access, savedAt: NOW }));
    window.localStorage.setItem("someone.else", "kept");

    window.dispatchEvent(new Event(SIGNING_OUT_EVENT));

    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(window.localStorage.getItem(`${SALES_ACCESS_KEY_PREFIX}.sub-b`)).toBeNull();
    expect(window.localStorage.getItem("someone.else")).toBe("kept");

    // An answer arriving between the sign-out and the redirect must not write it back.
    saveSalesAccess("sub-a", access, NOW);
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it("does not save an answer to a request sent before a sign-out in another tab", () => {
    const askedBefore = Date.now() - 1_000;
    window.dispatchEvent(new Event(SIGNING_OUT_EVENT));
    // Another tab: it shares storage with the one that signed out, but not its in-memory flag.
    __resetForTests();

    saveSalesAccess("sub-a", access, Date.now(), askedBefore);
    expect(window.localStorage.getItem(KEY)).toBeNull();

    // A request sent after the sign-out belongs to the next session, and is remembered.
    const askedAfter = Date.now() + 1;
    saveSalesAccess("sub-a", access, askedAfter, askedAfter);
    expect(readSalesAccess("sub-a", askedAfter)).toEqual({ access, savedAt: askedAfter });
  });

  it("ignores an entry saved before the last sign-out, and removes it", () => {
    window.localStorage.setItem(KEY, JSON.stringify({ access, savedAt: NOW - 1 }));
    window.localStorage.setItem(SIGNED_OUT_AT_KEY, String(NOW));

    expect(readSalesAccess("sub-a", NOW + 1)).toBeUndefined();
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it("carries on when storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(() => saveSalesAccess("sub-a", access, NOW)).not.toThrow();
    expect(readSalesAccess("sub-a", NOW)).toBeUndefined();
  });
});
