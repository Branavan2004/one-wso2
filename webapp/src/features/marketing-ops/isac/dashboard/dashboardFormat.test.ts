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
import { funnelFor, intentColor, monthLabel, movedUp, timeAgo } from "./dashboardFormat";

const MONTHS = [
  { month: "2026-09", aware_companies: 1000, intent_companies: 100, overlap_companies: 40 },
  { month: "2026-10", aware_companies: 1200, intent_companies: 0, overlap_companies: 0 },
];

describe("funnelFor", () => {
  it("uses the latest month by default, with each step as a share of the one before", () => {
    const f = funnelFor([MONTHS[0]], "")!;
    expect(f.month).toBe("2026-09");
    expect(f.cards.map((c) => [c.label, c.value, c.sub])).toEqual([
      ["TOTAL REACH", 1000, undefined],
      ["SHOWING INTENT", 100, "10.0% of reach"],
      ["QUALIFIED", 40, "40% qualified"],
    ]);
  });

  it("shows the change from the previous month when a share can't be worked out", () => {
    const f = funnelFor(MONTHS, "")!;
    expect(f.month).toBe("2026-10");
    expect(f.cards[0].sub).toBe("+200 vs prev");
    expect(f.cards[2].sub).toBe("-40 vs prev");
  });

  it("shows the picked month, and falls back to the latest for an unknown one", () => {
    expect(funnelFor(MONTHS, "2026-09")!.month).toBe("2026-09");
    expect(funnelFor(MONTHS, "2020-01")!.month).toBe("2026-10");
    expect(funnelFor([], "")).toBeNull();
  });
});

describe("dashboard formatting", () => {
  it("knows which stage moves are up the funnel", () => {
    expect(movedUp("engage", "pursue")).toBe(true);
    expect(movedUp("activate", "known")).toBe(false);
    expect(movedUp(null, "known")).toBeNull();
  });

  it("colours intent by how strong it is", () => {
    expect(intentColor(55)).toBe("error.main");
    expect(intentColor(20)).toBe("warning.main");
    expect(intentColor(3)).toBe("text.secondary");
    expect(intentColor(null)).toBe("text.disabled");
  });

  it("says how long ago, reading ISAC timestamps as UTC", () => {
    const now = Date.UTC(2026, 11, 2, 12);
    expect(timeAgo("2026-12-02T09:00:00", now)).toBe("3h");
    expect(timeAgo("2026-11-29T12:00:00", now)).toBe("3d");
    expect(timeAgo("2026-12-02T11:30:00", now)).toBe("< 1h");
    expect(timeAgo(null, now)).toBe("");
  });

  it("names a month the same way in every time zone", () => {
    expect(monthLabel("2026-03")).toBe(
      new Date(Date.UTC(2026, 2, 1)).toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" }),
    );
  });
});
