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

import { Alert, Box, Button, Skeleton, Typography } from "@wso2/oxygen-ui";
import TopPagesAdmin from "../admin/TopPagesAdmin";
import AssetTile from "./AssetTile";
import { useSalesAssets } from "../api/useFlightDeckPages";
import { flightDeckPagePath } from "../flightDeckPaths";
import { useBalancedRow } from "../util/useBalancedRow";


/** `onAdded` is given only to an admin, who then gets buttons to add a page and to put the main pages in order. */
export default function SalesAssetsSection({ onAdded }: { onAdded?: (message: string) => void }) {
  const { assets, isError, refetch } = useSalesAssets();
  const { attach: rowRef, sx: rowSx } = useBalancedRow(assets?.length ?? 4, 200, 320, 12, "start", true, "start");
  return (
    <Box component="section" aria-labelledby="lib-assets" sx={{ mb: 5 }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap", mb: "18px" }}>
        <Typography id="lib-assets" component="h2" sx={{ m: 0, display: "flex", alignItems: "center", gap: "14px", fontSize: 26, fontWeight: 600, letterSpacing: "-0.4px" }}>
          <Box component="span" aria-hidden sx={{ width: 4, height: 24, bgcolor: "var(--fd-accent)" }} />
          Browse by sales assets
        </Typography>
        {onAdded ? <TopPagesAdmin onDone={onAdded} /> : null}
      </Box>
      {isError ? (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void refetch()}>Retry</Button>}>Couldn&apos;t load the sales assets.</Alert>
      ) : !assets ? (
        <Box aria-busy="true" ref={rowRef} aria-label="Loading sales assets" sx={rowSx}>
          {[0, 1, 2, 3].map((k) => <Skeleton key={k} variant="rectangular" height={72} sx={{ borderRadius: "18px" }} />)}
        </Box>
      ) : assets.length === 0 ? (
        <Typography variant="body2" color="text.secondary">No sales assets found in Flight Deck&apos;s navigation.</Typography>
      ) : (
        <Box ref={rowRef} role="list" aria-label="Sales assets" sx={rowSx}>
          {assets.map((a) => (
            <Box key={a.routeId} role="listitem" sx={{ height: "100%" }}>
              <AssetTile label={a.menuItem} to={flightDeckPagePath(a.path)} />
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
