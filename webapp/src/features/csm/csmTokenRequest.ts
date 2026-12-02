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
import type { TokenExchangeRequest } from "@api/tokenExchange";
import { CSM_EXCHANGE_SCOPES, csmClientId } from "@config/apiConfig";

/**
 * What CSM may be given a token for. A loaded app names the client id and
 * scopes it wants, and it is code from another deployment, so the request is
 * checked here: only CSM's own client id, and only scopes on its list. Without
 * this a loaded app could ask for a token to any backend that accepts the
 * exchange.
 *
 * @returns The request unchanged, when it is allowed.
 * @throws When it names another client id, a scope off the list, or CSM's
 *   client id is not configured.
 */
export function csmTokenRequest(request: TokenExchangeRequest): TokenExchangeRequest {
  if (!csmClientId || request.clientId !== csmClientId) {
    throw new Error("Tokens can only be exchanged for the CSM application.");
  }
  const refused = request.scopes.filter((scope) => !CSM_EXCHANGE_SCOPES.includes(scope));
  if (refused.length > 0) {
    throw new Error(`These scopes are not allowed for the CSM application: ${refused.join(", ")}`);
  }
  return request;
}
