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

// The flagged titles come in pages of 20: the count says which ones are showing, a new
// search starts on the first page, and marking the last title on the last page shows the
// page before.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { FlaggedTitle } from "../eventsTypes";
import FlaggedTitles from "./FlaggedTitles";

let data: FlaggedTitle[] = [];
const searches: string[] = [];
const mutate = vi.fn();
vi.mock("../../api/useEvents", () => ({
  useFlaggedTitles: (q: string) => {
    searches.push(q);
    return { data: data.filter((t) => t.title.includes(q)), isError: false };
  },
  useMarkTitleEnglish: () => ({ mutate, isPending: false, isError: false }),
}));

function titles(n: number): FlaggedTitle[] {
  return Array.from({ length: n }, (_, i) => ({
    key: `t${i + 1}`,
    title: `Titre ${i + 1}`,
    language: "French",
    english: `Title ${i + 1}`,
    model: "claude",
    created_at: "2026-12-01T00:00:00Z",
  }));
}
const shownTitles = () => screen.queryAllByText(/^Titre \d+$/).map((el) => el.textContent);

beforeEach(() => {
  data = titles(45);
  searches.length = 0;
  mutate.mockReset();
});

describe("FlaggedTitles", () => {
  it("shows the first 20 and the count", () => {
    render(<FlaggedTitles />);
    expect(shownTitles()).toHaveLength(20);
    expect(shownTitles()[0]).toBe("Titre 1");
    expect(screen.getByText("1–20 of 45")).toBeInTheDocument();
  });

  it("moves through the pages", () => {
    render(<FlaggedTitles />);
    fireEvent.click(screen.getByRole("button", { name: "Go to page 3" }));
    expect(shownTitles()).toEqual(["Titre 41", "Titre 42", "Titre 43", "Titre 44", "Titre 45"]);
    expect(screen.getByText("41–45 of 45")).toBeInTheDocument();
  });

  it("has no page buttons when everything fits on one page", () => {
    data = titles(12);
    render(<FlaggedTitles />);
    expect(shownTitles()).toHaveLength(12);
    expect(screen.queryByRole("button", { name: "Go to page 2" })).not.toBeInTheDocument();
  });

  it("starts a new search on the first page", () => {
    data = titles(150);
    render(<FlaggedTitles />);
    fireEvent.click(screen.getByRole("button", { name: "Go to page 2" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Find a flagged job title" }), {
      target: { value: "Titre 1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    expect(searches.at(-1)).toBe("Titre 1");
    // Titre 1, 10–19 and 100–150: still more than one page.
    expect(shownTitles()[0]).toBe("Titre 1");
    expect(screen.getByText("1–20 of 62")).toBeInTheDocument();
  });

  it("shows the page before once the last page is empty", () => {
    data = titles(21);
    const { rerender } = render(<FlaggedTitles />);
    fireEvent.click(screen.getByRole("button", { name: "Go to page 2" }));
    fireEvent.click(screen.getByRole("button", { name: "It's English" }));
    expect(mutate).toHaveBeenCalledWith("t21");
    data = titles(20);
    rerender(<FlaggedTitles />);
    expect(shownTitles()).toHaveLength(20);
    expect(screen.getByText("1–20 of 20")).toBeInTheDocument();
  });

  it("stays on the page before when the list grows back", () => {
    data = titles(21);
    const { rerender } = render(<FlaggedTitles />);
    fireEvent.click(screen.getByRole("button", { name: "Go to page 2" }));
    data = titles(20);
    rerender(<FlaggedTitles />);
    data = titles(21);
    rerender(<FlaggedTitles />);
    expect(screen.getByText("1–20 of 21")).toBeInTheDocument();
  });

  it("says when the list stops at the 200 most recent", () => {
    data = titles(200);
    render(<FlaggedTitles />);
    expect(screen.getByText(/1–20 of 200 most recent/)).toBeInTheDocument();
  });
});
