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

// Each lead type has a Salesforce source in Settings. The push sends it as a new lead's
// Source and Most Recent Lead Source, and as an existing lead's Most Recent Lead Source.
// The file's own source columns still map, for the Pardot import, and keep their values.

import { describe, expect, it } from "vitest";
import { derive } from "./validate";
import { MAPPABLE_COMPUTED, listTouches, touchSource, type EventsConfig } from "./schema";

const config: EventsConfig = {
  statuses: [
    { name: "Booth", score: 5, enabled: true, touch_source: "Events" },
    { name: "Content Syndication", score: 3, enabled: true, touch_source: "Lists" },
    { name: "Partners", score: 3, enabled: true, touch_source: "Partner Portal" },
    { name: "Workshop", score: 3, enabled: true },
  ],
  fields: { Booth: [], "Content Syndication": [], Partners: [], Workshop: [] },
};

describe("touchSource", () => {
  it.each([
    ["Booth", "Events"],
    ["Content Syndication", "Lists"],
    ["Partners", "Partner Portal"],
    ["Workshop", "Events"],
    ["Not a lead type", "Events"],
  ])("gives %s the source %s", (tab, touch) => {
    expect(touchSource(config, tab)).toBe(touch);
  });
});

describe("listTouches", () => {
  it("names the source once when every lead type has the same one", () => {
    expect(listTouches(config, ["Booth", "Workshop"])).toBe("Events");
  });

  it("names each lead type's source when they differ", () => {
    expect(listTouches(config, ["Booth", "Content Syndication"])).toBe(
      "Booth: Events · Content Syndication: Lists",
    );
  });

  it("is empty with no lead types", () => {
    expect(listTouches(config, [])).toBe("");
  });

  it("is empty until the lead types have loaded, rather than guessing Events", () => {
    expect(listTouches({ ...config, statuses: [] }, ["Content Syndication"])).toBe("");
  });
});

describe("the file's source columns", () => {
  it("keep the file's values", () => {
    const row = derive(
      { email: "a@example.com", lead_sub_channel_source: "Direct", most_recent_source: "Lists" },
      "Booth", { name: "Summit", date: "2026-08-13" }, config,
    );
    expect([row.lead_sub_channel_source, row.most_recent_source]).toEqual(["Direct", "Lists"]);
  });

  it("are read from the file, not computed", () => {
    expect(MAPPABLE_COMPUTED).not.toContain("lead_sub_channel_source");
    expect(MAPPABLE_COMPUTED).not.toContain("most_recent_source");
  });
});
