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
import { auditEntry } from "@features/rewards/testing/fixtures";
import {
  actionLabel,
  auditChanges,
  auditFieldLabel,
  auditFilterCodec,
  auditItemName,
  fieldLabel,
  valueText,
} from "./auditView";

describe("auditFilterCodec", () => {
  it("keeps a kind and an id that are both valid", () => {
    expect(auditFilterCodec.parse("entityType=ACTIVITY&entityId=fire-marshal")).toEqual({
      entityType: "ACTIVITY",
      entityId: "fire-marshal",
    });
    expect(auditFilterCodec.parse("entityId=safety&entityType=CATEGORY")).toEqual({
      entityType: "CATEGORY",
      entityId: "safety",
    });
    expect(auditFilterCodec.parse("entityType=SUBCATEGORY&entityId=certifications")).toEqual({
      entityType: "SUBCATEGORY",
      entityId: "certifications",
    });
  });

  it("reads a kind outside the three as no filter", () => {
    expect(auditFilterCodec.parse("entityType=OTHER&entityId=x")).toEqual({});
    expect(auditFilterCodec.parse("entityType=activity&entityId=fire-marshal")).toEqual({});
    expect(auditFilterCodec.parse("entityType=&entityId=fire-marshal")).toEqual({});
  });

  it("reads a kind with no id, or an id with no kind, as no filter", () => {
    expect(auditFilterCodec.parse("entityType=ACTIVITY")).toEqual({});
    expect(auditFilterCodec.parse("entityId=fire-marshal")).toEqual({});
  });

  it("reads an id that is not a catalog slug as no filter", () => {
    expect(auditFilterCodec.parse("entityType=ACTIVITY&entityId=Bad_Slug")).toEqual({});
    expect(auditFilterCodec.parse("entityType=ACTIVITY&entityId=")).toEqual({});
    expect(auditFilterCodec.parse(`entityType=ACTIVITY&entityId=${"a".repeat(65)}`)).toEqual({});
  });

  it("reads an empty address as no filter, and ignores what else it carries", () => {
    expect(auditFilterCodec.parse("")).toEqual({});
    expect(auditFilterCodec.parse("retired=1&entityType=ACTIVITY&entityId=fire-marshal")).toEqual({
      entityType: "ACTIVITY",
      entityId: "fire-marshal",
    });
  });

  it("writes both parts, or nothing: the type of a filter holds no other", () => {
    expect(auditFilterCodec.serialize({ entityType: "ACTIVITY", entityId: "fire-marshal" })).toBe(
      "entityType=ACTIVITY&entityId=fire-marshal",
    );
    expect(auditFilterCodec.serialize({})).toBe("");
  });
});

describe("actionLabel", () => {
  it("words each action of the history", () => {
    expect(actionLabel("created")).toBe("Created");
    expect(actionLabel("updated")).toBe("Edited");
    expect(actionLabel("moved_up")).toBe("Moved up");
    expect(actionLabel("moved_down")).toBe("Moved down");
    expect(actionLabel("retired")).toBe("Retired");
    expect(actionLabel("restored")).toBe("Restored");
    expect(actionLabel("deleted")).toBe("Deleted");
  });
});

describe("auditItemName", () => {
  it("is the name after the change", () => {
    expect(auditItemName(auditEntry({ before: { name: "Marshal" }, after: { name: "Fire marshal" } }))).toBe(
      "Fire marshal",
    );
  });

  it("is the name before the change when nothing is left after it (a delete)", () => {
    expect(auditItemName(auditEntry({ action: "deleted", after: null, before: { name: "Fire marshal" } }))).toBe(
      "Fire marshal",
    );
  });

  it("is the id when neither side holds a name", () => {
    expect(auditItemName(auditEntry({ before: null, after: null }))).toBe("fire-marshal");
    expect(auditItemName(auditEntry({ before: { coins: 5 }, after: { coins: 7 } }))).toBe("fire-marshal");
    expect(auditItemName(auditEntry({ before: null, after: { name: "" } }))).toBe("fire-marshal");
    expect(auditItemName(auditEntry({ before: null, after: { name: 7 } }))).toBe("fire-marshal");
  });
});

describe("fieldLabel", () => {
  it("writes a snake_case or camelCase key as a short sentence", () => {
    expect(fieldLabel("max_per_year")).toBe("Max per year");
    expect(fieldLabel("maxPerYear")).toBe("Max per year");
    expect(fieldLabel("sortOrder")).toBe("Sort order");
    expect(fieldLabel("coins")).toBe("Coins");
    expect(fieldLabel("limitText")).toBe("Limit text");
  });

  it("copes with an empty key", () => {
    expect(fieldLabel("")).toBe("");
  });
});

