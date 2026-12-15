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

import type { UrlViewCodec } from "@hooks/useUrlViewState";

/**
 * The address of a screen whose list is narrowed to one status: `?status=waiting`, in lower case, for a list that
 * takes its statuses from one set (My Claims, Payments). A status it does not know, or none, reads as undefined, so
 * a stale or mistyped link shows the unnarrowed list rather than an error. The backend takes the upper-case form.
 *
 * @param statuses - Every status the address may name, in the backend's upper case
 */
export function statusViewCodec<S extends string>(
  statuses: readonly S[],
): UrlViewCodec<{ readonly status: S | undefined }> {
  const byParam: ReadonlyMap<string, S> = new Map(statuses.map((status) => [status.toLowerCase(), status]));
  return {
    parse(search) {
      return { status: byParam.get(new URLSearchParams(search).get("status") ?? "") };
    },
    serialize({ status }) {
      return status ? `status=${status.toLowerCase()}` : "";
    },
  };
}
