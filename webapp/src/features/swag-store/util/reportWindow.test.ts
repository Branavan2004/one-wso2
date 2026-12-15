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
import { inZone } from "@/test/timeZone";
import { monthStart, reportWindow, withinReportLimit } from "./reportWindow";

describe("reportWindow", () => {
  it("runs from the first day's local midnight to the midnight after the last day", () => {
    const { from, to } = reportWindow("2026-11-01", "2026-11-30");
    expect(new Date(from)).toEqual(new Date(2026, 10, 1));
    expect(new Date(to)).toEqual(new Date(2026, 11, 1));
  });

  it("makes one whole day of a single date", () => {
    const { from, to } = reportWindow("2026-12-31", "2026-12-31");
    expect(new Date(from)).toEqual(new Date(2026, 11, 31));
    expect(new Date(to)).toEqual(new Date(2027, 0, 1));
  });

  it("starts each day at local midnight east of UTC too, which is the evening before in UTC", () => {
    // Colombo is UTC+05:30, so its midnight is 18:30Z the day before.
    expect(inZone("Asia/Colombo", () => reportWindow("2026-11-01", "2026-11-30"))).toEqual({
      from: "2026-10-31T18:30:00.000Z",
      to: "2026-11-30T18:30:00.000Z",
    });
  });

  it("ends at the next day's own midnight where the clocks go forward at midnight", () => {
    // Santiago skips 6 Sep 2026 00:00 (UTC-4 to UTC-3): that day starts at 01:00, but 7 Sep starts at its midnight.
    expect(inZone("America/Santiago", () => reportWindow("2026-09-06", "2026-09-06"))).toEqual({
      from: "2026-09-06T04:00:00.000Z",
      to: "2026-09-07T03:00:00.000Z",
    });
  });

  it("keeps a year below 100 as typed, not as 19xx", () => {
    const { from, to } = reportWindow("0026-12-01", "0026-12-01");
    expect(new Date(from).getFullYear()).toBe(26);
    expect(new Date(to).getFullYear()).toBe(26);
    expect(new Date(to).getDate()).toBe(2);
  });
});

describe("withinReportLimit", () => {
  it("takes a whole leap year, 366 days, and no more", () => {
    expect(withinReportLimit("2028-01-01", "2028-12-31")).toBe(true);
    expect(withinReportLimit("2027-01-01", "2028-01-01")).toBe(true);
    expect(withinReportLimit("2027-01-01", "2028-01-02")).toBe(false);
  });

  it("measures the instants sent, as the backend does, across a clock change", () => {
    // In Los Angeles, 7 Nov 2027 begins in summer time (UTC-7) and 7 Nov 2028 in winter time (UTC-8), so the 366 days
    // from the one to the other last 366 days and an hour, which the backend refuses. A day later, both ends are in
    // winter time.
    expect(inZone("America/Los_Angeles", () => withinReportLimit("2027-11-07", "2028-11-06"))).toBe(false);
    expect(inZone("America/Los_Angeles", () => withinReportLimit("2027-11-08", "2028-11-07"))).toBe(true);
    expect(inZone("America/Los_Angeles", () => withinReportLimit("2027-11-07", "2028-11-05"))).toBe(true);
  });
});

describe("monthStart", () => {
  it("is the first of the month", () => {
    expect(monthStart("2026-12-10")).toBe("2026-12-01");
  });
});
