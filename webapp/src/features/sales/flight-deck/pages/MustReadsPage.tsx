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

import { useState } from "react";
import { Link } from "react-router";
import { Alert, Box, Button, Skeleton, Snackbar, Stack, Typography } from "@wso2/oxygen-ui";
import { ArrowLeftIcon } from "@wso2/oxygen-ui-icons-react";
import { useContentActions } from "../api/useContentActions";
import type { FlightDeckContent } from "../api/flightDeckTypes";
import { MUST_READS_PAGE_SIZE, usePinnedIds, useMustReadsPage, useFlightDeckBasis } from "../api/useFlightDeckHome";
import { usePageTimeTracker } from "../api/usePageTimeTracker";
import ContentCard from "../components/ContentCard";
import ItemPanel from "../components/ItemPanel";
import ScrollToTop from "../components/ScrollToTop";
import BrandBar from "../components/BrandBar";
import { useBalancedRow } from "../util/useBalancedRow";
import { PageHero } from "../components/WingmanHero";
import { NIGHT_CANVAS_SX } from "../flight/bold";
import { SALES_FLIGHT_DECK_HOME_PATH, SALES_FLIGHT_DECK_MUST_READS_PATH } from "../flightDeckPaths";
import { withFlightScope } from "../flight/FlightScope";

function MustReadsPage() {
  const { configured, subState, retryIdentity } = useFlightDeckBasis();
  usePageTimeTracker(SALES_FLIGHT_DECK_MUST_READS_PATH);
  const [problem, setProblem] = useState<string | null>(null);
  const [selected, setSelected] = useState<FlightDeckContent | null>(null);
  const { togglePin, toggleLike } = useContentActions(setProblem);
  const reads = useMustReadsPage();
  const pinned = usePinnedIds();
  const pinnedIds = new Set(pinned.data ?? []);
  const seen = new Set<number>();
  const items = (reads.data?.pages ?? []).flatMap((p) => p.items).filter((c) => !seen.has(c.contentId) && seen.add(c.contentId));
  const { attach: rowRef, sx: rowSx } = useBalancedRow(reads.isPending ? 3 : items.length, 300, 300, 20, "start", false);

  let body: React.ReactNode;
  if (!configured) {
    body = (
      <Alert severity="info">
        Flight Deck isn&apos;t connected yet. Set <code>ONE_WSO2_SMART_SEARCH_BACKEND_URL</code> in <code>public/config.js</code> and reload.
      </Alert>
    );
  } else if (subState.status === "error") {
    body = (
      <Alert severity="warning" action={<Button color="inherit" size="small" onClick={retryIdentity}>Retry</Button>}>
        Couldn&apos;t confirm who you are, so the must-reads can&apos;t load yet.
      </Alert>
    );
  } else if (reads.isError && items.length === 0) {
    body = (
      <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void reads.refetch()}>Retry</Button>}>
        Couldn&apos;t load the must-reads.
      </Alert>
    );
  } else if (reads.isPending) {
    body = (
      <Box ref={rowRef} aria-busy="true" aria-label="Loading must-reads" sx={rowSx}>
        {[0, 1, 2].map((k) => <Skeleton key={k} variant="rectangular" height={250} sx={{ borderRadius: "20px" }} />)}
      </Box>
    );
  } else if (items.length === 0) {
    body = (
      <Box sx={{ py: 6, textAlign: "center" }}>
        <Typography sx={{ fontWeight: 600, mb: 0.5 }}>No must-reads yet</Typography>
        <Typography variant="body2" color="text.secondary">Contents an admin marks as a must-read will appear here.</Typography>
      </Box>
    );
  } else {
    body = (
      <>
        <Box ref={rowRef} role="list" aria-label="Must-reads" sx={rowSx}>
          {items.map((item, k) => (
            <Box key={item.contentId} role="listitem">
              <ContentCard item={item} index={k % MUST_READS_PAGE_SIZE} pinned={pinnedIds.has(item.contentId)} onOpen={setSelected} onTogglePin={togglePin} onToggleLike={toggleLike} />
            </Box>
          ))}
        </Box>
        {reads.isError && (
          <Alert severity="warning" sx={{ mt: 2 }} action={<Button color="inherit" size="small" onClick={() => void (reads.isFetchNextPageError ? reads.fetchNextPage() : reads.refetch())}>Retry</Button>}>
            {reads.isFetchNextPageError ? "Couldn't load more." : "Couldn't refresh this list."}
          </Alert>
        )}
        {reads.hasNextPage && (
          <Stack sx={{ alignItems: "center", mt: 3 }}>
            <Button variant="outlined" disabled={reads.isFetchingNextPage} onClick={() => void reads.fetchNextPage()}>
              {reads.isFetchingNextPage ? "Loading…" : "See more"}
            </Button>
          </Stack>
        )}
      </>
    );
  }

  return (
    <Box sx={{ position: "relative", flex: "1 0 auto", m: -3, p: 3, minWidth: 0, overflowX: "clip", ...NIGHT_CANVAS_SX }}>
      <ScrollToTop />
      <BrandBar />
      <Box sx={{ maxWidth: 1200, mx: "auto" }}>
        <Button component={Link} to={SALES_FLIGHT_DECK_HOME_PATH} startIcon={<ArrowLeftIcon size={16} />} sx={{ mb: 2 }}>Home</Button>
        <PageHero title="Must-reads" scene="break" />
        {body}
      </Box>
      <ItemPanel surface="must_reads" item={selected} onClose={() => setSelected(null)} onSelect={setSelected} onProblem={setProblem} />
      <Snackbar open={problem !== null} autoHideDuration={5000} onClose={() => setProblem(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="error" variant="filled" onClose={() => setProblem(null)}>{problem}</Alert>
      </Snackbar>
    </Box>
  );
}

export default withFlightScope(MustReadsPage);
