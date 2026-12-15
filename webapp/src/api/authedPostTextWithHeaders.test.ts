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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@api/authBridge", () => ({ refreshAccessToken: vi.fn() }));

import { HttpError, authedPostTextWithHeaders } from "./http";

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("authedPostTextWithHeaders", () => {
  it("posts the JSON body and returns the text with the response's headers", async () => {
    fetchMock.mockResolvedValue(
      new Response("orderNo,placedAt\r\n", { status: 200, headers: { "X-Report-Truncated": "true" } }),
    );
    const { text, headers } = await authedPostTextWithHeaders("https://api.test/r", "opaque-token", { email: "a@b.c" }, {
      Accept: "text/csv",
    });
    expect(text).toBe("orderNo,placedAt\r\n");
    expect(headers.get("x-report-truncated")).toBe("true");
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ email: "a@b.c" }));
    expect((init.headers as Record<string, string>).Accept).toBe("text/csv");
  });

  it("throws an HttpError for a refusal, as authedPostText does", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ message: "No." }), { status: 400 }));
    await expect(authedPostTextWithHeaders("https://api.test/r", "opaque-token", {})).rejects.toBeInstanceOf(HttpError);
  });
});
