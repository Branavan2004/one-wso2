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

// The page's own config, as it was when this file was loaded.
const original = window.config;

/**
 * For tests: sets the `aiSalesJourney` preview flag on or off, keeping every other setting of the page's config.
 *
 * @param on - Whether the flag is on.
 */
export function setAiJourney(on: boolean): void {
  window.config = {
    ...(original ?? {}),
    ONE_WSO2_PREVIEW_FEATURES: { ...(original?.ONE_WSO2_PREVIEW_FEATURES ?? {}), aiSalesJourney: on },
  } as Window["config"];
}

/** For tests: switches the `aiSalesJourney` preview flag on. */
export const aiJourneyOn = (): void => setAiJourney(true);

/** For tests: puts the page's own config back as it was when this file was loaded, which undoes `setAiJourney`. */
export const restoreFlags = (): void => {
  window.config = original;
};
