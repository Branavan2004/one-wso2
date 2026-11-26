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
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useEditingState } from "./sectionLock";

describe("useEditingState", () => {
  it("reports each change to the page's lock", () => {
    const report = vi.fn();
    const { result } = renderHook(() => useEditingState(report));
    expect(result.current[0]).toBe(false);

    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
    expect(report).toHaveBeenLastCalledWith(true);

    act(() => result.current[1](false));
    expect(report).toHaveBeenLastCalledWith(false);
  });

  // Otherwise every other section stays locked by an editor nobody can see.
  it("frees the lock if the card goes away mid-edit", () => {
    const report = vi.fn();
    const { result, unmount } = renderHook(() => useEditingState(report));
    act(() => result.current[1](true));
    report.mockClear();

    unmount();
    expect(report).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("says nothing when a card that wasn't editing goes away", () => {
    const report = vi.fn();
    const { unmount } = renderHook(() => useEditingState(report));
    unmount();
    expect(report).not.toHaveBeenCalled();
  });

  // The page's callback is usually a fresh closure each render.
  it("frees the lock through the latest callback", () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { result, rerender, unmount } = renderHook(({ report }) => useEditingState(report), {
      initialProps: { report: first },
    });
    act(() => result.current[1](true));
    rerender({ report: latest });

    unmount();
    expect(latest).toHaveBeenCalledWith(false);
    expect(first).not.toHaveBeenCalledWith(false);
  });
});
