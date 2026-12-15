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

import { describe, expect, it, vi } from "vitest";
import { HttpError, RequestTimeoutError, type RequestOptions } from "@api/http";
import { ECHO_READ_TIMEOUT_MS, MEET_APP_QUICK_READ, MEET_APP_READ, meetAppRetry, withTimeoutLadder } from "./salesError";

const timeout = (ms = 5_000) => new RequestTimeoutError("https://api.test/x", ms);

describe("withTimeoutLadder", () => {
  it("asks again on a timeout, each attempt on its own limit, until one answers", async () => {
    const send = vi
      .fn<(options: RequestOptions) => Promise<string>>()
      .mockRejectedValueOnce(timeout())
      .mockRejectedValueOnce(timeout())
      .mockResolvedValueOnce("answer");

    await expect(withTimeoutLadder([1, 2, 3], send)).resolves.toBe("answer");
    expect(send.mock.calls.map(([options]) => options.timeoutMs)).toEqual([1, 2, 3]);
  });

  it("stops at the first answer", async () => {
    const send = vi.fn<(options: RequestOptions) => Promise<string>>().mockResolvedValue("answer");
    await expect(withTimeoutLadder([1, 2, 3], send)).resolves.toBe("answer");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("throws the last timeout once every attempt has timed out", async () => {
    const last = timeout(3);
    const send = vi
      .fn<(options: RequestOptions) => Promise<string>>()
      .mockRejectedValueOnce(timeout(1))
      .mockRejectedValueOnce(timeout(2))
      .mockRejectedValueOnce(last);

    await expect(withTimeoutLadder([1, 2, 3], send)).rejects.toBe(last);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("does not ask again after an answer, even an error — a 403 or 404 here is final", async () => {
    const refused = new HttpError("https://api.test/x", 403, "");
    const send = vi.fn<(options: RequestOptions) => Promise<string>>().mockRejectedValue(refused);

    await expect(withTimeoutLadder([1, 2, 3], send)).rejects.toBe(refused);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not ask again after a network failure; React Query's retry decides that", async () => {
    const send = vi.fn<(options: RequestOptions) => Promise<string>>().mockRejectedValue(new Error("Failed to fetch"));

    await expect(withTimeoutLadder([1, 2, 3], send)).rejects.toThrow("Failed to fetch");
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("meet-app ladders", () => {
  it("end on the old Echo limit, so a read that answered under it still answers", () => {
    expect(MEET_APP_QUICK_READ.at(-1)).toBe(ECHO_READ_TIMEOUT_MS);
    expect(MEET_APP_READ.at(-1)).toBe(ECHO_READ_TIMEOUT_MS);
  });
});

describe("meetAppRetry", () => {
  it("does not retry a timeout — the ladder has already spent every attempt", () => {
    expect(meetAppRetry(0, timeout())).toBe(false);
  });

  it("otherwise follows salesRetry: one retry on a 5xx or network error, none on a 4xx", () => {
    const outage = new HttpError("https://api.test/x", 503, "");
    expect(meetAppRetry(0, outage)).toBe(true);
    expect(meetAppRetry(1, outage)).toBe(false);
    expect(meetAppRetry(0, new Error("Failed to fetch"))).toBe(true);
    expect(meetAppRetry(0, new HttpError("https://api.test/x", 403, ""))).toBe(false);
  });
});
