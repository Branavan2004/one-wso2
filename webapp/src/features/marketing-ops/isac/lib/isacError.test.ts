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
import { HttpError } from "@api/http";
import { isacErrorMessage } from "./isacError";

describe("isacErrorMessage", () => {
  it("shows FastAPI's detail sentence", () => {
    const err = new HttpError("/x", 400, JSON.stringify({ detail: "Max 200 leads per request" }));
    expect(isacErrorMessage(err)).toBe("Max 200 leads per request");
  });

  it("never shows a validation error's list or a raw body", () => {
    const listDetail = new HttpError("/x", 422, JSON.stringify({ detail: [{ msg: "field required" }] }));
    expect(isacErrorMessage(listDetail)).toBe("Something went wrong (HTTP 422).");
    const html = new HttpError("/x", 502, "<html>Bad gateway</html>");
    expect(isacErrorMessage(html)).toBe("Something went wrong (HTTP 502).");
  });
});
