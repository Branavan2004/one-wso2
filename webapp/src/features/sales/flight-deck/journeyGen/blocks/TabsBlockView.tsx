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

import { useState } from "react";
import { Box, Tab, Tabs, Typography } from "@wso2/oxygen-ui";
import type { TabItem } from "../blockShapes";
import { PartSources } from "../SourceLinks";

/** One tab per alternative (a pillar, a competitor), each holding a short text. */
export default function TabsBlockView({ tabs, id }: { tabs: TabItem[]; id: string }) {
  const [active, setActive] = useState(0);
  const current = Math.min(active, tabs.length - 1);
  const tab = tabs[current];
  return (
    <Box>
      <Tabs value={current} onChange={(_, value: number) => setActive(value)} variant="scrollable" scrollButtons="auto" aria-label="Choose one" sx={{ borderBottom: 1, borderColor: "divider", mb: 2 }}>
        {tabs.map((t, i) => <Tab key={i} label={t.label} id={`${id}-tab-${i}`} aria-controls={`${id}-panel-${i}`} />)}
      </Tabs>
      <Box role="tabpanel" id={`${id}-panel-${current}`} aria-labelledby={`${id}-tab-${current}`}>
        {tab.paragraphs.map((p, i) => <Typography key={i} sx={{ mb: 1.25, lineHeight: 1.65, overflowWrap: "anywhere" }}>{p}</Typography>)}
        {tab.bullets.length > 0 && (
          <Box component="ul" sx={{ m: 0, mb: 1, pl: 2.5, display: "grid", gap: 0.75 }}>
            {tab.bullets.map((b, i) => <Typography key={i} component="li" sx={{ lineHeight: 1.55, overflowWrap: "anywhere" }}>{b}</Typography>)}
          </Box>
        )}
        <PartSources numbers={tab.sources} />
      </Box>
    </Box>
  );
}
