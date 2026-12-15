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

import type {
  ExternalShareStatus,
  OwnPostFailureReason,
  OwnPostRules,
  OwnPostStatus,
  PointValues,
} from "../api/amplifyTypes";

/** LinkedIn's post text limit, used until GET /me/own-posts says otherwise. */
export const OWN_POST_MAX_LENGTH = 3000;

/** The rules a new own post meets while GET /me/own-posts loads: only LinkedIn's limit. */
export const DEFAULT_OWN_POST_RULES: OwnPostRules = {
  weeklyLimit: 0,
  usedThisWeek: 0,
  minLength: 0,
  maxLength: OWN_POST_MAX_LENGTH,
  requiredText: null,
};

/** Each own post written in Amplify, in the words the employee sees. */
export const WRITTEN_POST_STATUS_LABELS: Readonly<Record<OwnPostStatus, string>> = {
  QUEUED: "Posting",
  PUBLISHED: "On LinkedIn",
  FAILED: "Not posted",
};

/** Why a post with a photo wasn't posted, when LinkedIn refused it with its photo. */
export const PHOTO_REFUSED_NOTE = "LinkedIn didn't take the photo (it may have expired). Post it again.";

/** The refused note for a post with `photoCount` photos: "the photo" for one, "the photos" for several. */
export function photoRefusedNote(photoCount: number | undefined): string {
  return (photoCount ?? 1) > 1
    ? "LinkedIn didn't take the photos (they may have expired). Post it again."
    : PHOTO_REFUSED_NOTE;
}

/** Why an own post wasn't posted, in words the employee can act on. */
export const WRITTEN_POST_FAILURES: Readonly<Record<OwnPostFailureReason, string>> = {
  NEEDS_RECONNECT: "Your LinkedIn link expired. Link it again, then write the post again.",
  PROVIDER_REJECTED: "LinkedIn didn't accept this post.",
  RETRIES_EXHAUSTED: "LinkedIn couldn't be reached. Write the post again later.",
};

/** Own posts left this week, or null when there is no weekly limit. */
export function postsLeftThisWeek(rules: OwnPostRules): number | null {
  if (rules.weeklyLimit <= 0) return null;
  return Math.max(0, rules.weeklyLimit - rules.usedThisWeek);
}

/**
 * An own post's length as amplify-api counts it: Unicode code points of the trimmed text (Ballerina's
 * `string.length()`), so an emoji is one character, not two UTF-16 units.
 */
export function postLength(text: string): number {
  return [...text.trim()].length;
}

/** The rule lines under the box: the minimum, the required text, and how hashtags work. One wording for both. */
export function ownPostRuleHints(rules: OwnPostRules): string[] {
  const hints: string[] = [];
  if (rules.minLength > 0) hints.push(`At least ${rules.minLength} characters.`);
  const required = rules.requiredText?.trim();
  if (required) hints.push(`Include ${required}.`);
  hints.push("A #tag becomes a LinkedIn hashtag.");
  return hints;
}

/**
 * Why `text` can't be posted yet under `rules`, or null when it can. Mirrors amplify-api's checks (trimmed text in
 * code points, minimum and maximum length, the required text without case) so the button only enables for a post the
 * API accepts; the API still decides.
 */
export function ownPostProblem(text: string, rules: OwnPostRules): string | null {
  const value = text.trim();
  const length = postLength(value);
  if (!value) return "Write your post first.";
  if (length > rules.maxLength) return `Keep it to ${rules.maxLength} characters.`;
  if (rules.minLength > 0 && length < rules.minLength) return `Write at least ${rules.minLength} characters.`;
  const required = rules.requiredText?.trim();
  if (required && !value.toLowerCase().includes(required.toLowerCase())) return `Include ${required} in your post.`;
  return null;
}

/**
 * Points an approved own post earns, and a featured one in total: the default `OWN_POST` and `OWN_POST_AMPLIFIED`
 * rules, stated where the values in force (GET /point-values) aren't known.
 */
export const OWN_POST_APPROVED_POINTS = 10;
export const OWN_POST_FEATURED_POINTS = 25;

/** The extra points featuring an approved post adds, at the default rules. */
export const OWN_POST_FEATURE_TOP_UP = OWN_POST_FEATURED_POINTS - OWN_POST_APPROVED_POINTS;

/** What a review decision awards: approval, a feature in total, and the extra a feature adds to an approved post. */
export interface OwnPostAwards {
  approved: number;
  featured: number;
  topUp: number;
}

/**
 * The awards at the values in force (GET /point-values `OWN_POST` and `OWN_POST_AMPLIFIED`), each falling back to
 * the default rule while the values load, fail, or lack the action. The top-up is never negative.
 */
export function ownPostAwards(values: PointValues | undefined): OwnPostAwards {
  const approved = values?.OWN_POST ?? OWN_POST_APPROVED_POINTS;
  const featured = values?.OWN_POST_AMPLIFIED ?? OWN_POST_FEATURED_POINTS;
  return { approved, featured, topUp: Math.max(0, featured - approved) };
}

