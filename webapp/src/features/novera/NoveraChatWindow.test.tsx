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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { __resetForTests } from "./noveraHistory";
import NoveraChatWindow from "./NoveraChatWindow";
import { NoveraHistoryProvider } from "./NoveraHistoryProvider";

// An answer that never arrives, so a question stays on its way.
vi.mock("./api/useNovera", () => ({
  isNoveraAvailable: () => true,
  noveraErrorText: (e: unknown) => (e instanceof Error ? e.message : String(e)),
  useNoveraChat: () => ({ mutateAsync: () => new Promise(() => {}) }),
}));
vi.mock("@hooks/useAsgardeoSub", () => ({ useAsgardeoSub: () => ({ state: { status: "ready", sub: "acc" }, retry: () => {} }) }));

function renderChat() {
  render(
    <MemoryRouter>
      <div style={{ position: "relative" }}>
        <NoveraHistoryProvider>
          <NoveraChatWindow />
        </NoveraHistoryProvider>
      </div>
    </MemoryRouter>,
  );
}

const composer = () => screen.getByRole("textbox", { name: "Message Novera" });

beforeEach(() => {
  localStorage.clear();
  __resetForTests();
});

describe("NoveraChatWindow: an app, part of the page", () => {
  it("has no history panel, close button or backdrop of its own: the side rail lists the chats", () => {
    renderChat();
    expect(screen.queryByRole("navigation", { name: "Chat history" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show chat history" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Close Novera/ })).not.toBeInTheDocument();
    expect(document.querySelector(".MuiBackdrop-root")).toBeNull();
    // New chat stays in the header.
    expect(screen.getByRole("button", { name: "New chat" })).toBeInTheDocument();
  });

  it("offers Delete chat only for an open chat, and not while its answer is on its way", async () => {
    renderChat();
    expect(screen.queryByRole("button", { name: "Delete this chat" })).not.toBeInTheDocument();
    await userEvent.setup().type(composer(), "A question{Enter}");
    expect(screen.getByRole("button", { name: "Delete this chat" })).toBeDisabled();
  });
});
