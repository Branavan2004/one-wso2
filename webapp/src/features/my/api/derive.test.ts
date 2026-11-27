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
import { DASH, formatProfileDate, serviceLength } from "@features/my/api/derive";

// people-app's formatDate (src/utils/utils.ts): "d MMM yyyy".
describe("formatProfileDate", () => {
  it("shows a date as day, short month, year", () => {
    expect(formatProfileDate("2020-01-06")).toBe("6 Jan 2020");
    expect(formatProfileDate("2026-12-25")).toBe("25 Dec 2026");
  });

  it("reads the date half of a timestamp", () => {
    expect(formatProfileDate("2026-03-01T10:15:00Z")).toBe("1 Mar 2026");
    expect(formatProfileDate("2026-03-01 10:15:00")).toBe("1 Mar 2026");
  });

  it("shows the placeholder for no date, or one that cannot exist", () => {
    for (const bad of [null, undefined, "", "soon", "2021-02-31", "2021-13-01", "2021-02-00"]) {
      expect(formatProfileDate(bad)).toBe(DASH);
    }
  });

  it("takes another placeholder where a screen uses one", () => {
    expect(formatProfileDate(null, "-")).toBe("-");
  });
});

// people-app's calculateServiceLength + formatServiceLength (src/utils/utils.ts).
describe("serviceLength", () => {
  const today = new Date(2026, 7, 24); // 24 Aug 2026

  it("stops counting on the employee's final day", () => {
    // The bug this pins: an intern who left in 2019 was reading as eight
    // years in 2026, because tenure was measured to today regardless of status.
    expect(serviceLength("2018-07-15", today, "2019-01-15")).toBe("6 months");
    // And it stays fixed however long ago that was.
    expect(serviceLength("2018-07-15", new Date(2030, 0, 1), "2019-01-15")).toBe("6 months");
  });

  // The final day is a day worked, so it counts: someone who served from
  // 1 Jan 2020 to 31 Dec 2022 served three years, not two years eleven months.
  it("counts the final day itself as served", () => {
    expect(serviceLength("2020-01-01", today, "2022-12-31")).toBe("3 years");
    expect(serviceLength("2025-08-25", today, "2026-08-24")).toBe("1 year");
  });

  // Someone leaving later has served up to today, not up to a day that has
  // not come yet.
  it("measures someone whose final day is still ahead only to today", () => {
    expect(serviceLength("2024-01-15", today, "2026-12-31")).toBe("2 years 7 months");
  });

  it("measures a current employee to today", () => {
    expect(serviceLength("2018-07-15", today)).toBe("8 years 1 month");
    expect(serviceLength("2018-07-15", today, null)).toBe("8 years 1 month");
  });

  it("counts a month only once its day-of-month is reached", () => {
    expect(serviceLength("2020-01-20", new Date(2020, 1, 19))).toBe("Less than 1 month");
    expect(serviceLength("2020-01-20", new Date(2020, 1, 20))).toBe("1 month");
  });

  // The People App's count (date-fns differenceInMonths, decided 2026-11-27):
  // a start on the 29th–31st has its first month on the last day of a shorter one.
  it("counts the first month at a shorter month's end, as the People App does", () => {
    expect(serviceLength("2026-01-31", new Date(2026, 1, 27))).toBe("Less than 1 month");
    expect(serviceLength("2026-01-31", new Date(2026, 1, 28))).toBe("1 month");
    expect(serviceLength("2024-01-31", new Date(2024, 1, 29))).toBe("1 month");
    expect(serviceLength("2026-01-30", new Date(2026, 1, 28))).toBe("1 month");
    expect(serviceLength("2026-03-31", new Date(2026, 3, 30))).toBe("1 month");
  });

  it("borrows a year when the month goes negative", () => {
    // Nov 2019 → Feb 2020 is three months, not "-9".
    expect(serviceLength("2019-11-10", new Date(2020, 1, 10))).toBe("3 months");
  });

  it("ignores an unparseable final day rather than blanking the value", () => {
    // A live figure beats no figure when the end date is junk.
    expect(serviceLength("2018-07-15", today, "not-a-date")).toBe("8 years 1 month");
    expect(serviceLength("2018-07-15", today, "")).toBe("8 years 1 month");
  });

  it("rejects a calendar-invalid final day instead of rolling it forward", () => {
    // parseDateOnly only range-checks the day, so 2026-02-31 survives it and
    // Date would silently roll it to 3 March — capping tenure on a day that
    // never existed. It must fall back to `now` like any other bad value.
    expect(serviceLength("2018-07-15", today, "2026-02-31")).toBe("8 years 1 month");
    expect(serviceLength("2018-07-15", today, "2023-02-29")).toBe("8 years 1 month");
    // A real leap day is still honoured, and counted as served.
    expect(serviceLength("2018-07-15", today, "2024-02-29")).toBe("5 years 7 months");
  });

  it("reports a placeholder for a final day before the start", () => {
    expect(serviceLength("2024-01-01", today, "2020-01-01")).toBe(DASH);
  });

  it("reports a placeholder for a start date still to come", () => {
    expect(serviceLength("2026-09-01", today)).toBe(DASH);
  });

  it("omits a unit that would read as zero", () => {
    expect(serviceLength("2018-07-15", new Date(2019, 2, 15))).toBe("8 months");
    expect(serviceLength("2018-07-15", new Date(2021, 6, 15))).toBe("3 years");
    // Both units present still shows both.
    expect(serviceLength("2018-07-15", new Date(2021, 8, 15))).toBe("3 years 2 months");
  });

  it("uses the singular for one", () => {
    expect(serviceLength("2018-07-15", new Date(2019, 7, 15))).toBe("1 year 1 month");
  });

  it("reports a placeholder for a missing or malformed start", () => {
    expect(serviceLength(null, today)).toBe(DASH);
    expect(serviceLength("2018-13-01", today)).toBe(DASH);
  });

  it("reads the date half of an ISO datetime", () => {
    expect(serviceLength("2018-07-15T09:30:00Z", today, "2019-01-15T17:00:00Z")).toBe("6 months");
  });
});
