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

import { Box, Skeleton, Typography } from "@wso2/oxygen-ui";
import { QUICK_ICON } from "../flight/kit";
import DeckTile from "./DeckTile";
import { useRoutes } from "../api/useFlightDeckPages";
import { quickTilesFor } from "../util/homeLayout";
import { useBalancedRow } from "../util/useBalancedRow";

export default function QuickLinks({ extra }: { extra: readonly string[] }) {
  const routes = useRoutes();
  const { tiles, waiting } = quickTilesFor(extra, routes.isError ? [] : routes.data);
  const { attach: rowRef, sx: rowSx } = useBalancedRow(tiles.length + waiting, 150, 220, 14);
  return (
    <>
      <Typography id="home-quick" component="h2" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" }}>Quick links</Typography>
      <Box ref={rowRef} sx={rowSx}>
        {tiles.slice(0, -1).map((q) => <DeckTile key={q.id} label={q.label} icon={QUICK_ICON[q.icon]} hot={q.icon === "pin"} to={q.to} />)}
        {Array.from({ length: waiting }, (_, k) => <Skeleton key={`wait-${k}`} variant="rectangular" aria-hidden sx={{ borderRadius: "18px", minHeight: 124 }} />)}
        {tiles.slice(-1).map((q) => <DeckTile key={q.id} label={q.label} icon={QUICK_ICON[q.icon]} hot={q.icon === "pin"} to={q.to} />)}
      </Box>
    </>
  );
}
