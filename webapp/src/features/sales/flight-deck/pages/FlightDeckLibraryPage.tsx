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
import { Link, useLocation, useNavigate } from "react-router";
import { Alert, Box, Button, Skeleton, Snackbar, Stack, Typography } from "@wso2/oxygen-ui";
import { ArrowLeftIcon } from "@wso2/oxygen-ui-icons-react";
import { useFlightDeckAdminGate } from "../admin/useFlightDeckAdminGate";
import { usePinnedIds, useFlightDeckBasis } from "../api/useFlightDeckHome";
import { usePageTimeTracker } from "../api/usePageTimeTracker";
import { SALES_FLIGHT_DECK_LIBRARY_PATH, SALES_FLIGHT_DECK_SEARCH_PATH } from "../flightDeckPaths";
import { searchFromState, stateForSearch } from "../util/librarySearchState";
import { useContentActions } from "../api/useContentActions";
import { useLibrarySearch, useTrackSearch, type LibraryQuery } from "../api/useLibrary";
import type { FlightDeckContent } from "../api/flightDeckTypes";
import ContentCard from "../components/ContentCard";
import ItemPanel from "../components/ItemPanel";
import LibrarySearch from "../components/LibrarySearch";
import ProductsSection from "../components/ProductsSection";
import SalesAssetsSection from "../components/SalesAssetsSection";
import ScrollToTop from "../components/ScrollToTop";
import BrandBar from "../components/BrandBar";
import { HudBoot, NIGHT_CANVAS_SX } from "../flight/bold";
import { SectionTitle } from "../flight/kit";
import { useBalancedRow } from "../util/useBalancedRow";
import { HangarHero } from "../components/WingmanHero";
import { libraryPath } from "../../smartSearch/smartSearchPaths";
import { withFlightScope } from "../flight/FlightScope";

function Results({ query, onOpen, onClear, onProblem }: { query: LibraryQuery; onOpen: (item: FlightDeckContent) => void; onClear: () => void; onProblem: (message: string) => void }) {
  const results = useLibrarySearch(query);
  const pinned = usePinnedIds();
  const { togglePin, toggleLike } = useContentActions(onProblem);
  const pinnedIds = new Set(pinned.data ?? []);
  const items = results.data ?? [];
  const { attach: rowRef, sx: rowSx } = useBalancedRow(results.isPending ? 4 : items.length, 300, 300, 20, "start", false);
  const label = query.tags.length > 0 ? query.tags.join(", ") : query.text;

  return (
    <Box component="section" aria-label="Search results" sx={{ mt: 1 }}>
      <Button startIcon={<ArrowLeftIcon size={16} aria-hidden />} onClick={onClear} sx={{ mb: 1.5 }}>Back to Library</Button>
      <SectionTitle
        title={results.isPending ? "Searching…" : `${items.length} ${items.length === 1 ? "result" : "results"}`}
        sub={label ? (query.tags.length > 0 ? `Tagged ${label}` : `For “${label}”`) : undefined}
        action={<Button onClick={onClear}>Clear</Button>}
      />
      {results.isError ? (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void results.refetch()}>Retry</Button>}>Couldn&apos;t search the Library.</Alert>
      ) : results.isPending ? (
        <Box ref={rowRef} aria-busy="true" aria-label="Searching" sx={rowSx}>
          {[0, 1, 2, 3].map((k) => <Skeleton key={k} variant="rectangular" height={250} sx={{ borderRadius: "20px" }} />)}
        </Box>
      ) : items.length === 0 ? (
        <Stack sx={{ py: 3, alignItems: "center", textAlign: "center" }} spacing={1}>
          <Typography variant="body2" color="text.secondary">Nothing found. Try another tag or word, or ask Smart Search for a plain-language answer.</Typography>
          {query.text && <Button component={Link} to={libraryPath(query.text, SALES_FLIGHT_DECK_SEARCH_PATH)}>Ask Smart Search</Button>}
        </Stack>
      ) : (
        <Box ref={rowRef} role="list" aria-label="Results" sx={rowSx}>
          {items.map((item, k) => (
            <Box key={item.contentId} role="listitem">
              <ContentCard item={item} index={k % 8} pinned={pinnedIds.has(item.contentId)} onOpen={onOpen} onTogglePin={togglePin} onToggleLike={toggleLike} />
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

function FlightDeckLibraryPage() {
  const { configured, subState, retryIdentity } = useFlightDeckBasis();
  usePageTimeTracker(SALES_FLIGHT_DECK_LIBRARY_PATH);
  const trackSearch = useTrackSearch();
  // The search is a step in the browser's history, so Back returns from the results to the Library and a reload keeps the results.
  const location = useLocation();
  const navigate = useNavigate();
  const query = searchFromState(location.state);
  const [selected, setSelected] = useState<FlightDeckContent | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const isAdmin = useFlightDeckAdminGate(true).isAdmin;

  const here = { pathname: location.pathname, search: location.search };
  const search = (next: LibraryQuery) => {
    navigate(here, { state: stateForSearch(next) });
    trackSearch(next);
  };
  const clear = () => navigate(here, { state: null });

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
        Couldn&apos;t confirm who you are, so the Library can&apos;t load yet.
      </Alert>
    );
  } else if (query) {
    body = <Results query={query} onOpen={setSelected} onClear={clear} onProblem={setProblem} />;
  } else {
    body = (
      <>
        <ProductsSection />
        <SalesAssetsSection onAdded={isAdmin ? setNotice : undefined} />
      </>
    );
  }

  return (
    <Box sx={{ position: "relative", flex: "1 0 auto", m: -3, p: 3, pb: 6, minWidth: 0, overflowX: "clip", ...NIGHT_CANVAS_SX }}>
      <ScrollToTop />
      <BrandBar />
      <HangarHero>
        {configured ? <LibrarySearch key={query ? "searched" : "fresh"} onSearch={search} initial={query} /> : null}
      </HangarHero>
      {body}
      <ItemPanel surface="library" item={selected} onClose={() => setSelected(null)} onSelect={setSelected} onProblem={setProblem} />
      <Snackbar open={notice !== null} autoHideDuration={5000} onClose={() => setNotice(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" variant="filled" onClose={() => setNotice(null)}>{notice}</Alert>
      </Snackbar>
      <Snackbar open={problem !== null} autoHideDuration={5000} onClose={() => setProblem(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="error" variant="filled" onClose={() => setProblem(null)}>{problem}</Alert>
      </Snackbar>
      <HudBoot />
    </Box>
  );
}

export default withFlightScope(FlightDeckLibraryPage);
