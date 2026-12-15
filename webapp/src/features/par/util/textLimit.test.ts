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
import { DEFAULT_TEXT_MAX_LENGTH, isTextRefused, textLength, textLimitMessage, textLimitNotice } from "./textLimit";

describe("textLimit", () => {
  // The backend's own tests count the same texts, so both sides count alike.
  it("counts a text's characters, not its formatting", () => {
    expect(
      textLength("<p><strong>Shipped</strong> the port &amp; the queue</p><ul><li>Two&nbsp;&nbsp;spaces</li></ul>"),
    ).toBe(39);
    expect(textLength("Line one\nLine two")).toBe(16);
    expect(textLength("<p>ශ්‍රී ලංකා</p>")).toBe(10);
    expect(textLength("<p>\u{1F389} done</p>")).toBe(6);
    expect(textLength("a <b> c")).toBe(7);
    // No real entity is longer than 32 characters between "&" and ";", so a longer one counts in full.
    expect(textLength(`<p>&${"x".repeat(32)};</p>`)).toBe(1);
    expect(textLength(`<p>&${"x".repeat(33)};</p>`)).toBe(35);
  });

  it("always says how long a text is, and what stops it saving once it's over the limit", () => {
    expect(textLimitMessage(textLimitNotice("", DEFAULT_TEXT_MAX_LENGTH))).toBe("0 of 10,000 characters");
    expect(textLimitMessage(textLimitNotice("<p>Hello</p>", DEFAULT_TEXT_MAX_LENGTH))).toBe("5 of 10,000 characters");
    expect(textLimitMessage(textLimitNotice("x".repeat(10000), DEFAULT_TEXT_MAX_LENGTH))).toBe(
      "10,000 of 10,000 characters",
    );
    expect(textLimitMessage(textLimitNotice("x".repeat(10001), DEFAULT_TEXT_MAX_LENGTH))).toBe(
      "Too long by 1 character. Shorten it to save.",
    );
    expect(textLimitMessage(textLimitNotice("x".repeat(10412), DEFAULT_TEXT_MAX_LENGTH))).toBe(
      "Too long by 412 characters. Shorten it to save.",
    );
    const heavy = `<p>${"<strong><em><u>x</u></em></strong>".repeat(3)}</p>`;
    expect(textLimitMessage(textLimitNotice(heavy, 20))).toBe(
      "Too much formatting to save. Remove some formatting or links.",
    );
    expect(isTextRefused(heavy, 20)).toBe(true);
    expect(isTextRefused("x".repeat(20), 20)).toBe(false);
    expect(isTextRefused("x".repeat(21), 20)).toBe(true);
  });
});
