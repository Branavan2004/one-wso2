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
import { HttpError } from "@api/http";
import { adminActivity } from "@features/rewards/testing/fixtures";
import {
  APPROVER_OPTIONS,
  CAPTION_MAX,
  CATALOG_COPY,
  CATALOG_GONE,
  COINS_MAX,
  HINT_MAX,
  LIMIT_TEXT_MAX,
  MAX_PER_YEAR_MAX,
  NAME_MAX,
  activityFormValuesOf,
  catalogFieldError,
  catalogMessageFor,
  charCount,
  checkActivityForm,
  checkGroupForm,
  fieldRefusalOf,
  isNotFound,
  isVersionConflict,
  toActivityInput,
  toCategoryInput,
  toSubcategoryInput,
  type ActivityFormValues,
} from "./catalogForm";

const URL = "https://rewards.example/v1/admin/activities";
const failure = (status: number, body: unknown) =>
  new HttpError(URL, status, typeof body === "string" ? body : JSON.stringify(body));
const coded = (status: number, errorCode: string, message = "words the server chose") =>
  failure(status, { message, errorCode });

/** A form that passes every rule. */
const valid: ActivityFormValues = {
  name: "Fire marshal",
  hint: "",
  coins: "5",
  maxPerYear: "",
  limitText: "",
  approver: "PEOPLE_OPS",
  hackathon: false,
};
const withValues = (overrides: Partial<ActivityFormValues>): ActivityFormValues => ({ ...valid, ...overrides });

describe("the limits", () => {
  it("are the backend's (its plan's call 18)", () => {
    expect(NAME_MAX).toEqual({ CATEGORY: 120, SUBCATEGORY: 120, ACTIVITY: 200 });
    expect(CAPTION_MAX).toBe(200);
    expect(HINT_MAX).toBe(300);
    expect(LIMIT_TEXT_MAX).toBe(60);
    expect(COINS_MAX).toBe(10_000);
    expect(MAX_PER_YEAR_MAX).toBe(127);
  });
});

describe("charCount", () => {
  it("counts the trimmed text", () => {
    expect(charCount("Fire marshal")).toBe(12);
    expect(charCount("  Fire marshal \n")).toBe(12);
    expect(charCount("   ")).toBe(0);
    expect(charCount("")).toBe(0);
  });

  it("counts code points, not UTF-16 units, as the backend counts runes", () => {
    expect("😀".length).toBe(2);
    expect(charCount("😀")).toBe(1);
    expect(charCount("ශ".repeat(200))).toBe(200);
  });

  it("trims what the backend trims: its strings.TrimSpace, not JavaScript's trim()", () => {
    // Go trims U+0085 and JavaScript does not; JavaScript trims U+FEFF and Go does not.
    expect("\u0085".trim()).toBe("\u0085");
    expect(charCount("\u0085a\u0085")).toBe(1);
    expect(charCount("\u3000a\u00a0\u2028")).toBe(1);
    expect("\ufeff".trim()).toBe("");
    expect(charCount("\ufeff")).toBe(1);
  });
});

