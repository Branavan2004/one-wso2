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
import { HttpError } from "@api/http";
import { BULK_POLL_MS, bulkRunPollInterval } from "./useIsac";

// The decision useIsacBulkRun hands to TanStack Query's refetchInterval, after
// each read of a bulk run's progress.

const RUNNING = { status: "running", done: 40, total: 100 };
const http = (status: number) => new HttpError("/lead-enrichment/bulk/r1", status, "");

describe("bulkRunPollInterval", () => {
  it("keeps polling while the run is running", () => {
    expect(bulkRunPollInterval({ data: RUNNING, error: null })).toBe(BULK_POLL_MS);
  });

  it("keeps polling before the first answer arrives", () => {
    expect(bulkRunPollInterval({ data: undefined, error: null })).toBe(BULK_POLL_MS);
  });

  it("stops once the run has finished, however it ended", () => {
    for (const status of ["done", "failed", "interrupted"]) {
      expect(bulkRunPollInterval({ data: { ...RUNNING, status }, error: null })).toBe(false);
    }
  });

  it("stops after a 4xx, even with earlier progress, since asking again won't change it", () => {
    expect(bulkRunPollInterval({ data: RUNNING, error: http(404) })).toBe(false);
    expect(bulkRunPollInterval({ data: undefined, error: http(403) })).toBe(false);
  });

  it("keeps polling after a 5xx or a network failure, so the run can recover", () => {
    expect(bulkRunPollInterval({ data: RUNNING, error: http(503) })).toBe(BULK_POLL_MS);
    expect(bulkRunPollInterval({ data: RUNNING, error: new TypeError("Failed to fetch") })).toBe(BULK_POLL_MS);
  });
});
