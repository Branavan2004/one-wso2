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

import type { Campaign } from "../api/engagementTypes";

/**
 * "Other / Not campaign related": a marketing event that belongs to no Salesforce campaign. The Campaign field stays
 * required; this is the choice for events with none. The backend stores the id as is and never looks it up in Salesforce.
 */
export const CAMPAIGN_NONE: Campaign = { id: "NON_CAMPAIGN", name: "Other / Not campaign related" };

export const isNoCampaign = (id: string | undefined | null): boolean => id === CAMPAIGN_NONE.id;
