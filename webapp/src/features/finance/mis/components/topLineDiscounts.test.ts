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
import { GLOBAL_REGION } from "./topLineRegionMenus";
import {
  BOOKING_SECTIONS,
  SECTION_GROUPS,
  buildDiscountSummaryPayload,
  discountPeriods,
  groupSections,
  sectionsInResponse,
  sumSections,
  summarizeDiscountResponse,
  type DiscountYearRow,
} from "./topLineDiscounts";

// Ported from the MIS app's `discountsProvidedApi.test.js`.

const today = { year: 2026, month: 10, day: 13 };

describe("discountPeriods", () => {
  it("is three closed financial years then the year in progress, labelled YTD, read as of today", () => {
    const periods = discountPeriods(today);
    expect(periods.map((p) => p.label)).toEqual(["2023 FY", "2024 FY", "2025 FY", "2026 YTD"]);
    expect(periods.at(-1)).toMatchObject({ key: "2026-YTD", kind: "ytd", asOf: today });
  });
});

describe("buildDiscountSummaryPayload", () => {
  const periods = [
    { key: "2023-FY", label: "2023 FY" },
    { key: "2024-FY", label: "2024 FY" },
  ];

  it("windows from 31 Dec of the year before the oldest period, with no other filters", () => {
    const payload = buildDiscountSummaryPayload(periods, {}, today);
    expect(payload).toEqual({ startDate: "2022-12-31", endDate: "2026-10-13" });
  });

  it("ends a YTD window on its as-of date, so nothing placed after today is counted", () => {
    const payload = buildDiscountSummaryPayload(
      [
        { key: "2025-FY", label: "2025 FY", asOf: { year: 2025, month: 12, day: 31 } },
        { key: "2026-YTD", label: "2026 YTD", asOf: { year: 2026, month: 10, day: 13 } },
      ],
      {},
      today,
    );
    expect(payload).toMatchObject({ startDate: "2024-12-31", endDate: "2026-10-13" });
  });

  it("ends a closed-years window on the newest year end", () => {
    const payload = buildDiscountSummaryPayload(
      [
        { key: "2024-FY", label: "2024 FY", asOf: { year: 2024, month: 12, day: 31 } },
        { key: "2025-FY", label: "2025 FY", asOf: { year: 2025, month: 12, day: 31 } },
      ],
      {},
      today,
    );
    expect(payload.endDate).toBe("2025-12-31");
  });

  it('omits every filter that is "all" or Global', () => {
    const payload = buildDiscountSummaryPayload(
      periods,
      { opportunityType: "all", recurring: "all", salesChannel: "all", region: "Global" },
      today,
    );
    expect(Object.keys(payload).sort()).toEqual(["endDate", "startDate"]);
  });

  it("sends no salesRegions for the Global option, whatever that option is called", () => {
    expect(buildDiscountSummaryPayload(periods, { region: GLOBAL_REGION }, today)).not.toHaveProperty("salesRegions");
  });

  it("carries a chosen opportunity type and recurring value through as they are", () => {
    const payload = buildDiscountSummaryPayload(periods, { opportunityType: "Expansion", recurring: "Recurring" }, today);
    expect(payload.opportunityTypes).toEqual(["Expansion"]);
    expect(payload.recurring).toBe("Recurring");
  });

  it('writes the UI\'s Sales Channel "Partner" as the wire\'s partnerType "Channel", and Direct as Direct', () => {
    expect(buildDiscountSummaryPayload(periods, { salesChannel: "Partner" }, today).partnerType).toBe("Channel");
    expect(buildDiscountSummaryPayload(periods, { salesChannel: "Direct" }, today).partnerType).toBe("Direct");
  });

  it("sends a chosen region as a single-element salesRegions array", () => {
    expect(buildDiscountSummaryPayload(periods, { region: "NA" }, today).salesRegions).toEqual(["NA"]);
  });
});

describe("summarizeDiscountResponse", () => {
  const periods = [
    { key: "2023-FY", label: "2023 FY" },
    { key: "2024-FY", label: "2024 FY" },
  ];
  const segment = (totalBookings: number, discount: number) => ({
    totalBookings,
    discount,
    bookingsAfterDiscount: totalBookings - discount,
  });

  it("matches each period to its calendar year across all three sections", () => {
    const summary = summarizeDiscountResponse(periods, [
      { year: 2023, software: segment(1_000, 200), cloud: segment(100, 10), pso: segment(50, 5) },
      { year: 2024, software: segment(2_000, 500), cloud: segment(200, 40), pso: segment(80, 8) },
    ]);
    for (const { key } of BOOKING_SECTIONS) expect(summary[key]).toHaveLength(periods.length);
    expect(summary.software[0]).toEqual({ period: periods[0], totalBookings: 1_000, discount: 200, bookingsAfterDiscount: 800 });
    expect(summary.software[1].bookingsAfterDiscount).toBe(1_500);
  });

  it("defaults a period whose year the backend omitted to zeros, for every section", () => {
    const summary = summarizeDiscountResponse(periods, [{ year: 2023, software: segment(1_000, 100) }]);
    for (const { key } of BOOKING_SECTIONS) {
      expect(summary[key][1]).toEqual({ period: periods[1], totalBookings: 0, discount: 0, bookingsAfterDiscount: 0 });
    }
  });

  it("keeps the PSO segment intact", () => {
    const summary = summarizeDiscountResponse(periods, [{ year: 2023, pso: segment(500, 65) }]);
    expect(summary.pso[0]).toMatchObject({ totalBookings: 500, discount: 65, bookingsAfterDiscount: 435 });
  });

  it("is all zeros with no rows", () => {
    const summary = summarizeDiscountResponse(periods, []);
    for (const { key } of BOOKING_SECTIONS) {
      for (const row of summary[key]) expect([row.totalBookings, row.discount, row.bookingsAfterDiscount]).toEqual([0, 0, 0]);
    }
  });

  it("reads a figure that is not a number as zero", () => {
    const summary = summarizeDiscountResponse(periods, [
      { year: 2023, software: { totalBookings: "x" as unknown as number, discount: null as unknown as number } },
    ]);
    expect(summary.software[0].totalBookings).toBe(0);
    expect(summary.software[0].discount).toBe(0);
  });

  it("matches the 2026 YTD period to 2026", () => {
    const ytd = [{ key: "2026-YTD", label: "2026 YTD" }];
    expect(summarizeDiscountResponse(ytd, [{ year: 2026, pso: segment(9, 1) }]).pso[0].totalBookings).toBe(9);
  });
});

