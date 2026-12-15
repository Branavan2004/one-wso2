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
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RichAnswer from "./RichAnswer";

describe("RichAnswer", () => {
  it("links the cited source document on Google Drive, in a new tab", () => {
    render(
      <RichAnswer text={"Per the [Anti-Corruption Policy](https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz_-12345), gifts are not allowed."} />,
    );
    const link = screen.getByRole("link", { name: "Anti-Corruption Policy" });
    expect(link).toHaveAttribute("href", "https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz_-12345");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it.each([
    ["another site that mentions Drive", "https://evil.example/drive.google.com"],
    ["plain http", "http://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz_-12345"],
    ["a lookalike host", "https://drive.google.com.evil.example/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz_-12345"],
    ["a Google Form", "https://docs.google.com/forms/d/e/1FAIpQLSf_example/viewform"],
    ["a Docs page", "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_-12345/edit"],
    ["another Drive page", "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_-12345/view"],
    ["more after the file id", "https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz_-12345&x=https://evil.example"],
  ])("keeps %s as plain text, not a link", (_case, target) => {
    render(<RichAnswer text={`See [the policy](${target}).`} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText(/the policy/)).toBeInTheDocument();
  });

  it("splits an answer into paragraphs, bullet and numbered lists, and headings", () => {
    const { container } = render(
      <RichAnswer
        text={["### Steps", "First paragraph", "goes on.", "", "- one", "* two", "  more of two", "1. first", "2) second"].join(
          "\r\n",
        )}
      />,
    );
    expect(screen.getByText("Steps")).toBeInTheDocument();
    expect(screen.getByText("First paragraph goes on.")).toBeInTheDocument();
    const [ul] = container.querySelectorAll("ul");
    expect([...ul.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["one", "two more of two"]);
    const [ol] = container.querySelectorAll("ol");
    expect([...ol.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["first", "second"]);
  });

  it("keeps numbered steps in one list, with their sub-bullets nested under each step", () => {
    const { container } = render(
      <RichAnswer
        text={["1. **Submit** the form", "   - attach the PDF", "2. **Wait** for approval", "   - Legal replies", "3. Download"].join("\n")}
      />,
    );
    const lists = container.querySelectorAll(":scope > div > ol");
    expect(lists).toHaveLength(1);
    const steps = [...lists[0].children];
    expect(steps).toHaveLength(3);
    expect(steps[0].querySelector("ul")?.textContent).toBe("attach the PDF");
    expect(steps[1].querySelector("ul")?.textContent).toBe("Legal replies");
    expect(steps[2].querySelector("ul")).toBeNull();
  });

  it("carries on the step number after a paragraph between steps", () => {
    const { container } = render(<RichAnswer text={"1. Open the NDA Generator.\n\nCheck the counterparty first.\n\n2. Click Download."} />);
    const lists = [...container.querySelectorAll("ol")];
    expect(lists.map((ol) => ol.getAttribute("start"))).toEqual(["1", "2"]);
    expect(lists[1]).toHaveTextContent("Click Download.");
  });

  it("an indented line after a heading becomes the paragraph under it, not part of the heading", () => {
    const { container } = render(<RichAnswer text={"### Title\n  indented line"} />);
    const [heading, paragraph] = [...container.querySelectorAll(":scope > div > p")];
    expect(heading).toHaveTextContent(/^Title$/);
    expect(paragraph).toHaveTextContent(/^indented line$/);
  });

  it("keeps line breaks inside a paragraph", () => {
    render(<RichAnswer text={"**Leave type:** Annual\n**Days:** 3"} />);
    const paragraph = screen.getByText(/Leave type:/).closest("p") as HTMLElement;
    expect(paragraph.textContent).toBe("Leave type: Annual\nDays: 3");
    expect(getComputedStyle(paragraph).whiteSpace).toBe("pre-line");
  });

  it("shows a fenced code block as written", () => {
    const { container } = render(<RichAnswer text={["Run:", "```", "# not a heading", "- not a bullet", "```", "Done."].join("\n")} />);
    expect(container.querySelector("pre")?.textContent).toBe("# not a heading\n- not a bullet");
    expect(container.querySelector("ul")).toBeNull();
    expect(screen.getByText("Done.")).toBeInTheDocument();
  });

  it("an unclosed code block still shows its lines", () => {
    const { container } = render(<RichAnswer text={"```\nline one"} />);
    expect(container.querySelector("pre")?.textContent).toBe("line one");
  });

  it("shows headings in bold without adding <h6> headings to the page", () => {
    const { container } = render(<RichAnswer text={"### Steps\nText"} />);
    expect(container.querySelector("h1, h2, h3, h4, h5, h6")).toBeNull();
    expect(screen.getByText("Steps").tagName).toBe("P");
  });

  it("wraps long text anywhere instead of widening the column", () => {
    const { container } = render(<RichAnswer text={"- https://example.wso2.com/a-very-long-document-id-without-spaces"} />);
    expect(getComputedStyle(container.firstElementChild as HTMLElement).overflowWrap).toBe("anywhere");
  });

  it("shows **bold** as bold, and never interprets HTML", () => {
    const { container } = render(<RichAnswer text={'Read **this** <img src=x onerror="alert(1)"> first'} />);
    expect(container.querySelector("strong")).toHaveTextContent("this");
    expect(container.querySelector("img")).toBeNull();
    expect(container).toHaveTextContent('<img src=x onerror="alert(1)">');
  });

  it("turns only One WSO2 paths into links, which open in the app", async () => {
    const onOpenLink = vi.fn();
    render(
      <RichAnswer
        text="Open [Leave](/me/leave), not [Evil](https://evil.example/x), [Proto](//evil.example) or [Script](javascript:alert(1))."
        onOpenLink={onOpenLink}
      />,
    );
    const links = screen.getAllByRole("button");
    expect(links.map((l) => l.textContent)).toEqual(["Leave"]);
    await userEvent.setup().click(links[0]);
    expect(onOpenLink).toHaveBeenCalledWith("/me/leave");
    expect(screen.getByText(/Evil/)).toBeInTheDocument();
  });

  it("a bold span holding a link is bold, with the link working inside it", async () => {
    const onOpenLink = vi.fn();
    const { container } = render(<RichAnswer text="Please **see [Leave](/me/leave) first**, and [**Payroll**](/me/pay)." onOpenLink={onOpenLink} />);
    expect(container.textContent).not.toContain("**");
    const strong = container.querySelector("strong") as HTMLElement;
    expect(strong.textContent).toBe("see Leave first");
    const leave = within(strong).getByRole("button", { name: "Leave" });
    await userEvent.setup().click(leave);
    expect(onOpenLink).toHaveBeenCalledWith("/me/leave");
    // Bold inside a link's label.
    expect(screen.getByRole("button", { name: "Payroll" }).querySelector("strong")).toHaveTextContent("Payroll");
  });

  it("without onOpenLink, links are plain text", () => {
    render(<RichAnswer text="Open [Leave](/me/leave)" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Open Leave")).toBeInTheDocument();
  });
});
