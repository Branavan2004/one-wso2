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

import { afterEach, describe, expect, it, vi } from "vitest";
import { bytesOf, captureDownloads } from "@/test/downloads";
import { REVOKE_AFTER_MS, saveCsv } from "./saveCsv";

const text = async (blob: Blob) => new TextDecoder("utf-8", { ignoreBOM: true }).decode(await bytesOf(blob));

describe("saveCsv", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("saves the text under the file name and keeps the URL until the browser has read it", () => {
    vi.useFakeTimers();
    const saved = captureDownloads();
    saveCsv("report.csv", "a,b\r\n");
    expect(saved.filenames).toEqual(["report.csv"]);
    expect(saved.blobs[0].type).toBe("text/csv;charset=utf-8");
    // The text, after the byte-order mark's 3 bytes.
    expect(saved.blobs[0].size).toBe(3 + "a,b\r\n".length);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REVOKE_AFTER_MS);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mis-test");
  });

  it("starts the file with a UTF-8 byte-order mark, so Excel reads the text as UTF-8", async () => {
    const saved = captureDownloads();
    saveCsv("demand.csv", "product,option\r\nWSO2 Hoodie,Black · M\r\n");
    expect(saved.filenames).toEqual(["demand.csv"]);
    expect(saved.blobs[0].type).toBe("text/csv;charset=utf-8");
    expect(await text(saved.blobs[0])).toBe("\uFEFFproduct,option\r\nWSO2 Hoodie,Black · M\r\n");
  });

  it("doesn't add a second mark to text that already has one", async () => {
    const saved = captureDownloads();
    saveCsv("report.csv", "\uFEFFa,b\r\n");
    expect(await text(saved.blobs[0])).toBe("\uFEFFa,b\r\n");
  });
});
