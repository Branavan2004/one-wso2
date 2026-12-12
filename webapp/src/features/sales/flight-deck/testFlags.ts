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

/** For tests: switch the AI Sales Journey preview flag on or off, and put the page's own config back afterwards. */
const original = window.config;

export function setAiJourney(on: boolean): void {
  window.config = {
    ...(original ?? {}),
    ONE_WSO2_PREVIEW_FEATURES: { ...(original?.ONE_WSO2_PREVIEW_FEATURES ?? {}), aiSalesJourney: on },
  } as Window["config"];
}

export const aiJourneyOn = (): void => setAiJourney(true);

export const restoreFlags = (): void => {
  window.config = original;
};
