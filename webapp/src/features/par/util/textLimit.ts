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

/** The backend's limit on any PAR text (textMaxLength), for when it isn't known yet. */
export const DEFAULT_TEXT_MAX_LENGTH = 10000;
/** How many times its limit a text's stored HTML may be, as the backend allows: room for any real formatting (a text
 * that's a list of links is about 2.5 times its text). */
const STORED_LENGTH_FACTOR = 5;

// Rich text comes from the editor as HTML, which starts with one of the editor's blocks. Anything else is plain text:
// a 360° answer, or an answer saved before the editor.
const HTML_TEXT = /^\s*<(p|ol|ul|h[1-6]|blockquote|pre)[\s>]/i;

/** How many characters a text counts against its limit: its text, as the backend counts it (richTextLength). Tags and
 * line breaks don't count, and an entity such as "&amp;" counts as the one character it shows, up to 32 characters
 * between "&" and ";" as no real entity is longer (a tag is taken not to hold "<", as the backend takes it). Plain
 * text is counted as it is but for its line breaks. Characters are code points, so an emoji is one. */
export function textLength(value: string): number {
  const text = HTML_TEXT.test(value) ? value.replace(/<[^<>]*>/g, "").replace(/&#?[a-z0-9]{1,32};/gi, "x") : value;
  return Array.from(text.replace(/[\r\n]/g, "")).length;
}

/** What to say under a text box about its length: always how long it is against the limit; over the limit, or with
 * more formatting than the backend stores, what stops it saving instead. */
export type TextLimitNotice =
  | { kind: "length"; length: number; limit: number }
  | { kind: "tooLong"; over: number }
  | { kind: "tooMuchFormatting" };

export function textLimitNotice(value: string, limit: number): TextLimitNotice {
  const length = textLength(value);
  if (length > limit) return { kind: "tooLong", over: length - limit };
  const storedLimit = limit * STORED_LENGTH_FACTOR;
  if (value.length > storedLimit && Array.from(value).length > storedLimit) return { kind: "tooMuchFormatting" };
  return { kind: "length", length, limit };
}

/** Whether the backend would refuse a text as it is: over its limit, or with too much formatting. */
export function isTextRefused(value: string, limit: number): boolean {
  return textLimitNotice(value, limit).kind !== "length";
}

export function textLimitMessage(notice: TextLimitNotice): string {
  if (notice.kind === "length") {
    return `${notice.length.toLocaleString()} of ${notice.limit.toLocaleString()} characters`;
  }
  if (notice.kind === "tooLong") {
    return `Too long by ${notice.over.toLocaleString()} character${notice.over === 1 ? "" : "s"}. Shorten it to save.`;
  }
  return "Too much formatting to save. Remove some formatting or links.";
}
