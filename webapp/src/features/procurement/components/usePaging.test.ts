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
import { act, renderHook } from "@testing-library/react";
import { usePaging, useStepBackWhenEmpty } from "./usePaging";

describe("useStepBackWhenEmpty", () => {
  it("goes back one page when a page after the first has no rows", () => {
    const goTo = vi.fn();
    renderHook(() => useStepBackWhenEmpty({ page: 2, goTo }, true));
    expect(goTo).toHaveBeenCalledExactlyOnceWith(1);
  });

  it("stays put on the first page, and on a page that has rows", () => {
    const goTo = vi.fn();
    renderHook(() => useStepBackWhenEmpty({ page: 0, goTo }, true));
    renderHook(() => useStepBackWhenEmpty({ page: 2, goTo }, false));
    expect(goTo).not.toHaveBeenCalled();
  });
});

describe("usePaging", () => {
  it("goes back to the first page when its scope changes, and not before", () => {
    const { result, rerender } = renderHook(({ scope }) => usePaging(scope), { initialProps: { scope: "alex" } });
    act(() => result.current.goTo(2));
    rerender({ scope: "alex" });
    expect(result.current.page).toBe(2);
    rerender({ scope: "pat" });
    expect(result.current.page).toBe(0);
    expect(result.current.request).toEqual({ limit: 15, offset: 0 });
  });
});
