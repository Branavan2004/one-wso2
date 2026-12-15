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

import { HttpError, authedPostBlob } from "./http";

const token = "opaque-token";
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("authedPostBlob", () => {
  it("sends the file's own bytes with its type and the bearer token, and reads the JSON answer", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ linkedinImageUrn: "urn:li:image:A" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const photo = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" });

    const out = await authedPostBlob<{ linkedinImageUrn: string }>("https://api.test/own-posts/photos", token, photo, "image/png");

    expect(out).toEqual({ linkedinImageUrn: "urn:li:image:A" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.test/own-posts/photos");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(photo);
    const headers = init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("image/png");
    expect(headers.Authorization).toBe(`Bearer ${token}`);
  });

  it("throws an HttpError with the status and body on a refusal", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ code: "INVALID_PHOTO" }), { status: 422 }));
    const err = await authedPostBlob("https://api.test/own-posts/photos", token, new Blob(["x"]), "image/jpeg").catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).status).toBe(422);
    expect((err as HttpError).responseBody).toContain("INVALID_PHOTO");
  });
});
