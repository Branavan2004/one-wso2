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
import { render } from "@testing-library/react";
import { SalesFlightDeckLogoIcon } from "./SalesBrandIcons";

describe("the Flight Deck menu icon", () => {
  it("is Flight Deck's own mark: six dots: the top one in the accent colour and the other five all in the text colour", () => {
    const { container } = render(<SalesFlightDeckLogoIcon />);
    const dots = container.querySelectorAll("ellipse");
    expect(dots).toHaveLength(6);
    const ink = dots[1].getAttribute("fill");
    expect(dots[0].getAttribute("fill")).not.toBe(ink);
    for (const dot of [...dots].slice(1)) expect(dot).toHaveAttribute("fill", ink as string);
  });

  it("is not the Choreo Labs logo image", () => {
    const { container } = render(<SalesFlightDeckLogoIcon />);
    expect(container.querySelector("img")).toBeNull();
  });

  it("is decorative, at the size the menu asks for", () => {
    const { container } = render(<SalesFlightDeckLogoIcon size={28} />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("width", "28");
    expect(svg).toHaveAttribute("height", "28");
  });

  it("is 20 pixels by default, as the menu sets it", () => {
    const { container } = render(<SalesFlightDeckLogoIcon />);
    expect(container.querySelector("svg")).toHaveAttribute("width", "20");
  });
});
