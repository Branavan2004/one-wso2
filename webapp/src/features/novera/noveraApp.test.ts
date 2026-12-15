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
import { PERSPECTIVES, findPerspectiveByPath } from "@constants/perspectives";
import { isEdgeToEdgeLocation } from "@layouts/fullPageRoutes";

describe("Novera as an app", () => {
  it("is in the app registry, opening at /novera with New chat", () => {
    const novera = PERSPECTIVES.find((p) => p.key === "novera");
    expect(novera).toMatchObject({ access: true, path: "/novera", forwardsToFirstItem: true });
    expect(novera?.sections?.map((s) => s.id)).toEqual(["novera-new-chat"]);
    expect(findPerspectiveByPath("/novera")?.key).toBe("novera");
  });

  it("fills the content area edge to edge", () => {
    expect(isEdgeToEdgeLocation({ pathname: "/novera" })).toBe(true);
  });
});
