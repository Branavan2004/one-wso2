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

// Novera as an app in the side rail, like Legal or People Ops. Its rows are not
// fixed in the registry (constants/perspectives.ts): they are this account's
// saved chats, so they are built here from the shared history and handed to the
// rail (SideRail) while /novera is open.

import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router";
import { MessagesSquareIcon } from "@wso2/oxygen-ui-icons-react";
import type { PerspectiveSection } from "@constants/perspectives";
import { NOVERA_NEW_CHAT_ID, NOVERA_NEW_CHAT_SECTION, NOVERA_PATH } from "./noveraApp";
import { groupByDay } from "./noveraHistory";
import { useSharedNoveraHistory } from "./noveraHistoryContext";

export { NOVERA_NEW_CHAT_ID, NOVERA_PATH, NOVERA_PERSPECTIVE_KEY } from "./noveraApp";

/** The rail row id for one saved chat. */
export const noveraChatRowId = (chatId: string): string => `novera-chat-${chatId}`;

/** The address of one saved chat (the page keeps the open chat in ?chat=). */
export const noveraChatPath = (chatId: string): string => `${NOVERA_PATH}?chat=${encodeURIComponent(chatId)}`;

export interface NoveraRail {
  /** New chat, then the saved chats grouped by day (Today, Yesterday…), newest first. */
  sections: PerspectiveSection[];
  /** The row for the open chat, or New chat when none is open. */
  activeItem: string;
  /** The day groups, open unless the user closes one. */
  groupIds: string[];
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/**
 * Today's date, which changes at midnight while the page stays open, so the day
 * groups move on (Today's chats become Yesterday's) without waiting for a new
 * message.
 */
function useToday(): string {
  const [today, setToday] = useState(() => dayKey(new Date()));
  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(() => setToday(dayKey(new Date())), nextMidnight.getTime() - now.getTime() + 1000);
    return () => window.clearTimeout(timer);
  }, [today]);
  return today;
}

/** The Novera app's rail rows, from this account's saved chats. */
export function useNoveraRail(): NoveraRail {
  const { chats } = useSharedNoveraHistory();
  const location = useLocation();
  const openChat = new URLSearchParams(location.search).get("chat");
  const today = useToday();

  const { sections, groupIds } = useMemo(() => {
    const newestFirst = [...chats].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    const days = groupByDay(newestFirst).map(
      (day): PerspectiveSection => ({
        id: `novera-day-${day.label.toLowerCase().replace(/\s+/g, "-")}`,
        label: day.label,
        icon: MessagesSquareIcon,
        alwaysGroup: true,
        children: day.chats.map((c) => ({
          id: noveraChatRowId(c.id),
          label: c.title,
          path: noveraChatPath(c.id),
        })),
      }),
    );
    return { sections: [NOVERA_NEW_CHAT_SECTION, ...days], groupIds: days.map((d) => d.id) };
    // today: groupByDay reads the clock, so the groups follow the calendar day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chats, today]);

  const known = openChat !== null && chats.some((c) => c.id === openChat);
  return { sections, groupIds, activeItem: known ? noveraChatRowId(openChat) : NOVERA_NEW_CHAT_ID };
}
