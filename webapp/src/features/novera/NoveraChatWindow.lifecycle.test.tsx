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
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { __resetForTests } from "./noveraHistory";

// Novera's answers, released by the test when it wants them to arrive.
const novera = vi.hoisted(() => ({ pending: [] as Array<(answer: string) => void> }));
vi.mock("./api/useNovera", () => ({
  isNoveraAvailable: () => true,
  noveraErrorText: (e: unknown) => (e instanceof Error ? e.message : String(e)),
  useNoveraChat: () => ({
    mutateAsync: () =>
      new Promise((resolve) => novera.pending.push((answer) => resolve({ answer, sessionId: "s1", outOfScope: false }))),
  }),
}));
// A signed-in account, so the history is saved.
vi.mock("@hooks/useAsgardeoSub", () => ({ useAsgardeoSub: () => ({ state: { status: "ready", sub: "acc" }, retry: () => {} }) }));

import NoveraChatWindow from "./NoveraChatWindow";
import { NoveraHistoryProvider } from "./NoveraHistoryProvider";
import { useSharedNoveraHistory } from "./noveraHistoryContext";

const answerNext = (answer: string) =>
  act(async () => {
    novera.pending.shift()?.(answer);
  });

// The page around the window: it keeps the open chat (as NoveraPage does, from
// the URL), and a stand-in for the side rail lists the shared chats, opening one
// the way the rail does.
function Page(props: Partial<Parameters<typeof NoveraChatWindow>[0]>) {
  const { chats } = useSharedNoveraHistory();
  const [chatId, setChatId] = useState<string | null>(props.chatId ?? null);
  return (
    <>
      <nav aria-label="Rail">
        {chats.map((c) => (
          <button key={c.id} type="button" onClick={() => setChatId(c.id)}>
            {c.title}
          </button>
        ))}
      </nav>
      <NoveraChatWindow
        {...props}
        chatId={chatId}
        onChatChange={(id) => {
          setChatId(id);
          props.onChatChange?.(id);
        }}
      />
    </>
  );
}

function renderWindow(props: Partial<Parameters<typeof NoveraChatWindow>[0]> = {}) {
  return render(
    <MemoryRouter>
      <NoveraHistoryProvider>
        <Page {...props} />
      </NoveraHistoryProvider>
    </MemoryRouter>,
  );
}

const openFromRail = (title: string) =>
  userEvent.setup().click(within(screen.getByRole("navigation", { name: "Rail" })).getByRole("button", { name: title }));

const composer = () => screen.getByRole("textbox", { name: "Message Novera" });
const ask = async (question: string) => userEvent.setup().type(composer(), `${question}{Enter}`);

beforeEach(() => {
  localStorage.clear();
  novera.pending = [];
  __resetForTests();
});

describe("NoveraChatWindow: leaving while Novera is answering", () => {
  it("an answer that arrives after Novera was closed is saved, and shows when it's open again", async () => {
    const first = renderWindow();
    await ask("Asked, then closed");
    first.unmount();
    // Reopened before the answer arrived.
    renderWindow();
    await openFromRail("Asked, then closed");
    await answerNext("The late answer.");
    expect(screen.getByText("The late answer.")).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem("one.novera.chats.v1.acc") ?? "[]");
    expect(stored[0].messages.map((m: { text: string }) => m.text)).toEqual(["Asked, then closed", "The late answer."]);
    expect(stored[0].sessionId).toBe("s1");
  });

  it("an answer reaches its own chat after another chat was opened mid-request", async () => {
    renderWindow();
    const user = userEvent.setup();
    await ask("First question");
    await answerNext("First answer.");
    await user.click(screen.getByRole("button", { name: "New chat" }));
    await ask("Second question");
    // While the second is pending, go back to the first chat.
    await openFromRail("First question");
    await answerNext("Second answer.");
    expect(screen.queryByText("Second answer.")).not.toBeInTheDocument();
    await openFromRail("Second question");
    expect(screen.getByText("Second answer.")).toBeInTheDocument();
  });
});

describe("NoveraChatWindow: what screen readers hear", () => {
  it("the chat is part of the page, named Novera and described by the open chat's title", async () => {
    renderWindow();
    // A region of the page, not a dialog: a dialog would hide the top bar and the
    // side rail from screen readers.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const region = screen.getByRole("region", { name: "Novera" });
    expect(region).toHaveAccessibleDescription("New chat");
    await ask("Leave question");
    expect(region).toHaveAccessibleDescription("Leave question");
  });

  it("announces a new answer as it arrives, but not a conversation opened from the rail", async () => {
    renderWindow();
    const user = userEvent.setup();
    const announced = () => screen.getAllByRole("status").map((s) => s.textContent).join("|");
    await ask("First question");
    await answerNext("First answer.");
    expect(announced()).toContain("Novera answered.");
    await user.click(screen.getByRole("button", { name: "New chat" }));
    expect(announced()).not.toContain("Novera answered.");
    await openFromRail("First question");
    expect(announced()).not.toContain("Novera answered.");
  });
});

describe("NoveraChatWindow: the open chat, kept by the page", () => {
  it("opens the chat the page gives, and tells the page when New chat is chosen", async () => {
    localStorage.setItem(
      "one.novera.chats.v1.acc",
      JSON.stringify(
        ["a", "b"].map((id) => ({
          id,
          title: `Chat ${id}`,
          messages: [{ id: `${id}1`, role: "user", text: `Question ${id}`, at: new Date().toISOString() }],
          updatedAt: new Date().toISOString(),
        })),
      ),
    );
    const onChatChange = vi.fn();
    renderWindow({ chatId: "b", onChatChange });
    expect(screen.getByText("Question b")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "New chat" }));
    expect(onChatChange).toHaveBeenCalledWith(null);
  });

  it("an id that isn't in this account's history opens New chat", () => {
    renderWindow({ chatId: "someone-elses", onChatChange: vi.fn() });
    expect(screen.getByText("How can I help today?")).toBeInTheDocument();
  });
});

describe("NoveraChatWindow: scrolling", () => {
  it("scrolls to the newest message when another chat is opened, even one of the same length", async () => {
    const height = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(500);
    try {
      renderWindow();
      const user = userEvent.setup();
      await ask("One");
      await answerNext("Answer one.");
      await user.click(screen.getByRole("button", { name: "New chat" }));
      await ask("Two");
      await answerNext("Answer two.");
      const list = screen.getByTestId("novera-messages");
      list.scrollTop = 0;
      await openFromRail("One");
      expect(list.scrollTop).toBe(500);
    } finally {
      height.mockRestore();
    }
  });
});
