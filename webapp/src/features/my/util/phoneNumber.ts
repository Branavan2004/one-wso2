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

// The people-app backend's PHONE_PATTERN (modules/database/types.bal), which
// people-app's own screens also check: digits, spaces and + - ( ), with at
// least one digit. Deliberately nothing about length or the first character —
// "(011) 234 5678" and a five-digit extension are both real numbers.
//
// The backend applies it to personal phone and resident number. It checks
// nothing on an emergency contact; people-app checks this there too.
const PHONE_PATTERN = /^[0-9+\-()\s]*[0-9][0-9+\-()\s]*$/;

export function isPhoneNumber(value: string): boolean {
  return PHONE_PATTERN.test(value);
}
