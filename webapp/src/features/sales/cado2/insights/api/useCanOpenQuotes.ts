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

import { cado2Access, useCado2Me } from "@features/sales/cado2/api/useCado2Me";

/**
 * Whether Insights links to quotes' own pages for this person (D199). Someone with Insights only
 * (the INSIGHTS role) can't open quotes, so they see the quote number and the summary panel
 * without the links. Hidden while /me loads, never shown and then taken away.
 */
export function useCanOpenQuotes(): boolean {
  const me = useCado2Me();
  return cado2Access(me.data).canOpenQuotes;
}
