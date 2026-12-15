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

import { useRef, useState } from "react";
import { Alert, Box, Button, IconButton, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { ChevronLeftIcon, ChevronRightIcon } from "@wso2/oxygen-ui-icons-react";
import { PillTabs } from "../flight/kit";
import { useContentActions } from "../api/useContentActions";
import { useFeed, usePinnedIds, type FeedTab } from "../api/useFlightDeckHome";
import type { FlightDeckContent } from "../api/flightDeckTypes";
import ContentCard from "./ContentCard";

const FEED_MAX = 10;

export const TAB_NAME: Record<FeedTab, string> = { new: "What's new", trending: "Trending", you: "For you" };
const EMPTY_TEXT: Record<FeedTab, string> = {
  new: "Nothing new yet.",
  trending: "Nothing is trending yet.",
  you: "Open a few items and suggestions will appear here.",
};

const DECK_LINE = "var(--fd-line)";
const DECK_PANEL = "var(--fd-panel)";
const DECK_INK = "var(--fd-ink)";
const DECK_INVERT = "var(--fd-ink)";
const DECK_ON = "var(--fd-selected-ink)";

/** The tabs and the two arrows as the Flight Deck design draws them: round pills, the chosen one light. */
function DeckHeader({ tab, onTab, onScroll }: { tab: FeedTab; onTab: (tab: FeedTab) => void; onScroll: (direction: number) => void }) {
  const round = { width: 44, height: 44, borderRadius: "999px", display: "grid", placeItems: "center", cursor: "pointer", p: 0 } as const;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", mb: "20px" }}>
      <Box role="group" aria-label="Content feed" sx={{ display: "contents" }}>
        {(Object.keys(TAB_NAME) as FeedTab[]).map((id) => {
          const on = id === tab;
          return (
            <Box key={id} component="button" type="button" aria-pressed={on} onClick={() => onTab(id)} sx={{ minHeight: 44, px: "20px", borderRadius: "999px", fontFamily: "inherit", fontSize: 14, cursor: "pointer", bgcolor: on ? DECK_INVERT : DECK_PANEL, color: on ? DECK_ON : DECK_INK, border: `1px solid ${on ? "var(--fd-ink)" : DECK_LINE}`, fontWeight: on ? 600 : 500 }}>
              {TAB_NAME[id]}
            </Box>
          );
        })}
      </Box>
      <Box sx={{ flexGrow: 1 }} />
      <Box component="button" type="button" aria-label="Scroll back" onClick={() => onScroll(-1)} sx={{ ...round, border: `1px solid ${DECK_LINE}`, bgcolor: DECK_PANEL, color: DECK_INK }}><ChevronLeftIcon size={18} strokeWidth={1.8} /></Box>
      <Box component="button" type="button" aria-label="Scroll on" onClick={() => onScroll(1)} sx={{ ...round, border: 0, bgcolor: DECK_INVERT, color: DECK_ON }}><ChevronRightIcon size={18} strokeWidth={1.8} /></Box>
    </Box>
  );
}

export function FeedFrame({ tab, onTab, onScroll, children, deck = false }: { tab: FeedTab; onTab: (tab: FeedTab) => void; onScroll: (direction: number) => void; children: React.ReactNode; deck?: boolean }) {
  if (deck) {
    return (
      <>
        <Typography id="home-feed" component="h2" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" }}>Content feed</Typography>
        <DeckHeader tab={tab} onTab={onTab} onScroll={onScroll} />
        {children}
      </>
    );
  }
  return (
    <>
      <Typography id="home-feed" component="h2" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" }}>Content feed</Typography>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 2, gap: 1, flexWrap: "wrap" }}>
        <PillTabs label="Content feed" value={tab} onChange={onTab} options={(Object.keys(TAB_NAME) as FeedTab[]).map((id) => ({ id, label: TAB_NAME[id] }))} />
        <Stack direction="row" spacing={1}>
          <IconButton aria-label="Scroll back" onClick={() => onScroll(-1)} sx={{ border: 1, borderColor: "divider", bgcolor: "background.paper" }}><ChevronLeftIcon size={18} /></IconButton>
          <IconButton aria-label="Scroll on" onClick={() => onScroll(1)} sx={{ bgcolor: "light-dark(#0D1A33, #E2E8F0)", color: "light-dark(#fff, #0D1A33)", "&:hover": { bgcolor: "light-dark(#1C2C4A, #fff)" } }}><ChevronRightIcon size={18} /></IconButton>
        </Stack>
      </Stack>
      {children}
    </>
  );
}

export function FeedRow({ items, tab, rowRef, renderCard, deck = false }: { items: readonly FlightDeckContent[]; tab: FeedTab; rowRef?: React.Ref<HTMLDivElement>; renderCard: (item: FlightDeckContent, index: number) => React.ReactNode; deck?: boolean }) {
  return (
    <Box ref={rowRef} role="list" aria-label={TAB_NAME[tab]} sx={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: deck ? { xs: "82%", sm: "300px" } : { xs: "82%", sm: "300px" }, justifyContent: items.length >= 3 ? "safe center" : "flex-start", gap: deck ? "20px" : 2.5, overflowX: "auto", scrollSnapType: "x mandatory", pb: 1.5, pt: 0.5, px: 0.5, mx: -0.5, "& > *": { scrollSnapAlign: "start" } }}>
      {items.map((item, k) => (
        <Box key={`${tab}-${item.contentId}`} role="listitem">{renderCard(item, k)}</Box>
      ))}
    </Box>
  );
}

export default function ContentFeed({ onOpen, onProblem }: { onOpen: (item: FlightDeckContent) => void; onProblem: (message: string) => void }) {
  const [tab, setTab] = useState<FeedTab>("new");
  const row = useRef<HTMLDivElement>(null);
  const feed = useFeed(tab, true);
  const pinned = usePinnedIds();
  const { togglePin, toggleLike } = useContentActions(onProblem);

  const items = (feed.data ?? []).slice(0, FEED_MAX);
  const pinnedIds = new Set(pinned.data ?? []);
  const scroll = (dir: number) => row.current?.scrollBy({ left: dir * 320, behavior: "smooth" });

  return (
    <>
      <FeedFrame deck tab={tab} onTab={setTab} onScroll={scroll}>
      {feed.isError ? (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void feed.refetch()}>Retry</Button>}>
          Couldn&apos;t load {TAB_NAME[tab]}.
        </Alert>
      ) : feed.isPending ? (
        <Box aria-busy="true" aria-label={`Loading ${TAB_NAME[tab]}`} sx={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: { xs: "82%", sm: "300px" }, gap: "20px", overflow: "hidden", pb: 1.5, pt: 0.5 }}>
          {[0, 1, 2, 3].map((k) => <Skeleton key={k} variant="rectangular" height={310} sx={{ borderRadius: "18px" }} />)}
        </Box>
      ) : items.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 3 }}>{EMPTY_TEXT[tab]}</Typography>
      ) : (
        <FeedRow deck items={items} tab={tab} rowRef={row} renderCard={(item, k) => <ContentCard deck item={item} index={k} pinned={pinnedIds.has(item.contentId)} onOpen={onOpen} onTogglePin={togglePin} onToggleLike={toggleLike} />} />
      )}
      </FeedFrame>
    </>
  );
}
