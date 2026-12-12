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

import { Box, Stack, Typography } from "@wso2/oxygen-ui";
import type { JourneyBlock } from "./blockShapes";
import AccordionBlockView from "./blocks/AccordionBlockView";
import CalloutBlockView from "./blocks/CalloutBlockView";
import CardsBlockView from "./blocks/CardsBlockView";
import MediaBlockView from "./blocks/MediaBlockView";
import QuizBlockView from "./blocks/QuizBlockView";
import StepsBlockView from "./blocks/StepsBlockView";
import TableBlockView from "./blocks/TableBlockView";
import TabsBlockView from "./blocks/TabsBlockView";
import TextBlockView from "./blocks/TextBlockView";
import type { JourneySource } from "./journeyTypes";
import { SourceChip, SourcesContext } from "./SourceLinks";

/** Stands for what a block holds, so that a block showing other content is a new one (a tab chosen, a quiz answered, do not carry over). */
function fingerprint(block: JourneyBlock): string {
  const text = JSON.stringify(block);
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return `${text.length}-${hash}`;
}

function BlockView({ block, id }: { block: JourneyBlock; id: string }) {
  switch (block.type) {
    case "text": return <TextBlockView heading={block.heading} paragraphs={block.paragraphs} bullets={block.bullets} />;
    case "cards": return <CardsBlockView mode={block.mode} items={block.items} />;
    case "tabs": return <TabsBlockView tabs={block.tabs} id={id} />;
    case "steps": return <StepsBlockView mode={block.mode} items={block.items} id={id} />;
    case "accordion": return <AccordionBlockView items={block.items} />;
    case "table": return <TableBlockView columns={block.columns} rows={block.rows} />;
    case "callout": return <CalloutBlockView kind={block.kind} text={block.text} sources={block.sources} />;
    case "quiz": return <QuizBlockView questions={block.questions} passMark={block.passMark} id={id} />;
    case "media": return <MediaBlockView items={block.items} />;
  }
}

/**
 * The block of one section, drawn in the Flight Deck look. When `showSources` is on, every part names the contents it was written from
 * under it, and the contents the section used are listed at the bottom; each links to the content on its page.
 */
export default function JourneyBlocks({ blocks, sources, showSources, idPrefix }: { blocks: JourneyBlock[]; sources: JourneySource[]; showSources: boolean; idPrefix: string }) {
  const used = [...new Set(blocks.flatMap((b) => b.sources))].filter((n) => sources[n - 1]);
  return (
    <SourcesContext.Provider value={{ sources, show: showSources }}>
      <Stack spacing={3}>
        {blocks.map((block, i) => <BlockView key={`${i}-${block.type}-${fingerprint(block)}`} block={block} id={`${idPrefix}-${i}`} />)}
        {showSources && used.length > 0 && (
          <Box component="section" aria-label="Sources of this section" sx={{ pt: 1.5, borderTop: "1px solid var(--fd-line)" }}>
            <Typography className="hud-eyebrow" variant="caption" sx={{ display: "block", mb: 0.75, fontWeight: 700 }}>Sources</Typography>
            <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 0.5 }}>
              {used.map((n) => <li key={n}><SourceChip number={n} source={sources[n - 1]} /></li>)}
            </Box>
          </Box>
        )}
      </Stack>
    </SourcesContext.Provider>
  );
}
