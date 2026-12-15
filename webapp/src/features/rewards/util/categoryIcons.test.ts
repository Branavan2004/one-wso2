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
import { AwardIcon, GraduationCapIcon, HandHeartIcon, LeafIcon, TrophyIcon } from "@wso2/oxygen-ui-icons-react";
import {
  CATEGORY_ICONS,
  DEFAULT_CATEGORY_ICON,
  categoryIconLabel,
  categoryIconOf,
  knownCategoryIcon,
} from "./categoryIcons";

describe("CATEGORY_ICONS", () => {
  it("offers about two dozen icons, each with a kebab-case Lucide name, a label and its component", () => {
    expect(CATEGORY_ICONS.length).toBeGreaterThanOrEqual(20);
    for (const { name, label, Icon } of CATEGORY_ICONS) {
      expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(label.trim()).not.toBe("");
      expect(Icon).toBeTruthy();
    }
  });

  it("names each icon and each label once, and never the default's own", () => {
    const names = CATEGORY_ICONS.map((icon) => icon.name);
    const labels = CATEGORY_ICONS.map((icon) => icon.label);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(labels).size).toBe(labels.length);
    expect(names).not.toContain(DEFAULT_CATEGORY_ICON.name);
    expect(labels).not.toContain(DEFAULT_CATEGORY_ICON.label);
  });

  it("has an icon for each starting category's theme", () => {
    const names = CATEGORY_ICONS.map((icon) => icon.name);
    expect(names).toEqual(expect.arrayContaining(["graduation-cap", "leaf", "users", "calendar", "trophy"]));
  });
});

describe("DEFAULT_CATEGORY_ICON", () => {
  it("is the award, labelled Default", () => {
    expect(DEFAULT_CATEGORY_ICON).toEqual({ name: "award", label: "Default", Icon: AwardIcon });
  });
});

describe("categoryIconOf", () => {
  it("gives a known name its icon", () => {
    expect(categoryIconOf("graduation-cap")).toBe(GraduationCapIcon);
    expect(categoryIconOf("hand-heart")).toBe(HandHeartIcon);
    expect(categoryIconOf("trophy")).toBe(TrophyIcon);
    expect(categoryIconOf("leaf")).toBe(LeafIcon);
  });

  it("gives null, a missing icon and a name outside the set the default", () => {
    expect(categoryIconOf(null)).toBe(AwardIcon);
    expect(categoryIconOf(undefined)).toBe(AwardIcon);
    expect(categoryIconOf("")).toBe(AwardIcon);
    expect(categoryIconOf("not-an-icon")).toBe(AwardIcon);
    expect(categoryIconOf("Trophy")).toBe(AwardIcon);
    expect(categoryIconOf("toString")).toBe(AwardIcon);
  });
});

describe("categoryIconLabel", () => {
  it("gives a known name its label", () => {
    expect(categoryIconLabel("graduation-cap")).toBe("Graduation cap");
    expect(categoryIconLabel("trophy")).toBe("Trophy");
  });

  it("calls null and a missing icon Default", () => {
    expect(categoryIconLabel(null)).toBe("Default");
    expect(categoryIconLabel(undefined)).toBe("Default");
    expect(categoryIconLabel("")).toBe("Default");
  });

  it("gives a name outside the set as it is", () => {
    expect(categoryIconLabel("sparkle-cloud")).toBe("sparkle-cloud");
  });
});

describe("knownCategoryIcon", () => {
  it("keeps a name in the set, and makes anything else null (the default)", () => {
    expect(knownCategoryIcon("leaf")).toBe("leaf");
    expect(knownCategoryIcon(null)).toBeNull();
    expect(knownCategoryIcon(undefined)).toBeNull();
    expect(knownCategoryIcon("sparkle-cloud")).toBeNull();
    expect(knownCategoryIcon("award")).toBeNull();
  });
});
