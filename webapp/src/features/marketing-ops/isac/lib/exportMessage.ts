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

// What to tell the reader after a leads CSV export. The total comes from ISAC's
// X-Total-Count header; when it's missing the sentence leaves the number out
// rather than print "undefined".
export function exportMessage(r: { total: number | null; truncated: boolean }): string {
  const count = r.total != null ? r.total.toLocaleString() : null;
  return r.truncated
    ? `Downloaded the first 50,000${count ? ` of ${count}` : ""} leads. Narrow the filters for the rest.`
    : `Downloaded ${count ?? "the"} leads as CSV.`;
}
