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
import { DIRECTORY_CATALOG, hrefSection, relatedApps, searchDirectories } from "./directoryCatalog";

describe("hrefSection", () => {
  it("is the first path segment of an in-app href", () => {
    expect(hrefSection("/legal/nda")).toBe("/legal");
    expect(hrefSection("/me/leave")).toBe("/me");
  });

  it("is null for external links", () => {
    expect(hrefSection("https://example.test/x", true)).toBeNull();
    expect(hrefSection("//example.test/x")).toBeNull();
  });
});

describe("relatedApps", () => {
  it("lists the other apps in the best match's category, scored ones first", () => {
    const ranked = searchDirectories("legal");
    const [best] = ranked;
    const related = relatedApps(best, ranked);
    expect(related.length).toBeGreaterThan(0);
    expect(related.every((e) => e.category === best.category && e.id !== best.id)).toBe(true);
    // The scored apps keep their search order at the front.
    const scored = ranked.filter((e) => e.category === best.category && e.id !== best.id);
    expect(related.slice(0, scored.length).map((e) => e.id)).toEqual(scored.slice(0, related.length).map((e) => e.id));
  });

  it("caps the list", () => {
    const best = DIRECTORY_CATALOG.find((e) => e.category === "Me" && e.hasWebApp);
    expect(best).toBeDefined();
    expect(relatedApps(best!, [], undefined, 3).length).toBeLessThanOrEqual(3);
  });
});