describe("checkGroupForm", () => {
  it("passes a name and a caption, and a category with no caption", () => {
    expect(checkGroupForm("CATEGORY", { name: "Learning", caption: "Courses and talks" })).toEqual({});
    expect(checkGroupForm("CATEGORY", { name: "Learning", caption: "" })).toEqual({});
    expect(checkGroupForm("SUBCATEGORY", { name: "Safety", caption: "" })).toEqual({});
  });

  it("asks for a name when there is none, or only blanks", () => {
    expect(checkGroupForm("CATEGORY", { name: "", caption: "" }).name).toBe("Enter a name.");
    expect(checkGroupForm("SUBCATEGORY", { name: " \n\t ", caption: "" }).name).toBe("Enter a name.");
  });

  it("passes a category name of 120 characters and refuses 121", () => {
    expect(checkGroupForm("CATEGORY", { name: "ශ".repeat(120), caption: "" })).toEqual({});
    expect(checkGroupForm("CATEGORY", { name: "ශ".repeat(121), caption: "" }).name).toBe(
      "Keep the name to 120 characters or fewer.",
    );
  });

  it("holds a sub-category name to 120 characters too", () => {
    expect(checkGroupForm("SUBCATEGORY", { name: "a".repeat(120), caption: "" })).toEqual({});
    expect(checkGroupForm("SUBCATEGORY", { name: "a".repeat(121), caption: "" }).name).toBe(
      "Keep the name to 120 characters or fewer.",
    );
  });

  it("passes a caption of 200 characters and refuses 201, a category only", () => {
    expect(checkGroupForm("CATEGORY", { name: "L", caption: "😀".repeat(200) })).toEqual({});
    expect(checkGroupForm("CATEGORY", { name: "L", caption: "😀".repeat(201) }).caption).toBe(
      "Keep the caption to 200 characters or fewer.",
    );
    // A sub-category has no caption, so the form never shows one and nothing is checked.
    expect(checkGroupForm("SUBCATEGORY", { name: "S", caption: "x".repeat(500) })).toEqual({});
  });

  it("does not count the blanks around a name", () => {
    expect(checkGroupForm("CATEGORY", { name: ` ${"a".repeat(120)} `, caption: "" })).toEqual({});
  });
});

describe("checkActivityForm", () => {
  it("passes a complete form", () => {
    expect(checkActivityForm(valid)).toEqual({});
    expect(
      checkActivityForm({
        name: "Win a hackathon",
        hint: "Shown to employees",
        coins: "10",
        maxPerYear: "3",
        limitText: "Once",
        approver: "ORGANIZER_OR_PEOPLE_OPS",
        hackathon: true,
      }),
    ).toEqual({});
  });

  it("asks for a name", () => {
    expect(checkActivityForm(withValues({ name: "" })).name).toBe("Enter a name.");
    expect(checkActivityForm(withValues({ name: "   " })).name).toBe("Enter a name.");
  });

  it("passes 200 characters of a name and refuses 201", () => {
    expect(checkActivityForm(withValues({ name: "ශ".repeat(200) }))).toEqual({});
    expect(checkActivityForm(withValues({ name: "ශ".repeat(201) })).name).toBe(
      "Keep the name to 200 characters or fewer.",
    );
  });

  it("is not stricter than the backend about what it trims: 200 characters and a U+0085 pass", () => {
    expect(checkActivityForm(withValues({ name: `${"a".repeat(200)}\u0085` }))).toEqual({});
  });

  it("passes a hint of 300 characters and refuses 301; a blank hint is fine", () => {
    expect(checkActivityForm(withValues({ hint: "😀".repeat(300) }))).toEqual({});
    expect(checkActivityForm(withValues({ hint: "😀".repeat(301) })).hint).toBe(
      "Keep the hint to 300 characters or fewer.",
    );
    expect(checkActivityForm(withValues({ hint: "  " }))).toEqual({});
  });

  it("passes limit wording of 60 characters and refuses 61; blank wording is fine", () => {
    expect(checkActivityForm(withValues({ limitText: "a".repeat(60) }))).toEqual({});
    expect(checkActivityForm(withValues({ limitText: "a".repeat(61) })).limitText).toBe(
      "Keep the limit wording to 60 characters or fewer.",
    );
    expect(checkActivityForm(withValues({ limitText: "" }))).toEqual({});
  });

  it.each(["0", "10001", "1.5", "", "  ", "abc", "-3", "1e3", "5 coins"])("refuses coins of %j", (coins) => {
    expect(checkActivityForm(withValues({ coins })).coins).toBe("Coins must be a whole number from 1 to 10,000.");
  });

  it.each(["1", "10000", " 7 ", "0042"])("passes coins of %j", (coins) => {
    expect(checkActivityForm(withValues({ coins }))).toEqual({});
  });

  it("refuses a yearly limit of 0, 128 and a fraction, and passes blank, 1 and 127", () => {
    const copy = "The yearly limit must be a whole number from 1 to 127, or blank for no limit.";
    expect(checkActivityForm(withValues({ maxPerYear: "0" })).maxPerYear).toBe(copy);
    expect(checkActivityForm(withValues({ maxPerYear: "128" })).maxPerYear).toBe(copy);
    expect(checkActivityForm(withValues({ maxPerYear: "2.5" })).maxPerYear).toBe(copy);
    expect(checkActivityForm(withValues({ maxPerYear: "many" })).maxPerYear).toBe(copy);
    expect(checkActivityForm(withValues({ maxPerYear: "" }))).toEqual({});
    expect(checkActivityForm(withValues({ maxPerYear: "   " }))).toEqual({});
    expect(checkActivityForm(withValues({ maxPerYear: "1" }))).toEqual({});
    expect(checkActivityForm(withValues({ maxPerYear: "127" }))).toEqual({});
  });

  it("asks for an approver", () => {
    expect(checkActivityForm(withValues({ approver: "" })).approver).toBe(
      "Pick who approves claims for this activity.",
    );
  });

  it("reports every broken field at once", () => {
    expect(Object.keys(checkActivityForm(withValues({ name: "", coins: "0", approver: "" }))).sort()).toEqual([
      "approver",
      "coins",
      "name",
    ]);
  });
});

