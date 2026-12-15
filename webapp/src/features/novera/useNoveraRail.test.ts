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
import { createElement, type ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { Chat } from "./noveraHistory";

const chats: Chat[] = [];
// The rail reads the chats shared with the window (NoveraHistoryProvider).
vi.mock("./noveraHistoryContext", () => ({ useSharedNoveraHistory: () => ({ chats }) }));

import { NOVERA_NEW_CHAT_ID, noveraChatPath, noveraChatRowId, useNoveraRail } from "./useNoveraRail";

const chat = (id: string, title: string, updatedAt: string): Chat => ({ id, title, messages: [], updatedAt });

function renderRail(url: string) {
  const wrapper = ({ children }: { children: ReactNode }) => createElement(MemoryRouter, { initialEntries: [url] }, children);
  return renderHook(() => useNoveraRail(), { wrapper });
}
const railAt = (url: string) => renderRail(url).result.current;

describe("useNoveraRail", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(new Date(2026, 11, 10, 12, 0));
    chats.splice(0, chats.length,
      chat("old", "Older chat", new Date(2026, 10, 1).toISOString()),
      chat("w1", "Earlier this week", new Date(2026, 11, 6, 9).toISOString()),
      chat("y1", "Yesterday chat", new Date(2026, 11, 9, 9).toISOString()),
      chat("t1", "Earlier today", new Date(2026, 11, 10, 8).toISOString()),
      chat("t2", "Latest today", new Date(2026, 11, 10, 11).toISOString()),
    );
  });
  afterEach(() => vi.useRealTimers());

  it("lists New chat, then the chats grouped by day, newest first", () => {
    const rail = railAt("/novera");
    expect(rail.sections[0]).toMatchObject({ id: NOVERA_NEW_CHAT_ID, label: "New chat", path: "/novera" });
    expect(rail.sections.slice(1).map((s) => s.label)).toEqual(["Today", "Yesterday", "Previous 7 days", "Older"]);
    // A label with spaces makes a valid id.
    expect(rail.sections[3].id).toBe("novera-day-previous-7-days");
    expect(rail.sections[1].children?.map((c) => c.label)).toEqual(["Latest today", "Earlier today"]);
    expect(rail.sections[1].children?.[0]).toMatchObject({ id: noveraChatRowId("t2"), path: noveraChatPath("t2") });
    // The day groups start open.
    expect(rail.groupIds).toEqual(rail.sections.slice(1).map((s) => s.id));
  });

  it("selects the open chat from ?chat=, else New chat", () => {
    expect(railAt("/novera?chat=y1").activeItem).toBe(noveraChatRowId("y1"));
    expect(railAt("/novera").activeItem).toBe(NOVERA_NEW_CHAT_ID);
    // An id that is not one of this account's chats opens New chat.
    expect(railAt("/novera?chat=someone-else").activeItem).toBe(NOVERA_NEW_CHAT_ID);
  });

  it("is only New chat when there are no chats", () => {
    chats.splice(0, chats.length);
    const rail = railAt("/novera");
    expect(rail.sections.map((s) => s.id)).toEqual([NOVERA_NEW_CHAT_ID]);
    expect(rail.groupIds).toEqual([]);
  });

  it("puts the chat id in the address safely", () => {
    expect(noveraChatPath("a b&c")).toBe("/novera?chat=a%20b%26c");
  });

  it("moves the chats on at midnight while the page stays open", () => {
    const { result } = renderRail("/novera");
    expect(result.current.sections[1].children?.map((c) => c.label)).toEqual(["Latest today", "Earlier today"]);
    // Past midnight: today's chats are now yesterday's, without a new message.
    act(() => {
      vi.setSystemTime(new Date(2026, 11, 11, 0, 0, 30));
      vi.advanceTimersByTime(12 * 60 * 60 * 1000 + 60 * 1000);
    });
    expect(result.current.sections.slice(1).map((s) => s.label)).toEqual(["Yesterday", "Previous 7 days", "Older"]);
  });
});
