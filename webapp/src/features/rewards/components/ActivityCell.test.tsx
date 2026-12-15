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
import { render, screen } from "@testing-library/react";
import ActivityCell from "./ActivityCell";

const activity = {
  id: "external-certification",
  name: "External certification",
  category: "Learning",
  subcategory: "Certifications",
};

describe("ActivityCell", () => {
  it("shows the activity's name, and under it its category and sub-category", () => {
    render(<ActivityCell activity={activity} eventName={null} />);
    expect(screen.getByText("External certification")).toBeInTheDocument();
    expect(screen.getByText("Learning › Certifications")).toBeInTheDocument();
  });

  it("shows the hackathon's name last, when the claim has one", () => {
    render(<ActivityCell activity={activity} eventName="Ballerina Hack 2026" />);
    expect(screen.getByText("Ballerina Hack 2026")).toBeInTheDocument();
  });

  it("shows no event line when the claim has none", () => {
    const { container } = render(<ActivityCell activity={activity} eventName={null} />);
    expect(container.children).toHaveLength(2);
  });

  it("shows the words as text", () => {
    render(<ActivityCell activity={{ ...activity, name: "<b>Bold</b>" }} eventName="<i>Hack</i>" />);
    expect(screen.getByText("<b>Bold</b>")).toBeInTheDocument();
    expect(screen.getByText("<i>Hack</i>")).toBeInTheDocument();
  });
});