describe("activityFormValuesOf", () => {
  it("starts a new activity empty, with no approver picked and not a hackathon", () => {
    expect(activityFormValuesOf()).toEqual({
      name: "",
      hint: "",
      coins: "",
      maxPerYear: "",
      limitText: "",
      approver: "",
      hackathon: false,
    });
  });

  it("fills the form from an activity, with null as blank and numbers as text", () => {
    const values = activityFormValuesOf(
      adminActivity({
        name: "Win a hackathon",
        hint: "Winners only",
        coins: 10,
        maxPerYear: 2,
        limitText: "Twice",
        approver: "ORGANIZER",
        hackathon: true,
      }),
    );
    expect(values).toEqual({
      name: "Win a hackathon",
      hint: "Winners only",
      coins: "10",
      maxPerYear: "2",
      limitText: "Twice",
      approver: "ORGANIZER",
      hackathon: true,
    });
    expect(activityFormValuesOf(adminActivity({ hint: null, maxPerYear: null, limitText: null }))).toMatchObject({
      hint: "",
      maxPerYear: "",
      limitText: "",
    });
  });

  it("leaves the approver unpicked for an AUTOMATIC activity: it is not one a manager can choose", () => {
    expect(activityFormValuesOf(adminActivity({ approver: "AUTOMATIC" })).approver).toBe("");
  });
});

describe("toActivityInput", () => {
  it("trims the texts and turns the numbers into numbers", () => {
    expect(
      toActivityInput({
        name: "  Fire marshal ",
        hint: " For the floor you sit on\n",
        coins: " 8 ",
        maxPerYear: " 3 ",
        limitText: " Once ",
        approver: "LEAD",
        hackathon: true,
      }),
    ).toEqual({
      name: "Fire marshal",
      hint: "For the floor you sit on",
      coins: 8,
      maxPerYear: 3,
      limitText: "Once",
      approver: "LEAD",
      hackathon: true,
    });
  });

  it("sends null for a blank hint, limit wording and yearly limit, and still names every field", () => {
    const input = toActivityInput(withValues({ hint: "   ", limitText: "", maxPerYear: "  " }));
    expect(input).toEqual({
      name: "Fire marshal",
      hint: null,
      coins: 5,
      maxPerYear: null,
      limitText: null,
      approver: "PEOPLE_OPS",
      hackathon: false,
    });
    expect(Object.keys(input).sort()).toEqual(
      ["approver", "coins", "hackathon", "hint", "limitText", "maxPerYear", "name"].sort(),
    );
  });

  it("refuses to build an input with no approver: the check comes first", () => {
    expect(() => toActivityInput(withValues({ approver: "" }))).toThrow();
  });
});

