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

import { Accordion, AccordionDetails, AccordionSummary, Typography } from "@wso2/oxygen-ui";
import { ChevronDownIcon } from "@wso2/oxygen-ui-icons-react";
import type { AccordionItem } from "../blockShapes";
import { PartSources } from "../SourceLinks";

/** Tap what you heard, see what it means. */
export default function AccordionBlockView({ items }: { items: AccordionItem[] }) {
  return (
    <div>
      {items.map((item, i) => (
        <Accordion key={i} disableGutters variant="outlined" sx={{ "&:before": { display: "none" } }}>
          <AccordionSummary expandIcon={<ChevronDownIcon size={18} aria-hidden />}>
            <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{item.label}</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Typography sx={{ lineHeight: 1.6, overflowWrap: "anywhere" }}>{item.detail}</Typography>
            <PartSources numbers={item.sources} />
          </AccordionDetails>
        </Accordion>
      ))}
    </div>
  );
}
