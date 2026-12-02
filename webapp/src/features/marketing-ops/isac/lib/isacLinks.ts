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

import { isacUrl } from "@config/apiConfig";
import { httpUrl } from "./leadFormat";

// Screens not hosted in One yet open in ISAC itself, when its address is set.
export function isacPageUrl(path: string): string | null {
  const base = httpUrl(isacUrl);
  return base ? `${base.replace(/\/+$/, "")}${path}` : null;
}

export const isacCompanyUrl = (companyId: number) => isacPageUrl(`/companies/${companyId}`);
