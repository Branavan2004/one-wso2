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

import { useState, type ReactNode } from "react";
import { Alert, Box, Button, Card, CardActionArea, Collapse, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { ChevronDownIcon } from "@wso2/oxygen-ui-icons-react";
import { riseIn } from "../flight/motion";
import { BOARD_PAGE_SIZE, usePinnedIds, useBoardSection, type BoardPanel as PanelId } from "../api/useFlightDeckHome";
import type { FlightDeckContent } from "../api/flightDeckTypes";
import { useBalancedRow } from "../util/useBalancedRow";
import ContentCard from "./ContentCard";

export default function BoardPanel({
  id,
  title,
  icon,
  emptyTitle,
  emptyText,
  index,
  onOpen,
  onTogglePin,
  onToggleLike,
  action,
}: {
  action?: ReactNode;
  id: PanelId;
  title: string;
  icon: ReactNode;
  emptyTitle: string;
  emptyText: string;
  index: number;
  onOpen: (item: FlightDeckContent) => void;
  onTogglePin: (item: FlightDeckContent, pin: boolean) => void;
  onToggleLike: (item: FlightDeckContent, liked: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  // Once opened it stays loaded, so closing and opening again doesn't blank the panel.
  const [wanted, setWanted] = useState(false);
  const section = useBoardSection(id, wanted);
  const pinned = usePinnedIds();
  const pinnedIds = new Set(pinned.data ?? []);
  const seen = new Set<number>();
  const items = (section.data?.pages ?? []).flatMap((p) => p.items).filter((c) => !seen.has(c.contentId) && seen.add(c.contentId));
  const { attach: rowRef, sx: rowSx } = useBalancedRow(section.isPending ? 3 : items.length, 300, 300, 20, "start", false);
  const regionId = `board-${id}`;

  const toggle = () => {
    setExpanded((open) => !open);
    setWanted(true);
  };

  let body: ReactNode;
  if (section.isError && items.length === 0) {
    body = (
      <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void section.refetch()}>Retry</Button>}>
        Couldn&apos;t load {title}.
      </Alert>
    );
  } else if (section.isPending) {
    body = (
      <Box ref={rowRef} aria-busy="true" aria-label={`Loading ${title}`} sx={rowSx}>
        {[0, 1, 2].map((k) => <Skeleton key={k} variant="rectangular" height={250} sx={{ borderRadius: "20px" }} />)}
      </Box>
    );
  } else if (items.length === 0) {
    body = (
      <Box sx={{ py: 5, textAlign: "center" }}>
        <Typography sx={{ fontWeight: 600, mb: 0.5 }}>{emptyTitle}</Typography>
        <Typography variant="body2" color="text.secondary">{emptyText}</Typography>
      </Box>
    );
  } else {
    body = (
      <>
        <Box ref={rowRef} role="list" aria-label={title} sx={rowSx}>
          {items.map((item, k) => (
            <Box key={item.contentId} role="listitem">
              <ContentCard item={item} index={k % BOARD_PAGE_SIZE} pinned={id === "pinned" || pinnedIds.has(item.contentId)} onOpen={onOpen} onTogglePin={onTogglePin} onToggleLike={onToggleLike} />
            </Box>
          ))}
        </Box>
        {section.isError && (
          <Alert severity="warning" sx={{ mt: 2 }} action={<Button color="inherit" size="small" onClick={() => void (section.isFetchNextPageError ? section.fetchNextPage() : section.refetch())}>Retry</Button>}>
            {section.isFetchNextPageError ? "Couldn't load more." : "Couldn't refresh this list."}
          </Alert>
        )}
        {section.hasNextPage && (
          <Stack sx={{ alignItems: "center", mt: 3 }}>
            <Button variant="outlined" disabled={section.isFetchingNextPage} onClick={() => void section.fetchNextPage()}>
              {section.isFetchingNextPage ? "Loading…" : "See more"}
            </Button>
          </Stack>
        )}
      </>
    );
  }

  return (
    <Card variant="outlined" sx={{ mb: 3, ...riseIn(index) }}>
      <CardActionArea onClick={toggle} aria-expanded={expanded} aria-controls={regionId} sx={{ px: 3, py: 2.25 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
          <Box sx={{ display: "flex", color: "var(--fd-accent)" }}>{icon}</Box>
          <Typography component="h2" sx={{ flex: 1, fontSize: 22, fontWeight: 600, letterSpacing: "-0.3px" }}>{title}</Typography>
          <ChevronDownIcon size={24} style={{ transform: expanded ? "rotate(180deg)" : "none", transition: "transform 200ms ease" }} aria-hidden />
        </Stack>
      </CardActionArea>
      <Collapse in={expanded} unmountOnExit>
        <Box id={regionId} role="region" aria-label={title} sx={{ px: 3, pt: 1, pb: 3 }}>{action && <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 1.5 }}>{action}</Box>}{body}</Box>
      </Collapse>
    </Card>
  );
}
