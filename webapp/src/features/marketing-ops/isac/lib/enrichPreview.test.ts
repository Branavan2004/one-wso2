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
import { providerStatuses } from "./enrichPreview";

describe("providerStatuses", () => {
  it("names each provider's outcome, so an empty result explains itself", () => {
    const statuses = providerStatuses({
      fields: [
        {
          field: "country",
          label: "Country",
          current_value: null,
          new_value: "Sri Lanka",
          source: "apollo",
          has_new: true,
          is_conflict: false,
          all_proposals: [{ source: "apollo", value: "Sri Lanka" }],
        },
      ],
      source_errors: [{ source: "zoominfo", status: "rate_limited" }],
    });
    expect(statuses).toEqual([
      { source: "apollo", kind: "ok", text: "1 field" },
      { source: "zoominfo", kind: "warn", text: "rate limited" },
      { source: "ai", kind: "none", text: "no new data" },
    ]);
  });
});
