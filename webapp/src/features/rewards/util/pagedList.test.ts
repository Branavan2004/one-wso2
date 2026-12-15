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
import { renderHook } from "@testing-library/react";
import {
  hasGap,
  isSkewed,
  joinPages,
  joinPagesBy,
  nextOffset,
  nextOffsetOverlapping,
  previousOfSubject,
  useRereadWhenSkewed,
} from "./pagedList";

const page = (numbers: readonly string[], total = numbers.length) => ({
  items: numbers.map((claimNo) => ({ claimNo })),
  total,
});

describe("joinPages", () => {
  it("joins the pages in order", () => {
    const joined = joinPages([page(["RW-0001", "RW-0002"]), page(["RW-0003"])]);
    expect(joined.map((c) => c.claimNo)).toEqual(["RW-0001", "RW-0002", "RW-0003"]);
  });

  it("shows a claim once when the next page repeats it, keeping the first copy of a claim with no time", () => {
    const first = { claimNo: "RW-0002", note: "first" };
    const again = { claimNo: "RW-0002", note: "again" };
    const joined = joinPages([{ items: [{ claimNo: "RW-0001" }, first] }, { items: [again, { claimNo: "RW-0003" }] }]);
    expect(joined.map((c) => c.claimNo)).toEqual(["RW-0001", "RW-0002", "RW-0003"]);
    expect(joined[1]).toBe(first);
  });

  describe("when a claim that carries updatedAt comes on two pages", () => {
    const copy = (updatedAt: string, note: string) => ({ claimNo: "RW-0002", updatedAt, note });
    const older = copy("2027-03-03T09:00:00Z", "older");
    const newer = copy("2027-03-04T09:00:00Z", "newer");
    const other = (claimNo: string) => ({ claimNo, updatedAt: "2027-03-01T09:00:00Z", note: "" });
    const join = (first: typeof older, second: typeof older) =>
      joinPages([{ items: [other("RW-0001"), first] }, { items: [second, other("RW-0003")] }]);

    it("shows the newer copy, where the claim first stood", () => {
      const joined = join(older, newer);
      expect(joined.map((c) => c.claimNo)).toEqual(["RW-0001", "RW-0002", "RW-0003"]);
      expect(joined[1]).toBe(newer);
    });

    it("keeps the first copy when the later page holds an older one", () => {
      expect(join(newer, older)[1]).toBe(newer);
    });

    it("takes the later page's copy when the times are equal", () => {
      const same = copy(older.updatedAt, "same time, later page");
      expect(join(older, same)[1]).toBe(same);
    });

    it("takes the later page's copy when a time cannot be read", () => {
      const unreadable = copy("not a time", "later page");
      expect(join(older, unreadable)[1]).toBe(unreadable);
      expect(join(unreadable, newer)[1]).toBe(newer);
    });

    it("shows the newest copy of a claim that comes on three pages", () => {
      const middle = copy("2027-03-05T09:00:00Z", "middle");
      const last = copy("2027-03-04T12:00:00Z", "last");
      expect(joinPages([{ items: [older] }, { items: [middle] }, { items: [last] }])).toEqual([middle]);
    });
  });

  it("is empty for no pages and for empty pages", () => {
    expect(joinPages([])).toEqual([]);
    expect(joinPages([page([])])).toEqual([]);
  });
});

describe("joinPagesBy", () => {
  const entry = (id: number, text = "") => ({ id, text });

  it("joins pages of any kind of item, each once by the key it is given, keeping the first copy", () => {
    const first = entry(2, "first");
    const joined = joinPagesBy(
      [{ items: [entry(3), first] }, { items: [entry(2, "again"), entry(1)] }],
      (item) => item.id,
    );
    expect(joined.map((e) => e.id)).toEqual([3, 2, 1]);
    expect(joined[1]).toBe(first);
  });

  it("keeps the first copy of an item with a time too, when it is not told how to tell the copies apart", () => {
    const first = { id: 2, updatedAt: "2027-03-03T09:00:00Z" };
    const later = { id: 2, updatedAt: "2027-03-04T09:00:00Z" };
    expect(joinPagesBy([{ items: [first] }, { items: [later] }], (item) => item.id)).toEqual([first]);
  });

  it("shows a later copy in the first copy's place when it is told the later copy is the newer", () => {
    const first = { id: 2, version: 1 };
    const later = { id: 2, version: 2 };
    const joined = joinPagesBy(
      [{ items: [{ id: 1, version: 1 }, first] }, { items: [later, { id: 3, version: 1 }] }],
      (item) => item.id,
      (next, earlier) => next.version > earlier.version,
    );
    expect(joined.map((e) => e.id)).toEqual([1, 2, 3]);
    expect(joined[1]).toBe(later);
  });

  it("is what joinPages does with the claim number, for claims without a time", () => {
    const pages = [page(["RW-0001", "RW-0002"]), page(["RW-0002", "RW-0003"])];
    expect(joinPagesBy(pages, (c) => c.claimNo)).toEqual(joinPages(pages));
  });
});