describe("toCategoryInput and toSubcategoryInput", () => {
  it("trim the name, and the caption, which is always sent, empty when blank", () => {
    expect(toCategoryInput({ name: "  Learning ", caption: " Courses \n", icon: null }, null)).toStrictEqual({
      name: "Learning",
      caption: "Courses",
    });
    expect(toCategoryInput({ name: "Learning", caption: "  ", icon: null }, null)).toStrictEqual({
      name: "Learning",
      caption: "",
    });
    expect(toSubcategoryInput({ name: " Safety ", caption: "ignored", icon: "leaf" })).toStrictEqual({
      name: "Safety",
    });
  });

  it("send no icon for a new category left on Default, and the name of one picked", () => {
    expect(Object.keys(toCategoryInput({ name: "Learning", caption: "", icon: null }, null))).not.toContain("icon");
    expect(toCategoryInput({ name: "Learning", caption: "", icon: "graduation-cap" }, null)).toStrictEqual({
      name: "Learning",
      caption: "",
      icon: "graduation-cap",
    });
  });

  it("send an edit's icon only when it differs from the one the form opened on", () => {
    const edit = (now: string | null, openedOn: string | null) =>
      toCategoryInput({ name: "Learning", caption: "", icon: now }, openedOn);
    // Unchanged: the key is left out, so the backend keeps what it stores, a name the set lacks included.
    expect(Object.keys(edit("graduation-cap", "graduation-cap"))).not.toContain("icon");
    expect(Object.keys(edit(null, null))).not.toContain("icon");
    // Changed: Default clears it, a name sets it.
    expect(edit(null, "graduation-cap")).toStrictEqual({ name: "Learning", caption: "", icon: null });
    expect(edit("trophy", "graduation-cap")).toStrictEqual({ name: "Learning", caption: "", icon: "trophy" });
    expect(edit("trophy", null)).toStrictEqual({ name: "Learning", caption: "", icon: "trophy" });
  });
});

describe("APPROVER_OPTIONS", () => {
  it("lists the five claimable approvers in the spec's order and words, and not AUTOMATIC", () => {
    expect(APPROVER_OPTIONS).toEqual([
      { value: "LEAD", label: "Lead" },
      { value: "PEOPLE_OPS", label: "People Operations" },
      { value: "HOUSE_OR_PEOPLE_OPS", label: "House organizer or People Operations" },
      { value: "ORGANIZER", label: "Organizer" },
      { value: "ORGANIZER_OR_PEOPLE_OPS", label: "Organizer or People Operations" },
    ]);
    expect(APPROVER_OPTIONS.map((o) => o.value)).not.toContain("AUTOMATIC");
  });
});