describe("auditFieldLabel", () => {
  it.each([
    ["name", "Name"],
    ["caption", "Caption"],
    ["icon", "Icon"],
    ["hint", "Hint"],
    ["coins", "Coins"],
    ["maxPerYear", "Yearly limit"],
    ["limitText", "Limit wording"],
    ["approver", "Approver"],
    ["hackathon", "Hackathon activity"],
    ["active", "Active"],
    ["sortOrder", "Place"],
  ])("names %s as the form does: %s", (key, label) => {
    expect(auditFieldLabel(key)).toBe(label);
  });

  it("names a snake_case key the same, as the label does not depend on the key's spelling", () => {
    expect(auditFieldLabel("max_per_year")).toBe("Yearly limit");
    expect(auditFieldLabel("limit_text")).toBe("Limit wording");
    expect(auditFieldLabel("sort_order")).toBe("Place");
  });

  it("falls back to the humanised key for a field of a newer backend", () => {
    expect(auditFieldLabel("eligibleGrade")).toBe("Eligible grade");
    expect(auditFieldLabel("review_cycle")).toBe("Review cycle");
  });

  it("never reads the label of an inherited property off the map", () => {
    expect(auditFieldLabel("constructor")).toBe("Constructor");
    expect(auditFieldLabel("toString")).toBe("To string");
  });
});

describe("valueText", () => {
  it("reads null as none", () => {
    expect(valueText(null)).toBe("none");
  });

  it("reads a missing value as none too", () => {
    expect(valueText(undefined)).toBe("none");
  });

  it("reads a boolean as on or off", () => {
    expect(valueText(true)).toBe("on");
    expect(valueText(false)).toBe("off");
  });

  it("reads an empty string as none too, so a field is never shown blank", () => {
    expect(valueText("")).toBe("none");
    expect(valueText("", "caption")).toBe("none");
  });

  it("writes numbers and strings as text", () => {
    expect(valueText(7)).toBe("7");
    expect(valueText(0)).toBe("0");
    expect(valueText("People Operations")).toBe("People Operations");
  });

  it("words the approver as the form's Approver options do", () => {
    expect(valueText("LEAD", "approver")).toBe("Lead");
    expect(valueText("PEOPLE_OPS", "approver")).toBe("People Operations");
    expect(valueText("HOUSE_OR_PEOPLE_OPS", "approver")).toBe("House organizer or People Operations");
    expect(valueText("ORGANIZER", "approver")).toBe("Organizer");
    expect(valueText("ORGANIZER_OR_PEOPLE_OPS", "approver")).toBe("Organizer or People Operations");
    expect(valueText("AUTOMATIC", "approver")).toBe("Added automatically");
  });

  it("keeps an approver of a newer backend as it came, and leaves other keys' strings alone", () => {
    expect(valueText("SOMEONE_NEW", "approver")).toBe("SOMEONE_NEW");
    expect(valueText("LEAD", "name")).toBe("LEAD");
    expect(valueText("LEAD")).toBe("LEAD");
    expect(valueText(null, "approver")).toBe("none");
  });

  it("quotes the word none when it is the value itself, so it is never mistaken for a field with no value", () => {
    expect(valueText("none")).toBe('"none"');
    expect(valueText("none", "caption")).toBe('"none"');
    expect(valueText("None")).toBe("None");
    expect(valueText("")).toBe("none");
  });

  it("writes anything else as JSON", () => {
    expect(valueText({ a: 1 })).toBe('{"a":1}');
    expect(valueText([1, 2])).toBe("[1,2]");
  });

  it("words an icon as the picker does: its label, Default for none, and a name outside the set as it is", () => {
    expect(valueText("trophy", "icon")).toBe("Trophy");
    expect(valueText("graduation-cap", "icon")).toBe("Graduation cap");
    expect(valueText(null, "icon")).toBe("Default");
    expect(valueText(undefined, "icon")).toBe("Default");
    expect(valueText("", "icon")).toBe("Default");
    expect(valueText("sparkle-cloud", "icon")).toBe("sparkle-cloud");
    expect(valueText("none", "icon")).toBe("none");
    expect(valueText("trophy", "name")).toBe("trophy");
  });
});