/** Each status in the words the employee and the marketing team see. */
export const OWN_POST_STATUS_LABELS: Readonly<Record<ExternalShareStatus, string>> = {
  PENDING: "Waiting for review",
  APPROVED: "Approved",
  AMPLIFIED: "Featured",
  REJECTED: "Declined",
};

/** Largest photo an own post takes, bytes (amplify-api: 5 MB). */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
/** Longest alt text, characters. */
export const PHOTO_ALT_MAX_LENGTH = 300;
/** The photo types an own post takes. */
export const PHOTO_TYPES: readonly string[] = ["image/jpeg", "image/png"];
/** Most photos on one post while GET /me/own-posts loads, or from an amplify-api that doesn't say. */
export const DEFAULT_MAX_PHOTOS = 5;

/** The photo limits a post must meet: amplify-api's numbers when it sends them, else the defaults above. */
export interface PhotoLimits {
  /** Most photos; 0 = photos are off. */
  max: number;
  /** Largest photo, bytes. */
  maxBytes: number;
  /** Types accepted. */
  types: readonly string[];
  /** Longest alt text, characters. */
  altMax: number;
}

export function photoLimits(rules: OwnPostRules): PhotoLimits {
  return {
    max: rules.maxPhotos ?? DEFAULT_MAX_PHOTOS,
    maxBytes: rules.photoMaxBytes ?? PHOTO_MAX_BYTES,
    types: rules.photoTypes?.length ? rules.photoTypes : PHOTO_TYPES,
    altMax: rules.altTextMaxLength ?? PHOTO_ALT_MAX_LENGTH,
  };
}

/** A size in MB as the employee reads it: 5242880 → "5 MB". */
export function megabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

/** The accepted types as words: ["image/jpeg", "image/png"] → "JPEG or PNG". */
export function typeNames(types: readonly string[]): string {
  const names = types.map((t) => (t.split("/")[1] ?? t).toUpperCase());
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}` : (names[0] ?? "");
}

/** "a JPEG or PNG up to 5 MB", from amplify-api's own limits. */
export function photoRuleText(limits: Pick<PhotoLimits, "types" | "maxBytes">): string {
  return `a ${typeNames(limits.types)} up to ${megabytes(limits.maxBytes)}`;
}

/**
 * Why the attached photos block posting once the rules say fewer are allowed (the rules can arrive after photos
 * were added, or the PO team can lower the limit), or null when they fit.
 */
export function tooManyPhotosMessage(attached: number, max: number): string | null {
  if (attached <= Math.max(0, max)) return null;
  if (max <= 0) return "Photos are off right now. Remove the photos to post.";
  const extra = attached - max;
  return `You can add up to ${max === 1 ? "1 photo" : `${max} photos`}. Remove ${extra === 1 ? "1 photo" : `${extra} photos`} to post.`;
}

/** Why a chosen file can't be an own post's photo, or null when it can (amplify-api checks the bytes again). */
export function photoProblem(file: File, limits: PhotoLimits = photoLimits(DEFAULT_OWN_POST_RULES)): string | null {
  if (!limits.types.includes(file.type)) return `Choose a ${typeNames(limits.types)} photo.`;
  if (file.size > limits.maxBytes) return `That photo is larger than ${megabytes(limits.maxBytes)}.`;
  if (file.size === 0) return "That photo is empty.";
  return null;
}

/**
 * "What you can post": what Write a post supports today and what it doesn't yet, from amplify-api's own numbers, so
 * the note never promises more than the backend takes.
 */
export function whatYouCanPost(rules: OwnPostRules): { supported: string[]; notYet: string[] } {
  const photos = photoLimits(rules);
  const supported = [
    `Text up to ${rules.maxLength.toLocaleString("en-US")} characters, with line breaks, emoji and links`,
    "#hashtags, which become LinkedIn hashtags",
  ];
  if (photos.max > 0) {
    supported.push(
      `${photos.max === 1 ? "1 photo" : `Up to ${photos.max} photos`} (${typeNames(photos.types)}, up to ${megabytes(photos.maxBytes)} each), with alt text`,
    );
  }
  if (rules.minLength > 0) supported.push(`At least ${rules.minLength} characters per post`);
  const required = rules.requiredText?.trim();
  if (required) supported.push(`Every post includes ${required}`);
  if (rules.weeklyLimit > 0) supported.push(`Up to ${rules.weeklyLimit} posts in any 7 days`);
  const notYet = [
    ...(photos.max > 0 ? [] : ["Photos"]),
    "Video, documents and polls",
    "GIFs",
    "@-mentions of people or pages (an @name is posted as plain text)",
    "Saving drafts or scheduling a post",
    "Editing a post after it's posted",
  ];
  return { supported, notYet };
}