describe("catalogFieldError", () => {
  it("puts coins_out_of_range on Coins, in the form's words", () => {
    expect(catalogFieldError("coins_out_of_range", "ACTIVITY")).toEqual({
      field: "coins",
      message: "Coins must be a whole number from 1 to 10,000.",
    });
  });

  it("puts each field code on its field", () => {
    expect(catalogFieldError("name_required", "ACTIVITY")?.field).toBe("name");
    expect(catalogFieldError("name_too_long", "CATEGORY")?.field).toBe("name");
    expect(catalogFieldError("caption_too_long", "CATEGORY")?.field).toBe("caption");
    expect(catalogFieldError("hint_too_long", "ACTIVITY")?.field).toBe("hint");
    expect(catalogFieldError("limit_text_too_long", "ACTIVITY")?.field).toBe("limitText");
    expect(catalogFieldError("max_per_year_out_of_range", "ACTIVITY")?.field).toBe("maxPerYear");
    expect(catalogFieldError("approver_not_allowed", "ACTIVITY")?.field).toBe("approver");
    expect(catalogFieldError("icon_invalid", "CATEGORY")?.field).toBe("icon");
  });

  it("puts icon_invalid on a category's Icon, in the form's words, and nowhere else", () => {
    expect(catalogFieldError("icon_invalid", "CATEGORY")).toEqual({
      field: "icon",
      message: "Pick an icon from the list, or Default.",
    });
    expect(catalogFieldError("icon_invalid", "SUBCATEGORY")).toBeUndefined();
    expect(catalogFieldError("icon_invalid", "ACTIVITY")).toBeUndefined();
  });

  it("says 120 for the name of a category or a sub-category and 200 for an activity's", () => {
    expect(catalogFieldError("name_too_long", "CATEGORY")?.message).toBe("Keep the name to 120 characters or fewer.");
    expect(catalogFieldError("name_too_long", "SUBCATEGORY")?.message).toBe(
      "Keep the name to 120 characters or fewer.",
    );
    expect(catalogFieldError("name_too_long", "ACTIVITY")?.message).toBe("Keep the name to 200 characters or fewer.");
  });

  it("has nothing for a code that is not a field's, or a field the kind does not have", () => {
    expect(catalogFieldError("version_conflict", "ACTIVITY")).toBeUndefined();
    expect(catalogFieldError("in_use", "ACTIVITY")).toBeUndefined();
    expect(catalogFieldError("catalog_busy", "ACTIVITY")).toBeUndefined();
    expect(catalogFieldError(undefined, "ACTIVITY")).toBeUndefined();
    expect(catalogFieldError("hint_too_long", "CATEGORY")).toBeUndefined();
    expect(catalogFieldError("caption_too_long", "SUBCATEGORY")).toBeUndefined();
    expect(catalogFieldError("caption_too_long", "ACTIVITY")).toBeUndefined();
    expect(catalogFieldError("coins_out_of_range", "SUBCATEGORY")).toBeUndefined();
    expect(catalogFieldError("toString", "ACTIVITY")).toBeUndefined();
  });
});

describe("fieldRefusalOf", () => {
  it("is the field and words of a 400 with a field's code", () => {
    expect(fieldRefusalOf(coded(400, "coins_out_of_range"), "ACTIVITY")).toEqual({
      field: "coins",
      message: "Coins must be a whole number from 1 to 10,000.",
    });
  });

  it("is nothing for any other status, code or failure", () => {
    expect(fieldRefusalOf(coded(409, "coins_out_of_range"), "ACTIVITY")).toBeUndefined();
    expect(fieldRefusalOf(coded(400, "version_conflict"), "ACTIVITY")).toBeUndefined();
    expect(fieldRefusalOf(failure(400, { message: "version is required" }), "ACTIVITY")).toBeUndefined();
    expect(fieldRefusalOf(new TypeError("Failed to fetch"), "ACTIVITY")).toBeUndefined();
    expect(fieldRefusalOf(null, "ACTIVITY")).toBeUndefined();
  });
});

describe("isVersionConflict", () => {
  it("is true for a 409 version_conflict only", () => {
    expect(isVersionConflict(coded(409, "version_conflict"))).toBe(true);
    expect(isVersionConflict(coded(409, "parent_retired"))).toBe(false);
    expect(isVersionConflict(coded(400, "version_conflict"))).toBe(false);
    expect(isVersionConflict(new Error("version_conflict"))).toBe(false);
  });
});

describe("isNotFound", () => {
  it("is true for a 404, whatever its body, and for nothing else", () => {
    expect(isNotFound(failure(404, { message: "Not found." }))).toBe(true);
    expect(isNotFound(failure(404, "not json"))).toBe(true);
    expect(isNotFound(coded(409, "version_conflict"))).toBe(false);
    expect(isNotFound(failure(503, { message: "Busy." }))).toBe(false);
    expect(isNotFound(new Error("404"))).toBe(false);
    expect(isNotFound(undefined)).toBe(false);
  });
});