describe("BOOKING_SECTIONS", () => {
  it("lists Software, Cloud and PSO, keyed as the backend names its segments", () => {
    expect(BOOKING_SECTIONS).toEqual([
      { key: "software", label: "Software" },
      { key: "cloud", label: "Cloud" },
      { key: "pso", label: "PSO" },
    ]);
  });
});

describe("groupSections", () => {
  const sectionsFor = (...keys: string[]) => BOOKING_SECTIONS.filter(({ key }) => keys.includes(key));
  const shape = (sections: ReturnType<typeof sectionsFor>) =>
    groupSections(sections).map(({ key, foldable, sections: parts }) => ({ key, foldable, parts: parts.map((p) => p.key) }));

  it("folds Software and Cloud into one section, with PSO on its own", () => {
    expect(shape(sectionsFor("software", "cloud", "pso"))).toEqual([
      { key: "group-software-cloud", foldable: true, parts: ["software", "cloud"] },
      { key: "group-pso", foldable: false, parts: ["pso"] },
    ]);
  });

  it("leaves out a group with no section in the response", () => {
    expect(shape(sectionsFor("pso"))).toEqual([{ key: "group-pso", foldable: false, parts: ["pso"] }]);
    expect(shape([])).toEqual([]);
  });

  it("keeps the Software + Cloud heading but does not fold when only one of the two came back", () => {
    expect(shape(sectionsFor("software", "pso"))[0]).toEqual({ key: "group-software-cloud", foldable: false, parts: ["software"] });
  });

  it("puts every booking section in exactly one group, under an id that is never a section key", () => {
    expect(SECTION_GROUPS.flatMap(({ parts }) => parts).sort()).toEqual(BOOKING_SECTIONS.map(({ key }) => key).sort());
    for (const { key } of SECTION_GROUPS) expect(BOOKING_SECTIONS.map((s) => s.key)).not.toContain(key);
  });
});

describe("sumSections", () => {
  const periods = [
    { key: "2024-FY", label: "2024 FY" },
    { key: "2025-FY", label: "2025 FY" },
  ];

  it("adds the sections per period, keeping each period", () => {
    const summary = summarizeDiscountResponse(periods, [
      {
        year: 2024,
        software: { totalBookings: 100, discount: 10, bookingsAfterDiscount: 90 },
        cloud: { totalBookings: 50, discount: 5, bookingsAfterDiscount: 45 },
      },
      { year: 2025, cloud: { totalBookings: 20, discount: 2, bookingsAfterDiscount: 18 } },
    ]);
    expect(sumSections(summary, ["software", "cloud"])).toEqual([
      { period: periods[0], totalBookings: 150, discount: 15, bookingsAfterDiscount: 135 },
      { period: periods[1], totalBookings: 20, discount: 2, bookingsAfterDiscount: 18 },
    ]);
  });

  it("matches periods by key, so a section missing a period still adds up", () => {
    const [p2024, p2025] = periods;
    const partial = {
      software: [{ period: p2025, totalBookings: 7, discount: 1, bookingsAfterDiscount: 6 }],
      cloud: [
        { period: p2024, totalBookings: 5, discount: 0, bookingsAfterDiscount: 5 },
        { period: p2025, totalBookings: 3, discount: 1, bookingsAfterDiscount: 2 },
      ],
    };
    expect(sumSections(partial, ["software", "cloud"])).toEqual([
      { period: p2025, totalBookings: 10, discount: 2, bookingsAfterDiscount: 8 },
      { period: p2024, totalBookings: 5, discount: 0, bookingsAfterDiscount: 5 },
    ]);
  });

  it("is empty with no sections", () => {
    expect(sumSections({}, [])).toEqual([]);
  });
});

describe("sectionsInResponse", () => {
  const segment = { totalBookings: 1, discount: 0, bookingsAfterDiscount: 1 };
  const keys = (rows: unknown) => sectionsInResponse(rows as DiscountYearRow[]).map(({ key }) => key);

  it("renders every section the backend returned, in table order", () => {
    expect(keys([{ year: 2025, pso: segment, software: segment, cloud: segment }])).toEqual(["software", "cloud", "pso"]);
  });

  it("leaves out sections the backend omitted for the filter", () => {
    expect(keys([{ year: 2025, software: segment, cloud: segment }])).toEqual(["software", "cloud"]);
    expect(keys([{ year: 2024, pso: segment }, { year: 2025, pso: segment }])).toEqual(["pso"]);
  });

  it("is empty when there are no rows, or the response is not an array", () => {
    expect(keys([])).toEqual([]);
    expect(keys(null)).toEqual([]);
  });
});
