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

import { Box, Typography } from "@wso2/oxygen-ui";
import type { Part } from "../blockShapes";
import { PartSources } from "../SourceLinks";

/** Heading, paragraphs and bullets; each paragraph and bullet names its sources under it when they are shown. */
export default function TextBlockView({ heading, paragraphs, bullets }: { heading?: string; paragraphs: Part[]; bullets: Part[] }) {
  return (
    <Box>
      {heading && <Typography component="h3" sx={{ fontWeight: 700, fontSize: "1.15rem", mb: 1 }}>{heading}</Typography>}
      {paragraphs.map((p, i) => (
        <Box key={i} sx={{ mb: 1.5 }}>
          <Typography sx={{ lineHeight: 1.65, overflowWrap: "anywhere" }}>{p.text}</Typography>
          <PartSources numbers={p.sources} />
        </Box>
      ))}
      {bullets.length > 0 && (
        <Box component="ul" sx={{ m: 0, pl: 2.5, display: "grid", gap: 1 }}>
          {bullets.map((b, i) => (
            <Box key={i} component="li">
              <Typography component="span" sx={{ lineHeight: 1.55, overflowWrap: "anywhere" }}>{b.text}</Typography>
              <PartSources numbers={b.sources} />
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
