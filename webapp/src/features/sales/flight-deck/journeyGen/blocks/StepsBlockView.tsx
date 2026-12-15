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
import { Box, Button, Stack, Typography } from "@wso2/oxygen-ui";
import { ArrowLeftIcon, ArrowRightIcon } from "@wso2/oxygen-ui-icons-react";

import type { StepItem } from "../blockShapes";
import { PartSources } from "../SourceLinks";

/** An ordered sequence: a deck shows one big slide at a time, a stepper shows the numbered steps with the chosen one open. */
export default function StepsBlockView({ mode, items, id }: { mode: "deck" | "stepper"; items: StepItem[]; id: string }) {
  const [active, setActive] = useState(0);
  const current = Math.min(active, items.length - 1);
  const item = items[current];
  const last = items.length - 1;
  // The arrows move focus between the steps (wrapping; Home and End go to the ends); Enter and Space then open the step, as on any button.
  const moveFocus = (event: React.KeyboardEvent, index: number) => {
    const step = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[event.key];
    const target = step !== undefined ? (index + step + items.length) % items.length : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (target < 0) return;
    event.preventDefault();
    document.getElementById(`${id}-tab-${target}`)?.focus();
  };
  return (
    <Box>
      {mode === "stepper" && (
        <Stack direction="row" role="tablist" aria-label="Steps" useFlexGap spacing={1} sx={{ mb: 2, flexWrap: "wrap" }}>
          {items.map((s, i) => (
            // Only the open step is a Tab stop: Tab enters the list there and then leaves it.
            <Button key={i} role="tab" id={`${id}-tab-${i}`} aria-controls={`${id}-panel-${i}`} aria-selected={i === current} tabIndex={i === current ? 0 : -1} onKeyDown={(event: React.KeyboardEvent) => moveFocus(event, i)} size="small" variant={i === current ? "contained" : "outlined"} onClick={() => setActive(i)} aria-label={`Step ${i + 1}: ${s.title}`}>{i + 1}</Button>
          ))}
        </Stack>
      )}
      <Box {...(mode === "stepper" ? { role: "tabpanel", id: `${id}-panel-${current}`, "aria-labelledby": `${id}-tab-${current}` } : {})} sx={{ p: { xs: 2, md: mode === "deck" ? 4 : 2.5 }, minHeight: mode === "deck" ? 220 : undefined, border: 1, borderColor: "divider", borderRadius: "10px", bgcolor: "action.hover" }}>
        <Typography className="hud-eyebrow" variant="caption" sx={{ display: "block", mb: 1, fontWeight: 700 }}>{mode === "deck" ? "Slide" : "Step"} {current + 1} of {items.length}</Typography>
        <Typography component="h4" sx={{ fontWeight: 700, fontSize: mode === "deck" ? "1.5rem" : "1.1rem", mb: 1, overflowWrap: "anywhere" }}>{item.title}</Typography>
        {item.body && <Typography sx={{ lineHeight: 1.65, overflowWrap: "anywhere" }}>{item.body}</Typography>}
        <PartSources numbers={item.sources} />
      </Box>
      <Stack direction="row" spacing={1} sx={{ mt: 1.5, justifyContent: "space-between", alignItems: "center" }}>
        <Button size="small" startIcon={<ArrowLeftIcon size={14} aria-hidden />} disabled={current === 0} onClick={() => setActive(current - 1)}>Back</Button>
        <Typography variant="caption" color="text.secondary" aria-hidden>{current + 1} / {items.length}</Typography>
        <Button size="small" endIcon={<ArrowRightIcon size={14} aria-hidden />} disabled={current === last} onClick={() => setActive(current + 1)}>Next</Button>
      </Stack>
    </Box>
  );
}
