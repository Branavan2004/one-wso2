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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import FlashAlert, { FLASH_LONG_MS, FLASH_MS } from "./FlashAlert";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function renderFlash() {
  const onDismiss = vi.fn();
  render(
    <FlashAlert onDismiss={onDismiss} action={<button type="button">View cart</button>}>
      Added to your cart.
    </FlashAlert>,
  );
  return onDismiss;
}

describe("FlashAlert", () => {
  it("goes by itself after about two seconds", () => {
    const onDismiss = renderFlash();
    expect(screen.getByRole("status")).toHaveTextContent("Added to your cart.");
    act(() => vi.advanceTimersByTime(FLASH_MS - 1));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(FLASH_MS).toBe(2000);
  });

  it("stays longer when asked to", () => {
    const onDismiss = vi.fn();
    render(
      <FlashAlert onDismiss={onDismiss} ms={FLASH_LONG_MS}>
        Order placed.
      </FlashAlert>,
    );
    act(() => vi.advanceTimersByTime(FLASH_LONG_MS - 1));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(FLASH_LONG_MS).toBe(3000);
  });

  it("waits while the pointer is over it, then starts again", () => {
    const onDismiss = renderFlash();
    fireEvent.mouseEnter(screen.getByRole("status"));
    act(() => vi.advanceTimersByTime(FLASH_MS * 3));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.mouseLeave(screen.getByRole("status"));
    act(() => vi.advanceTimersByTime(FLASH_MS));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("waits while focus is on its action", () => {
    const onDismiss = renderFlash();
    act(() => screen.getByRole("button", { name: "View cart" }).focus());
    act(() => vi.advanceTimersByTime(FLASH_MS * 3));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => screen.getByRole("button", { name: "View cart" }).blur());
    act(() => vi.advanceTimersByTime(FLASH_MS));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
