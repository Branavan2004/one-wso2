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


import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import MisSegmentedControl from "./MisSegmentedControl";

const options = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
] as const;

const wrapperOf = (container: HTMLElement) => container.firstElementChild as HTMLElement;

describe("MisSegmentedControl spacing", () => {
  it("leaves room below the row by default", () => {
    const { container } = render(<MisSegmentedControl label="View" value="a" options={options} onChange={() => {}} />);
    expect(getComputedStyle(wrapperOf(container)).marginBottom).not.toBe("0px");
  });

  it("sits flush, with no room below, when it shares a row with other controls", () => {
    const { container } = render(<MisSegmentedControl flush label="View" value="a" options={options} onChange={() => {}} />);
    expect(getComputedStyle(wrapperOf(container)).marginBottom).toBe("0px");
  });

  it("still commits a choice on click", () => {
    const onChange = vi.fn();
    render(<MisSegmentedControl flush label="View" value="a" options={options} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Beta" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });
});
