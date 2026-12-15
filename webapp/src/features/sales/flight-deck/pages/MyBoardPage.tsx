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
import { Alert, Box, Button, Snackbar } from "@wso2/oxygen-ui";
import { ArrowLeftIcon, PinIcon, PlusIcon, StarIcon } from "@wso2/oxygen-ui-icons-react";
import { useContentActions } from "../api/useContentActions";
import type { FlightDeckContent } from "../api/flightDeckTypes";
import { useFlightDeckAdminGate } from "../admin/useFlightDeckAdminGate";
import ContentEditorDialog from "../admin/ContentEditorDialog";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";
import { usePageTimeTracker } from "../api/usePageTimeTracker";
import BoardPanel from "../components/BoardPanel";
import ItemPanel from "../components/ItemPanel";
import ScrollToTop from "../components/ScrollToTop";
import BrandBar from "../components/BrandBar";
import { PageHero } from "../components/WingmanHero";
import { NIGHT_CANVAS_SX } from "../flight/bold";
import { SALES_FLIGHT_DECK_HOME_PATH, SALES_FLIGHT_DECK_BOARD_PATH } from "../flightDeckPaths";
import { withFlightScope } from "../flight/FlightScope";

const ESSENTIALS_SECTION_ID = -4;

function MyBoardPage() {
  const { configured, subState, retryIdentity } = useFlightDeckBasis();
  usePageTimeTracker(SALES_FLIGHT_DECK_BOARD_PATH);
  const [problem, setProblem] = useState<string | null>(null);
  const [selected, setSelected] = useState<FlightDeckContent | null>(null);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const { togglePin, toggleLike } = useContentActions(setProblem);
  const isAdmin = useFlightDeckAdminGate(true).isAdmin;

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
        Couldn&apos;t confirm who you are, so My Board can&apos;t load yet.
      </Alert>
    );
  } else {
    const shared = { onOpen: setSelected, onTogglePin: togglePin, onToggleLike: toggleLike };
    body = (
      <>
        <BoardPanel id="essentials" index={0} title="Essentials" icon={<StarIcon size={26} />} emptyTitle="No essential contents yet" emptyText="Essential content will appear here!" action={isAdmin ? <Button size="small" variant="outlined" startIcon={<PlusIcon size={14} aria-hidden />} onClick={() => setAdding(true)}>Add to Essentials</Button> : undefined} {...shared} />
        <BoardPanel id="pinned" index={1} title="Pinned Contents" icon={<PinIcon size={26} />} emptyTitle="No pinned contents yet" emptyText="Start pinning your favorite content from other pages!" {...shared} />
      </>
    );
  }

  return (
    <Box sx={{ position: "relative", flex: "1 0 auto", m: -3, p: 3, minWidth: 0, overflowX: "clip", ...NIGHT_CANVAS_SX }}>
      <ScrollToTop />
      <BrandBar />
      <Box sx={{ maxWidth: 1200, mx: "auto" }}>
        <Button component={Link} to={SALES_FLIGHT_DECK_HOME_PATH} startIcon={<ArrowLeftIcon size={16} />} sx={{ mb: 2 }}>Home</Button>
        <PageHero title="My Board" scene="deck" />
        {body}
      </Box>
      {adding && <ContentEditorDialog row={null} open fixedSection={{ id: ESSENTIALS_SECTION_ID, label: "Essentials" }} onClose={() => setAdding(false)} onDone={setAdded} />}
      <Snackbar open={added !== null} autoHideDuration={5000} onClose={() => setAdded(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" variant="filled" onClose={() => setAdded(null)}>{added}</Alert>
      </Snackbar>
      <ItemPanel surface="board" item={selected} onClose={() => setSelected(null)} onSelect={setSelected} onProblem={setProblem} />
      <Snackbar open={problem !== null} autoHideDuration={5000} onClose={() => setProblem(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="error" variant="filled" onClose={() => setProblem(null)}>{problem}</Alert>
      </Snackbar>
    </Box>
  );
}

export default withFlightScope(MyBoardPage);
