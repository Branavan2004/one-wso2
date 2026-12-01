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

// The bulk onboarding CSV — the People App's template (config/constant.ts),
// with its required list put right: the backend doesn't require a sub team,
// so neither does this.

export const TEMPLATE_FILENAME = "bulk_onboarding_template.csv";
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** The backend's MAX_BULK_ROWS. */
export const MAX_ROWS = 100;

export const TEMPLATE_HEADERS = [
  "firstName",
  "lastName",
  "workEmail",
  "managerEmail",
  "designation",
  "businessUnit",
  "team",
  "subTeam",
  "unit",
  "startDate",
  "employmentType",
  "company",
  "workLocation",
  "office",
  "title",
  "nicOrPassport",
  "dob",
  "gender",
  "nationality",
  "personalEmail",
  "personalPhone",
  "residentNumber",
  "addressLine1",
  "addressLine2",
  "city",
  "stateOrProvince",
  "postalCode",
  "country",
  "epf",
  "secondaryJobTitle",
  "probationEndDate",
  "agreementEndDate",
  "additionalManagerEmails",
  "emergencyContactName",
  "emergencyContactMobile",
  "emergencyContactRelationship",
  "emergencyContactTelephone",
] as const;

/** What the backend refuses a row without (its processBulkCsvRows). */
export const REQUIRED_COLUMNS = [
  "firstName",
  "lastName",
  "managerEmail",
  "designation",
  "businessUnit",
  "team",
  "startDate",
  "employmentType",
  "company",
  "workLocation",
  "title",
  "nicOrPassport",
  "dob",
  "gender",
  "nationality",
] as const;

export const OPTIONAL_COLUMNS = TEMPLATE_HEADERS.filter((h) => !(REQUIRED_COLUMNS as readonly string[]).includes(h));

/** One filled-in row, so the template shows what goes where. */
export const TEMPLATE_EXAMPLE_ROW = [
  "Jane",
  "Perera",
  "jane.perera@wso2.com",
  "lead@wso2.com",
  "Software Engineer",
  "CORPORATE",
  "CHANNEL SALES",
  "APAC",
  "",
  "2026-05-01",
  "Permanent",
  "WSO2-SRI LANKA",
  "SRI LANKA",
  "",
  "Ms",
  "900123456V",
  "1990-01-15",
  "Female",
  "Sri Lankan",
  "jane.personal@example.com",
  "+94771234567",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "",
  "manager1@wso2.com,manager2@wso2.com",
  "John Perera",
  "+94771111111",
  "Spouse",
  "",
] as const;
