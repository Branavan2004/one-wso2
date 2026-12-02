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
import type { IsacHistoryEvent } from "../api/isacTypes";
import { eventActor, eventNotes, eventTitle, showValue } from "./historyEvents";

const ev = (over: Partial<IsacHistoryEvent>): IsacHistoryEvent => ({
  id: 1,
  event_type: "enriched",
  actor_type: "user",
  actor_email: null,
  source: null,
  run_id: null,
  batch_id: null,
  changes: [],
  detail: {},
  created_at: null,
  ...over,
});

describe("history events", () => {
  it("names the providers behind an enrichment", () => {
    expect(eventTitle(ev({ source: "apollo,zoominfo" })).title).toBe("Enriched via Apollo + ZoomInfo");
  });

  it("says who caused an event", () => {
    expect(eventActor(ev({ actor_type: "bulk", actor_email: "ops@example.com" }))).toBe("bulk run by ops@example.com");
    expect(eventActor(ev({ actor_type: "nightly_push" }))).toBe("nightly Salesforce push");
    expect(eventActor(ev({ actor_type: "", event_type: "sf_synced" }))).toBe("Salesforce");
  });

  it("explains an enrichment that applied nothing", () => {
    expect(eventNotes(ev({ event_type: "enrich_nothing_applied" }))).toEqual(["No new data was found."]);
    expect(
      eventNotes(ev({ event_type: "enrich_nothing_applied", detail: { conflicts: ["job_title"], credits_by_source: { apollo: 1 } } })),
    ).toEqual([
      "Different values found but not applied (field already filled): job title",
      "Credits used: Apollo 1",
    ]);
  });

  it("describes a Salesforce send and a failure", () => {
    expect(eventNotes(ev({ event_type: "sf_sync_queued", detail: { fields: ["Phone"], attempt: 2 } }))).toEqual([
      "1 field sent: Phone · attempt 2",
    ]);
    expect(eventNotes(ev({ event_type: "sf_sync_failed", detail: { stage: "submit", error: "timeout" } }))).toEqual([
      "Could not hand the record to CRM Upload: timeout",
    ]);
  });

  it("shows empty and boolean values readably", () => {
    expect(showValue(null)).toBe("—");
    expect(showValue(true)).toBe("Yes");
  });
});