describe("nextOffset", () => {
  it("pages items that are not claims too", () => {
    const first = { items: [{ id: 1 }, { id: 2 }], total: 3 };
    expect(nextOffset(first, [first])).toBe(2);
    const last = { items: [{ id: 3 }], total: 3 };
    expect(nextOffset(last, [first, last])).toBeUndefined();
  });

  it("is the number of claims loaded while more remain", () => {
    const first = page(["RW-0001", "RW-0002"], 5);
    expect(nextOffset(first, [first])).toBe(2);
    const second = page(["RW-0003", "RW-0004"], 5);
    expect(nextOffset(second, [first, second])).toBe(4);
  });

  it("is undefined once every claim is loaded", () => {
    const all = page(["RW-0001", "RW-0002"], 2);
    expect(nextOffset(all, [all])).toBeUndefined();
  });

  it("is undefined after an empty page, however large the total says it is", () => {
    const empty = page([], 90);
    expect(nextOffset(empty, [empty])).toBeUndefined();
    const first = page(["RW-0001"], 90);
    expect(nextOffset(empty, [first, empty])).toBeUndefined();
  });

  it("counts every page's claims, repeats included, as the backend counts its offset", () => {
    const first = page(["RW-0001", "RW-0002"], 4);
    const second = page(["RW-0002", "RW-0003"], 4);
    expect(nextOffset(second, [first, second])).toBeUndefined();
  });
});

describe("nextOffsetOverlapping", () => {
  it("starts the next page at the last claim loaded, while more remain", () => {
    const first = page(["RW-0001", "RW-0002"], 5);
    expect(nextOffsetOverlapping(first, [first])).toBe(1);
    // The second page repeats RW-0002, so three claims are loaded and the third page starts at the third.
    const second = page(["RW-0002", "RW-0003"], 5);
    expect(nextOffsetOverlapping(second, [first, second])).toBe(2);
  });

  it("is undefined once every claim is loaded, the repeated one counted once", () => {
    const first = page(["RW-0001", "RW-0002"], 3);
    expect(nextOffsetOverlapping(first, [first])).toBe(1);
    const second = page(["RW-0002", "RW-0003"], 3);
    expect(nextOffsetOverlapping(second, [first, second])).toBeUndefined();
    const only = page(["RW-0001", "RW-0002"], 2);
    expect(nextOffsetOverlapping(only, [only])).toBeUndefined();
  });

  it("is undefined after a page that brought nothing new, however large the total says the list is", () => {
    const first = page(["RW-0001", "RW-0002"], 90);
    expect(nextOffsetOverlapping(page([], 90), [page([], 90)])).toBeUndefined();
    expect(nextOffsetOverlapping(page([], 90), [first, page([], 90)])).toBeUndefined();
    const repeatOnly = page(["RW-0002"], 90);
    expect(nextOffsetOverlapping(repeatOnly, [first, repeatOnly])).toBeUndefined();
  });
});

describe("hasGap", () => {
  it("is false for pages that each start where the one before ended", () => {
    expect(hasGap([page(["RW-0001", "RW-0002"]), page(["RW-0002", "RW-0003"]), page(["RW-0003", "RW-0004"])])).toBe(
      false,
    );
  });

  it("is false for one page, and for none", () => {
    expect(hasGap([page(["RW-0001"])])).toBe(false);
    expect(hasGap([])).toBe(false);
  });

  it("is true when a page starts at another claim than the one before ended on", () => {
    // RW-0002 left the list and RW-0004 came up behind it: the next page starts at RW-0004, and RW-0003 was never asked.
    expect(hasGap([page(["RW-0001", "RW-0002"]), page(["RW-0004", "RW-0005"])])).toBe(true);
    expect(hasGap([page(["RW-0001", "RW-0002"]), page(["RW-0002", "RW-0003"]), page(["RW-0005"])])).toBe(true);
  });

  it("is true when the next page is empty, as the claim it had to start with is no longer there", () => {
    expect(hasGap([page(["RW-0001", "RW-0002"]), page([])])).toBe(true);
  });
});

