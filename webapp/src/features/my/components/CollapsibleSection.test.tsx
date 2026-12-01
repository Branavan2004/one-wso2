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

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CollapsibleSection from "./CollapsibleSection";

describe("CollapsibleSection", () => {
  it("starts closed and opens from its header", () => {
    render(<CollapsibleSection title="History">body</CollapsibleSection>);
    expect(screen.queryByText("body")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "History" }));
    expect(screen.getByText("body")).toBeInTheDocument();
  });

  // A field's history popover sends the reader on to the whole timeline: the
  // section has to open, and come into view, from outside.
  it("opens and comes into view when asked to from outside", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const onOpen = vi.fn();
    const { rerender } = render(
      <CollapsibleSection title="History" openRequest={0} onOpen={onOpen}>
        body
      </CollapsibleSection>,
    );
    expect(screen.queryByText("body")).toBeNull();
    rerender(
      <CollapsibleSection title="History" openRequest={1} onOpen={onOpen}>
        body
      </CollapsibleSection>,
    );
    expect(screen.getByText("body")).toBeInTheDocument();
    expect(onOpen).toHaveBeenCalled();
    expect(scrollIntoView).toHaveBeenCalled();
  });

  // Closing it would unmount an open editor and lose its changes unasked.
  it("can't be closed while something in it is being edited", async () => {
    const { rerender } = render(<CollapsibleSection title="Personal information">body</CollapsibleSection>);
    const header = screen.getByRole("button", { name: "Personal information" });
    fireEvent.click(header);

    rerender(
      <CollapsibleSection title="Personal information" holdOpen>
        body
      </CollapsibleSection>,
    );
    fireEvent.click(header);
    expect(screen.getByText("body")).toBeInTheDocument();
    expect(header).toHaveAttribute("aria-expanded", "true");
    expect(header).toHaveAttribute("aria-disabled", "true");
    fireEvent.mouseOver(header);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Save or discard your changes first");

    // Editing over: it closes again.
    rerender(<CollapsibleSection title="Personal information">body</CollapsibleSection>);
    fireEvent.click(header);
    expect(header).toHaveAttribute("aria-expanded", "false");
    expect(header).not.toHaveAttribute("aria-disabled");
  });

  // Holding applies to an open section only; a closed one still opens.
  it("still opens when asked to hold while closed", () => {
    render(
      <CollapsibleSection title="Personal information" holdOpen>
        body
      </CollapsibleSection>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Personal information" }));
    expect(screen.getByText("body")).toBeInTheDocument();
  });
});
