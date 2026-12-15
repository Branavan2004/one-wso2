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

import type { SwagStorePhotoView } from "../api/swagStoreTypes";

/** Photo slots in gallery order. Front is the main photo: cards and cart lines show it. */
export const PHOTO_VIEWS: readonly SwagStorePhotoView[] = [
  "front",
  "back",
  "left",
  "right",
  "top",
  "bottom",
  "detail-1",
  "detail-2",
  "detail-3",
  "detail-4",
];

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Whether a photo URL is tried at all: https only; a dev build also takes http from this machine (the local Blob
 * emulator). Anything else shows the placeholder.
 */
export function loadablePhoto(src: string | null): boolean {
  if (!src) return false;
  try {
    const u = new URL(src);
    return u.protocol === "https:" || (import.meta.env.DEV && u.protocol === "http:" && LOOPBACK.has(u.hostname));
  } catch {
    return false;
  }
}

const MB = 1024 * 1024;

/** The largest photo the backend accepts. */
export const MAX_PHOTO_BYTES = 5 * MB;
/** The largest original the editor will try to scale down. */
export const MAX_SOURCE_BYTES = 25 * MB;
/** Photos are scaled down to fit this many pixels on their longest side. */
export const MAX_PHOTO_EDGE = 1600;

const PHOTO_TYPES: readonly string[] = ["image/jpeg", "image/png", "image/webp"];

const LABELS: Readonly<Record<SwagStorePhotoView, string>> = {
  front: "Front",
  back: "Back",
  left: "Left side",
  right: "Right side",
  top: "Top",
  bottom: "Bottom",
  "detail-1": "Detail 1",
  "detail-2": "Detail 2",
  "detail-3": "Detail 3",
  "detail-4": "Detail 4",
};

/** A size limit as the photo messages say it, e.g. "5 MB", so the messages follow the limits. */
export function megabytes(bytes: number): string {
  return `${Math.round(bytes / MB)} MB`;
}

export function photoLabel(view: SwagStorePhotoView): string {
  return LABELS[view];
}

/** The admin's alt text, or "{product name}, {label}" when there is none. */
export function photoAlt(image: { readonly view: SwagStorePhotoView; readonly alt: string }, productName: string): string {
  return image.alt.trim() || `${productName}, ${photoLabel(image.view)}`;
}

/** Why a picked file can't be used, or null. Large photos pass: they are scaled down before upload. */
export function checkPhotoFile(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return "Use a JPEG, PNG or WebP photo.";
  if (file.size === 0) return "The file is empty.";
  if (file.size > MAX_SOURCE_BYTES) return `Photos are at most ${megabytes(MAX_SOURCE_BYTES)}.`;
  return null;
}
