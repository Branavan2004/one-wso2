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


import { Box, Skeleton } from "@wso2/oxygen-ui";
import { useBalancedRow } from "../util/useBalancedRow";

/**
 * What a Flight Deck page looks like while it loads (see `PageSkeleton` below): the same shapes, sizes and places as the finished page (the banner, the admin buttons
 * for an admin, a row of picture cards, a section title and its content cards), laid out by the same row rules, so nothing jumps when the
 * page arrives.
 */
/** The title and content cards of a section while they load, laid out like the finished section. */
export function SectionSkeleton({ label }: { label?: string }) {
  const { attach, sx } = useBalancedRow(3, 300, 300, 20, "start", false);
  return (
    <Box aria-busy="true" aria-label={label}>
      <Skeleton variant="rounded" sx={{ width: 240, maxWidth: "100%", height: 32, mb: "20px" }} />
      <Box ref={attach} sx={sx}>
        {[0, 1, 2].map((k) => <Skeleton key={k} variant="rectangular" sx={{ height: 330, borderRadius: "18px" }} />)}
      </Box>
    </Box>
  );
}

export default function PageSkeleton({ admin = false }: { admin?: boolean }) {
  const { attach: buttonsRef, sx: buttonsSx } = useBalancedRow(7, 150, 220, 8, "center");
  const { attach: tilesRef, sx: tilesSx } = useBalancedRow(3, 200, 340, 16);
  return (
    <Box aria-busy="true" aria-label="Loading the page">
      <Skeleton variant="rectangular" sx={{ height: 380, borderRadius: "26px", mb: "24px" }} />
      {admin && (
        <Box ref={buttonsRef} sx={{ ...buttonsSx, mb: 3 }}>
          {[0, 1, 2, 3, 4, 5, 6].map((k) => <Skeleton key={k} variant="rounded" sx={{ height: 40, borderRadius: "999px" }} />)}
        </Box>
      )}
      <Box ref={tilesRef} sx={{ ...tilesSx, mb: 5 }}>
        {[0, 1, 2].map((k) => <Skeleton key={k} variant="rectangular" sx={{ height: 270, borderRadius: "18px" }} />)}
      </Box>
      <SectionSkeleton />
    </Box>
  );
}