describe("auditChanges", () => {
  it("lists the keys whose values differ, as the field's label and both values as text", () => {
    expect(auditChanges(auditEntry())).toEqual([{ field: "Coins", before: "5", after: "7" }]);
  });

  it("leaves the keys that did not change out", () => {
    const changes = auditChanges(auditEntry());
    expect(changes.map((c) => c.field)).not.toContain("Name");
    expect(changes.map((c) => c.field)).not.toContain("Approver");
  });

  it("lists every key that differs, in the order the entry holds them", () => {
    const entry = auditEntry({
      before: { name: "Marshal", coins: 5, maxPerYear: null, hackathon: false },
      after: { name: "Fire marshal", coins: 7, maxPerYear: 2, hackathon: false },
    });
    expect(auditChanges(entry)).toEqual([
      { field: "Name", before: "Marshal", after: "Fire marshal" },
      { field: "Coins", before: "5", after: "7" },
      { field: "Yearly limit", before: "none", after: "2" },
    ]);
  });

  it("names the fields as the form does and the approver as its options do", () => {
    const entry = auditEntry({
      before: { limitText: null, maxPerYear: 1, approver: "LEAD", hackathon: false, sortOrder: 2 },
      after: { limitText: "Once", maxPerYear: 2, approver: "PEOPLE_OPS", hackathon: true, sortOrder: 3 },
    });
    expect(auditChanges(entry)).toEqual([
      { field: "Limit wording", before: "none", after: "Once" },
      { field: "Yearly limit", before: "1", after: "2" },
      { field: "Approver", before: "Lead", after: "People Operations" },
      { field: "Hackathon activity", before: "off", after: "on" },
      { field: "Place", before: "2", after: "3" },
    ]);
  });

  it("shows a caption that was empty as none, not as a blank", () => {
    const entry = auditEntry({
      entityType: "CATEGORY",
      before: { name: "Safety", caption: "" },
      after: { name: "Safety", caption: "Keeping people safe" },
    });
    expect(auditChanges(entry)).toEqual([{ field: "Caption", before: "none", after: "Keeping people safe" }]);
  });

  it.each([
    ["an empty caption becomes the word none", "", "none", "none", '"none"'],
    ["the word none is blanked again", "none", "", '"none"', "none"],
  ])("keeps a change when %s, whose two sides word alike without the quotes", (_name, was, now, before, after) => {
    const entry = auditEntry({
      entityType: "CATEGORY",
      before: { name: "Safety", caption: was },
      after: { name: "Safety", caption: now },
    });
    expect(auditChanges(entry)).toEqual([{ field: "Caption", before, after }]);
  });

  it.each([
    ["an empty string and null", "", null],
    ["null and a missing key", null, undefined],
    ["an empty string and a missing key", "", undefined],
  ])("does not list %s as a change: both hold no value", (_name, was, now) => {
    const entry = auditEntry({
      entityType: "CATEGORY",
      before: { name: "Safety", caption: was },
      after: now === undefined ? { name: "Safety" } : { name: "Safety", caption: now },
    });
    expect(auditChanges(entry)).toEqual([]);
  });

  it("does not list a value that is the same on both sides, a flag, a number or a structure included", () => {
    const entry = auditEntry({
      before: { coins: 0, hackathon: false, limitText: "none", extra: { a: [1, 2] } },
      after: { coins: 0, hackathon: false, limitText: "none", extra: { a: [1, 2] } },
    });
    expect(auditChanges(entry)).toEqual([]);
  });

  it("lists a structure that differs", () => {
    const entry = auditEntry({ before: { extra: { a: [1, 2] } }, after: { extra: { a: [1, 3] } } });
    expect(auditChanges(entry)).toEqual([{ field: "Extra", before: '{"a":[1,2]}', after: '{"a":[1,3]}' }]);
  });

  it("shows the state of the item itself, as the backend stores it", () => {
    const retired = auditEntry({
      action: "retired",
      before: { name: "Fire marshal", active: true, sortOrder: 1 },
      after: { name: "Fire marshal", active: false, sortOrder: 1 },
    });
    expect(auditChanges(retired)).toEqual([{ field: "Active", before: "on", after: "off" }]);
    const moved = auditEntry({
      action: "moved_up",
      before: { name: "Fire marshal", active: true, sortOrder: 2 },
      after: { name: "Fire marshal", active: true, sortOrder: 1 },
    });
    expect(auditChanges(moved)).toEqual([{ field: "Place", before: "2", after: "1" }]);
  });

  it("words an icon change in the picker's labels", () => {
    const icon = (was: unknown, now: unknown) =>
      auditChanges(
        auditEntry({
          entityType: "CATEGORY",
          before: { name: "Learning", caption: "", icon: was },
          after: { name: "Learning", caption: "", icon: now },
        }),
      );
    expect(icon("trophy", "leaf")).toEqual([{ field: "Icon", before: "Trophy", after: "Leaf" }]);
    expect(icon(null, "trophy")).toEqual([{ field: "Icon", before: "Default", after: "Trophy" }]);
    expect(icon("trophy", null)).toEqual([{ field: "Icon", before: "Trophy", after: "Default" }]);
    expect(icon("sparkle-cloud", "leaf")).toEqual([{ field: "Icon", before: "sparkle-cloud", after: "Leaf" }]);
    expect(icon("leaf", "leaf")).toEqual([]);
  });

  it("lists no icon change when a row from before icons holds none and the next holds null", () => {
    const entry = auditEntry({
      entityType: "CATEGORY",
      before: { name: "Learning", caption: "" },
      after: { name: "Learning", caption: "Courses", icon: null },
    });
    expect(auditChanges(entry)).toEqual([{ field: "Caption", before: "none", after: "Courses" }]);
  });

  it("lists a key that only one side holds", () => {
    const entry = auditEntry({ before: { name: "Fire marshal" }, after: { name: "Fire marshal", caption: "Safety" } });
    expect(auditChanges(entry)).toEqual([{ field: "Caption", before: "none", after: "Safety" }]);
  });

  it("is empty for a create, which has no earlier state", () => {
    expect(auditChanges(auditEntry({ action: "created", before: null }))).toEqual([]);
  });

  it("is empty for a delete, which has no later state", () => {
    expect(auditChanges(auditEntry({ action: "deleted", after: null }))).toEqual([]);
  });

  it("is empty for an edit that changed nothing", () => {
    expect(auditChanges(auditEntry({ before: { coins: 5 }, after: { coins: 5 } }))).toEqual([]);
  });
});