describe("isSkewed", () => {
  const counts = (waiting: number, approved = 0) => ({ WAITING: waiting, APPROVED: approved });

  it("is false for pages that agree on the total", () => {
    expect(isSkewed([{ total: 60 }, { total: 60 }])).toBe(false);
  });

  it("is false for one page, and for none", () => {
    expect(isSkewed([{ total: 60, counts: counts(60) }])).toBe(false);
    expect(isSkewed([])).toBe(false);
  });

  it("is true when an earlier page was read at another total than the newest", () => {
    expect(isSkewed([{ total: 51 }, { total: 50 }])).toBe(true);
    expect(isSkewed([{ total: 50 }, { total: 51 }])).toBe(true);
    expect(isSkewed([{ total: 51 }, { total: 50 }, { total: 50 }])).toBe(true);
  });

  it("is true when the totals agree but a state's count differs from the newest page's", () => {
    expect(isSkewed([{ total: 60, counts: counts(60) }, { total: 60, counts: counts(59, 1) }])).toBe(true);
  });

  it("is false when the totals and every count agree", () => {
    expect(isSkewed([{ total: 60, counts: counts(59, 1) }, { total: 60, counts: counts(59, 1) }])).toBe(false);
  });

  it("is true when an earlier page has no counts that the newest has", () => {
    expect(isSkewed([{ total: 60 }, { total: 60, counts: counts(60) }])).toBe(true);
  });
});

describe("previousOfSubject", () => {
  const previous = { pages: ["old"] };

  it("keeps what was loaded for the same subject", () => {
    expect(previousOfSubject("user-1", previous, { queryKey: ["rewards", "user-1", "claims", "all"] })).toBe(previous);
  });

  it("drops what was loaded for another subject", () => {
    expect(previousOfSubject("user-2", previous, { queryKey: ["rewards", "user-1", "claims", "all"] })).toBeUndefined();
  });

  it("has nothing when there was no earlier query", () => {
    expect(previousOfSubject("user-1", undefined, undefined)).toBeUndefined();
    expect(previousOfSubject("user-1", previous, undefined)).toBeUndefined();
  });
});

describe("useRereadWhenSkewed", () => {
  const idle = { isFetching: false, isError: false };

  it("reads the list again when its pages were read from different lists and nothing is on its way", () => {
    const refetch = vi.fn();
    renderHook(() => useRereadWhenSkewed({ data: { skewed: true }, ...idle, refetch }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("reads it once, not on every render, while the answer stays skewed", () => {
    const refetch = vi.fn();
    const { rerender } = renderHook(() => useRereadWhenSkewed({ data: { skewed: true }, ...idle, refetch }));
    rerender();
    rerender();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("waits for the read that is on its way to end, then reads again if the answer is still skewed", () => {
    const refetch = vi.fn();
    const { rerender } = renderHook(
      ({ isFetching }) => useRereadWhenSkewed({ data: { skewed: true }, isFetching, isError: false, refetch }),
      { initialProps: { isFetching: true } },
    );
    expect(refetch).not.toHaveBeenCalled();
    rerender({ isFetching: false });
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  describe("given a key for the read", () => {
    const skewed = { data: { skewed: true }, isFetching: false, isError: false };

    it("reads the list again once for the key, however often the answer comes back skewed", () => {
      const refetch = vi.fn();
      const { rerender } = renderHook(
        ({ isFetching }) => useRereadWhenSkewed({ ...skewed, isFetching, refetch }, "all/2"),
        { initialProps: { isFetching: false } },
      );
      expect(refetch).toHaveBeenCalledTimes(1);
      rerender({ isFetching: true });
      rerender({ isFetching: false });
      rerender({ isFetching: true });
      rerender({ isFetching: false });
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it("reads it again for another key, such as the next Load more", () => {
      const refetch = vi.fn();
      const { rerender } = renderHook(({ key }) => useRereadWhenSkewed({ ...skewed, refetch }, key), {
        initialProps: { key: "all/2" },
      });
      rerender({ key: "all/3" });
      expect(refetch).toHaveBeenCalledTimes(2);
      rerender({ key: "other/3" });
      expect(refetch).toHaveBeenCalledTimes(3);
    });

    it("reads it again for the same key once a read has come out clean", () => {
      const refetch = vi.fn();
      const { rerender } = renderHook(({ data }) => useRereadWhenSkewed({ ...skewed, data, refetch }, "all/2"), {
        initialProps: { data: { skewed: true } },
      });
      rerender({ data: { skewed: false } });
      rerender({ data: { skewed: true } });
      expect(refetch).toHaveBeenCalledTimes(2);
    });

    it("still waits for the read on its way, and leaves a failed read to Retry", () => {
      const refetch = vi.fn();
      renderHook(() => useRereadWhenSkewed({ ...skewed, isFetching: true, refetch }, "all/2"));
      renderHook(() => useRereadWhenSkewed({ ...skewed, isError: true, refetch }, "all/2"));
      expect(refetch).not.toHaveBeenCalled();
    });
  });

  it("leaves a read that failed to Retry, and a list that is not skewed alone", () => {
    const refetch = vi.fn();
    renderHook(() => useRereadWhenSkewed({ data: { skewed: true }, isFetching: false, isError: true, refetch }));
    renderHook(() => useRereadWhenSkewed({ data: { skewed: false }, ...idle, refetch }));
    renderHook(() => useRereadWhenSkewed({ data: undefined, ...idle, refetch }));
    expect(refetch).not.toHaveBeenCalled();
  });
});