describe("catalogMessageFor", () => {
  it.each([
    ["name_required", 400, "Enter a name."],
    ["caption_too_long", 400, "Keep the caption to 200 characters or fewer."],
    ["hint_too_long", 400, "Keep the hint to 300 characters or fewer."],
    ["limit_text_too_long", 400, "Keep the limit wording to 60 characters or fewer."],
    ["coins_out_of_range", 400, "Coins must be a whole number from 1 to 10,000."],
    [
      "max_per_year_out_of_range",
      400,
      "The yearly limit must be a whole number from 1 to 127, or blank for no limit.",
    ],
    ["approver_not_allowed", 400, "Pick who approves claims for this activity."],
    ["icon_invalid", 400, "Pick an icon from the list, or Default."],
    ["in_use", 409, "Claims use this activity, so it can't be deleted. Retire it instead."],
    ["has_children", 409, "Remove everything inside it first. Retired items count too."],
    ["has_active_children", 409, "Retire everything inside it first."],
    ["parent_retired", 409, "Its category or sub-category is retired. Restore that first."],
    ["automatic_activity", 409, "Tenure activities are added automatically and can't be changed here."],
  ])("gives %s the form's own copy, whatever the server said", (code, status, copy) => {
    expect(catalogMessageFor(coded(status, code, "A sentence the server wrote."))).toBe(copy);
    expect(CATALOG_COPY[code as keyof typeof CATALOG_COPY]).toBe(copy);
  });

  it("shows the server's message for version_conflict", () => {
    const message = "Someone changed this activity. Reload to see their change.";
    expect(catalogMessageFor(coded(409, "version_conflict", message))).toBe(message);
  });

  it("shows the server's message for a code it has no copy for", () => {
    expect(catalogMessageFor(coded(503, "catalog_busy", "The catalog is busy. Try again in a moment."))).toBe(
      "The catalog is busy. Try again in a moment.",
    );
    expect(catalogMessageFor(coded(409, "something_new", "Words from a newer backend."))).toBe(
      "Words from a newer backend.",
    );
    expect(catalogMessageFor(coded(429, "rate_limited", "Slow down for a minute."))).toBe("Slow down for a minute.");
  });

  it("shows the server's message for name_too_long, whose number depends on a kind the error does not carry", () => {
    expect(catalogMessageFor(coded(400, "name_too_long", "The name must be 120 characters or fewer."))).toBe(
      "The name must be 120 characters or fewer.",
    );
  });

  it("shows the server's message for a body with no code", () => {
    expect(catalogMessageFor(failure(500, { message: "Something broke on our side." }))).toBe(
      "Something broke on our side.",
    );
  });

  it("says the item is gone for every 404, in the catalog's words and never the server's", () => {
    expect(CATALOG_GONE).toBe("This item no longer exists. Someone may have deleted it.");
    // The backend's real 404 body: a generic router message, with no code.
    expect(catalogMessageFor(failure(404, { message: "The requested resource was not found!" }))).toBe(CATALOG_GONE);
    expect(catalogMessageFor(coded(404, "something_new", "Words from a newer backend."))).toBe(CATALOG_GONE);
    expect(catalogMessageFor(failure(404, "<html>not found</html>"))).toBe(CATALOG_GONE);
  });

  it("falls back to messageFor: M1's wording for a code with no message, a status line for a body with neither", () => {
    expect(catalogMessageFor(failure(429, { errorCode: "rate_limited" }))).toBe(
      "Too many requests. Wait a minute, then try again.",
    );
    expect(catalogMessageFor(failure(500, {}))).toBe("Something went wrong (HTTP 500).");
    expect(catalogMessageFor(failure(502, "<html>gateway</html>"))).toBe("Something went wrong (HTTP 502).");
    expect(catalogMessageFor(new TypeError("Failed to fetch"))).toBe("Failed to fetch");
  });
});
