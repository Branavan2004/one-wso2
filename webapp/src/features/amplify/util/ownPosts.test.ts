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
import {
  DEFAULT_OWN_POST_RULES,
  OWN_POST_FEATURE_TOP_UP,
  OWN_POST_STATUS_LABELS,
  ownPostAwards,
  ownPostProblem,
  ownPostRuleHints,
  megabytes,
  photoLimits,
  photoProblem,
  photoRefusedNote,
  photoRuleText,
  tooManyPhotosMessage,
  typeNames,
  whatYouCanPost,
  postLength,
  postsLeftThisWeek,
} from "./ownPosts";

describe("own post wording", () => {
  it("names each status the way people see it", () => {
    expect(OWN_POST_STATUS_LABELS).toEqual({
      PENDING: "Waiting for review",
      APPROVED: "Approved",
      AMPLIFIED: "Featured",
      REJECTED: "Declined",
    });
  });

  it("features an approved post for the difference between the two rules", () => {
    expect(OWN_POST_FEATURE_TOP_UP).toBe(15);
  });


});

describe("ownPostAwards", () => {
  it("takes approval and the featured total from the values in force, and the top-up as their difference", () => {
    expect(ownPostAwards({ OWN_POST: 12, OWN_POST_AMPLIFIED: 30 })).toEqual({ approved: 12, featured: 30, topUp: 18 });
  });

  it("falls back to 10, 25 and 15 while the values are unknown", () => {
    expect(ownPostAwards(undefined)).toEqual({ approved: 10, featured: 25, topUp: 15 });
    expect(ownPostAwards({ REPOST: 2 })).toEqual({ approved: 10, featured: 25, topUp: 15 });
  });

  it("falls back per action, and never offers a negative top-up", () => {
    expect(ownPostAwards({ OWN_POST: 20 })).toEqual({ approved: 20, featured: 25, topUp: 5 });
    expect(ownPostAwards({ OWN_POST: 40, OWN_POST_AMPLIFIED: 30 })).toEqual({ approved: 40, featured: 30, topUp: 0 });
  });
});

describe("writing an own post", () => {
  const rules = { weeklyLimit: 3, usedThisWeek: 1, minLength: 20, maxLength: 40, requiredText: "#ChoreoLabs" };

  it("accepts a post that meets every rule, with the required text in any case", () => {
    expect(ownPostProblem("  We shipped it today #choreolabs  ", rules)).toBeNull();
  });

  it("says what is missing, in the order amplify-api checks it", () => {
    expect(ownPostProblem("   ", rules)).toBe("Write your post first.");
    expect(ownPostProblem("x".repeat(41), rules)).toBe("Keep it to 40 characters.");
    expect(ownPostProblem("Short #ChoreoLabs", rules)).toBe("Write at least 20 characters.");
    expect(ownPostProblem("A long enough post, no tag", rules)).toBe("Include #ChoreoLabs in your post.");
  });

  it("needs only some text while the rules load", () => {
    expect(ownPostProblem("hi", DEFAULT_OWN_POST_RULES)).toBeNull();
  });

  it("counts the posts left this week, and none to count without a limit", () => {
    expect(postsLeftThisWeek(rules)).toBe(2);
    expect(postsLeftThisWeek({ ...rules, usedThisWeek: 5 })).toBe(0);
    expect(postsLeftThisWeek({ ...rules, weeklyLimit: 0 })).toBeNull();
  });
});

describe("own post length and rule wording", () => {
  it("counts code points of the trimmed text, as amplify-api does", () => {
    expect(postLength("  Hi 🎉🎉  ")).toBe(5);
    expect("Hi 🎉🎉".length).toBe(7);
  });

  it("checks the minimum in code points, so emoji count once", () => {
    const rules = { ...DEFAULT_OWN_POST_RULES, minLength: 5 };
    expect(ownPostProblem("Hi 🎉🎉", rules)).toBeNull();
    expect(ownPostProblem("Hi 🎉", rules)).toBe("Write at least 5 characters.");
  });

  it("states each rule once, the same way the dialog shows it", () => {
    expect(ownPostRuleHints({ ...DEFAULT_OWN_POST_RULES, minLength: 50, requiredText: " #ChoreoLabs " })).toEqual([
      "At least 50 characters.",
      "Include #ChoreoLabs.",
      "A #tag becomes a LinkedIn hashtag.",
    ]);
    expect(ownPostRuleHints(DEFAULT_OWN_POST_RULES)).toEqual(["A #tag becomes a LinkedIn hashtag."]);
  });
});

