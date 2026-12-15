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
import { statusViewCodec } from "./statusViewCodec";

type Status = "OPEN" | "SHUT";
const codec = statusViewCodec<Status>(["OPEN", "SHUT"]);

describe("statusViewCodec", () => {
  it.each([
    ["status=open", "OPEN"],
    ["status=shut", "SHUT"],
  ])("reads %s as the %s list", (search, status) => {
    expect(codec.parse(search)).toEqual({ status });
  });

  it.each(["", "status=", "status=OPEN", "status=ajar", "status=%3Cb%3E", "x=1"])(
    "reads %j as no status, so a stale or mistyped link shows the whole list rather than an error",
    (search) => {
      expect(codec.parse(search)).toEqual({ status: undefined });
    },
  );

  it("takes the first status when an address repeats it, and ignores other parameters", () => {
    expect(codec.parse("sent=RW-0012&status=shut&status=open")).toEqual({ status: "SHUT" });
  });

  it("writes the status in lower case, and nothing for no status, so the default view is a bare address", () => {
    expect(codec.serialize({ status: "OPEN" })).toBe("status=open");
    expect(codec.serialize({ status: undefined })).toBe("");
  });

  it("reads back what it writes", () => {
    for (const status of ["OPEN", "SHUT", undefined] as const) {
      expect(codec.parse(codec.serialize({ status }))).toEqual({ status });
    }
  });
});
