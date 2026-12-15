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

import { useEffect, useRef, useState, type JSX } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { Box } from "@wso2/oxygen-ui";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import NoveraChatWindow from "../NoveraChatWindow";
import { NOVERA_PERSPECTIVE_KEY } from "../noveraApp";

/** The URL query parameter holding the open chat: /novera?chat=<id>. */
const CHAT_PARAM = "chat";

/**
 * Router state for /novera: the question the search hands to Novera.
 *
 * Only router state, never the URL. A question in the URL (?q=…) would be sent
 * the moment any link to it is opened (from an email, Slack or a document),
 * with the reader's token and stored as their own message: an outsider could
 * choose a prompt that runs as someone else. Router state is set only by
 * navigation inside One WSO2 (the search), which no outside link can do; a
 * ?q= in the URL is ignored.
 */
export interface NoveraPageState {
  q?: string;
}

/**
 * Novera as an app (/novera): the chat fills the content area, beside the side
 * rail, which lists New chat and the saved chats (useNoveraRail). Like any other
 * app, you leave it from the rail or the app switcher. Reached from the Novera
 * button in the top bar, the app switcher, or the search, which hands over its
 * question in router state (see NoveraPageState); that question is asked in a
 * new chat, once.
 */
export default function NoveraPage(): JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  useDocumentTitle("Novera");
  const state = location.state as NoveraPageState | null;
  const q = typeof state?.q === "string" ? state.q.trim() : "";
  const [initial, setInitial] = useState<{ question: string; nonce: number } | undefined>();
  const [seenKey, setSeenKey] = useState<string | null>(null);

  // A question arrives with one navigation (one location key) and is asked once
  // (set while rendering, as React recommends for state that follows a prop).
  if (q && seenKey !== location.key) {
    setSeenKey(location.key);
    setInitial((prev) => ({ question: q, nonce: (prev?.nonce ?? 0) + 1 }));
  }

  // The side rail's New chat navigates here (to /novera, with the rail's
  // fromPerspective state). Each click is a new navigation, even when already
  // here, and starts a new chat exactly as the header's New chat does, clearing
  // an unsent draft. This page's own navigations carry no state, so they don't.
  const [newChatRequest, setNewChatRequest] = useState(0);
  const [railKey, setRailKey] = useState<string | null>(null);
  const fromRail = (location.state as { fromPerspective?: unknown } | null)?.fromPerspective === NOVERA_PERSPECTIVE_KEY;
  if (fromRail && !params.get(CHAT_PARAM) && railKey !== location.key) {
    setRailKey(location.key);
    setNewChatRequest((n) => n + 1);
  }

  // The open chat is in the URL (?chat=<id>), so Back from a page an answer
  // linked to, a reload, or a bookmark returns to it. Changing chats replaces
  // the entry rather than adding one. The ref holds the chat last asked for, so
  // dropping the question below (which also replaces the entry, in the same
  // commit) keeps it.
  const urlChat = params.get(CHAT_PARAM);
  const wantedChat = useRef(urlChat);
  const pathWith = (chat: string | null) => ({
    pathname: location.pathname,
    search: chat ? `?${CHAT_PARAM}=${encodeURIComponent(chat)}` : "",
  });
  const changeChat = (id: string | null) => {
    wantedChat.current = id;
    navigate(pathWith(id), { replace: true, state: null });
  };

  // Then drop the question from the history entry, so a reload or Back does not
  // ask it again.
  useEffect(() => {
    if (q) navigate(pathWith(wantedChat.current), { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when a question arrives
  }, [q]);

  // AppLayout gives /novera the content area edge to edge, as the box the chat
  // is laid out in (see isEdgeToEdgeLocation).
  return (
    <Box sx={{ position: "absolute", inset: 0 }}>
      <NoveraChatWindow initial={initial} chatId={urlChat} onChatChange={changeChat} newChatRequest={newChatRequest} />
    </Box>
  );
}