describe("photoProblem", () => {
  const file = (type: string, size: number) => new File([new Uint8Array(size)], "x", { type });
  it("takes a JPEG or PNG up to 5 MB", () => {
    expect(photoProblem(file("image/jpeg", 10))).toBeNull();
    expect(photoProblem(file("image/png", 5 * 1024 * 1024))).toBeNull();
  });
  it("refuses anything else", () => {
    expect(photoProblem(file("image/gif", 10))).toBe("Choose a JPEG or PNG photo.");
    expect(photoProblem(file("image/png", 5 * 1024 * 1024 + 1))).toBe("That photo is larger than 5 MB.");
    expect(photoProblem(file("image/png", 0))).toBe("That photo is empty.");
  });
});

describe("photoLimits", () => {
  it("uses amplify-api's numbers, else the defaults", () => {
    expect(photoLimits(DEFAULT_OWN_POST_RULES)).toEqual({ max: 5, maxBytes: 5 * 1024 * 1024, types: ["image/jpeg", "image/png"], altMax: 300 });
    expect(photoLimits({ ...DEFAULT_OWN_POST_RULES, maxPhotos: 2, photoMaxBytes: 1024 * 1024, photoTypes: ["image/png"], altTextMaxLength: 100 }))
      .toEqual({ max: 2, maxBytes: 1024 * 1024, types: ["image/png"], altMax: 100 });
  });
  it("words sizes and types", () => {
    expect(megabytes(5 * 1024 * 1024)).toBe("5 MB");
    expect(megabytes(1.5 * 1024 * 1024)).toBe("1.5 MB");
    expect(typeNames(["image/jpeg", "image/png"])).toBe("JPEG or PNG");
    expect(typeNames(["image/png"])).toBe("PNG");
  });
});

describe("whatYouCanPost", () => {
  it("lists photos only while they are on", () => {
    const on = whatYouCanPost({ ...DEFAULT_OWN_POST_RULES, maxPhotos: 5 });
    expect(on.supported.some((l) => l.startsWith("Up to 5 photos"))).toBe(true);
    expect(on.notYet).not.toContain("Photos");
    const off = whatYouCanPost({ ...DEFAULT_OWN_POST_RULES, maxPhotos: 0 });
    expect(off.supported.some((l) => l.includes("photo"))).toBe(false);
    expect(off.notYet[0]).toBe("Photos");
  });
  it("carries the PO team's rules", () => {
    const lines = whatYouCanPost({ ...DEFAULT_OWN_POST_RULES, minLength: 50, requiredText: " #ChoreoLabs ", weeklyLimit: 3 }).supported;
    expect(lines).toContain("At least 50 characters per post");
    expect(lines).toContain("Every post includes #ChoreoLabs");
    expect(lines).toContain("Up to 3 posts in any 7 days");
  });
});

describe("photo limit wording", () => {
  it("names the types and size from amplify-api's limits", () => {
    expect(photoRuleText({ types: ["image/jpeg", "image/png"], maxBytes: 5 * 1024 * 1024 })).toBe("a JPEG or PNG up to 5 MB");
    expect(photoRuleText({ types: ["image/png"], maxBytes: 2.5 * 1024 * 1024 })).toBe("a PNG up to 2.5 MB");
  });
  it("says how many photos to remove, or that photos are off", () => {
    expect(tooManyPhotosMessage(2, 5)).toBeNull();
    expect(tooManyPhotosMessage(3, 1)).toBe("You can add up to 1 photo. Remove 2 photos to post.");
    expect(tooManyPhotosMessage(4, 3)).toBe("You can add up to 3 photos. Remove 1 photo to post.");
    expect(tooManyPhotosMessage(1, 0)).toBe("Photos are off right now. Remove the photos to post.");
    expect(tooManyPhotosMessage(0, 0)).toBeNull();
  });
  it("words the refused note for one photo or several", () => {
    expect(photoRefusedNote(undefined)).toBe("LinkedIn didn't take the photo (it may have expired). Post it again.");
    expect(photoRefusedNote(3)).toBe("LinkedIn didn't take the photos (they may have expired). Post it again.");
  });
});
