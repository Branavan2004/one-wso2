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
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.

import { describe, expect, it } from "vitest";
import { HttpError } from "@api/http";
import { givePreparingUp, isPreparing } from "./engagementHttp";

describe("isPreparing", () => {
  const err = (status: number, body: string) => new HttpError("/dashboard/travel-costs", status, body);

  it("is true only for a 503 whose body says reason preparing", () => {
    expect(isPreparing(err(503, '{"code":503,"message":"m","reason":"preparing"}'))).toBe(true);
    expect(isPreparing(err(503, '{"code":503,"message":"m"}'))).toBe(false);
    expect(isPreparing(err(503, ""))).toBe(false);
    expect(isPreparing(err(503, "not json"))).toBe(false);
    expect(isPreparing(err(503, "null"))).toBe(false);
    expect(isPreparing(err(500, '{"reason":"preparing"}'))).toBe(false);
    expect(isPreparing(new Error("x"))).toBe(false);
  });

  it("turns false once the app has given up waiting", () => {
    const e = err(503, '{"reason":"preparing"}');
    givePreparingUp(e);
    expect(isPreparing(e)).toBe(false);
  });
});
