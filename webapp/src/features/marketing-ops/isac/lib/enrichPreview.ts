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

// How each enrichment provider did in a lead preview, so the dialog can say why a
// result is empty ("ZoomInfo · rate limited") rather than just showing nothing.

import type { IsacPreview } from "../api/isacTypes";

const SOURCES = ["apollo", "zoominfo", "ai"] as const;

export interface ProviderStatus {
  source: string;
  kind: "ok" | "warn" | "none";
  text: string;
}

/** Each provider's outcome, so an empty result explains itself. */
export function providerStatuses(preview: IsacPreview): ProviderStatus[] {
  const errors = new Map(preview.source_errors.map((e) => [e.source, e.status]));
  return SOURCES.map((source) => {
    const err = errors.get(source);
    if (err) return { source, kind: "warn", text: err === "rate_limited" ? "rate limited" : "unavailable" };
    const count = preview.fields.filter((f) => (f.all_proposals ?? []).some((p) => p.source === source)).length;
    return count > 0
      ? { source, kind: "ok", text: `${count} field${count === 1 ? "" : "s"}` }
      : { source, kind: "none", text: "no new data" };
  });
}
