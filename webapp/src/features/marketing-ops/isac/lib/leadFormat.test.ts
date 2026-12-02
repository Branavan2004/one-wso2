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

import { describe, expect, it } from "vitest";
import type { IsacLeadRow } from "../api/isacTypes";
import { formatDate, formatDateTime, formatLocation, httpUrl, leadInitials, leadName } from "./leadFormat";

function lead(fields: Partial<IsacLeadRow>): IsacLeadRow {
  return {
    id: 7,
    email: null,
    first_name: null,
    last_name: null,
    job_title: null,
    seniority: null,
    company_id: null,
    raw_company_name: null,
    lead_stage: null,
    lead_type: null,
    enrichment_status: null,
    country: null,
    state: null,
    city: null,
    region: null,
    ...fields,
  };
}

describe("leadName", () => {
  it("uses the full name, then the email's local part, then the id", () => {
    expect(leadName(lead({ first_name: "Ada", last_name: "Lovelace" }))).toBe("Ada Lovelace");
    expect(leadName(lead({ email: "ada.l@example.com" }))).toBe("ada.l");
    expect(leadName(lead({}))).toBe("Lead #7");
  });
});

describe("leadInitials", () => {
  it("takes two letters from the name or the email", () => {
    expect(leadInitials(lead({ first_name: "Ada", last_name: "Lovelace" }))).toBe("AL");
    expect(leadInitials(lead({ email: "grace.hopper@example.com" }))).toBe("GH");
    expect(leadInitials(lead({}))).toBe("?");
  });
});

describe("formatLocation", () => {
  it("joins the parts and re-cases shouted words, leaving short codes alone", () => {
    expect(formatLocation("SANTA CLARA", "CA", "USA")).toBe("Santa Clara, CA, USA");
  });

  it("skips empty and placeholder parts", () => {
    expect(formatLocation("null", "Novosibirsk Oblast", "Russia")).toBe("Novosibirsk Oblast, Russia");
    expect(formatLocation(null, " ", "None")).toBe("");
  });
});

describe("httpUrl", () => {
  it("keeps http(s) addresses and drops anything else", () => {
    expect(httpUrl(" https://www.linkedin.com/in/ada ")).toBe("https://www.linkedin.com/in/ada");
    expect(httpUrl("javascript:alert(1)")).toBeNull();
    expect(httpUrl("linkedin.com/in/ada")).toBeNull();
    expect(httpUrl(null)).toBeNull();
  });
});

describe("ISAC dates", () => {
  it("shows a bare date as that calendar day in every time zone", () => {
    const day = new Date(Date.UTC(2026, 2, 5)).toLocaleDateString(undefined, { dateStyle: "medium", timeZone: "UTC" });
    expect(formatDate("2026-03-05")).toBe(day);
  });

  it("reads a timestamp without a zone as UTC", () => {
    expect(formatDateTime("2026-03-05T10:00:00")).toBe(formatDateTime("2026-03-05T10:00:00Z"));
    expect(formatDate("2026-03-05T10:00:00")).toBe(formatDate("2026-03-05T10:00:00Z"));
  });
});
