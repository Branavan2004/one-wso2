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
import { Box, Button, Card, Chip, ToggleButton, ToggleButtonGroup, Typography } from "@wso2/oxygen-ui";
import type { CardItem } from "../blockShapes";
import { PartSources } from "../SourceLinks";

function Face({ item, flipped }: { item: CardItem; flipped: boolean }) {
  return (
    <Box sx={{ display: "grid", gap: 0.75, textAlign: "left" }}>
      {!flipped && item.tag && <Chip label={item.tag} size="small" variant="outlined" sx={{ justifySelf: "start" }} />}
      {!flipped && item.bigNumber && <Typography className="hud-num" sx={{ fontSize: "2rem", fontWeight: 800, lineHeight: 1.1 }}>{item.bigNumber}</Typography>}
      <Typography component="h4" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>{flipped ? "In short" : item.title}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.55, overflowWrap: "anywhere" }}>{flipped ? item.back : item.body}</Typography>
    </Box>
  );
}

function FlipCard({ item }: { item: CardItem }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <Card variant="outlined" sx={{ height: "100%" }}>
      <Button fullWidth onClick={() => setFlipped((f) => !f)} aria-pressed={flipped} aria-label={`${item.title}: ${flipped ? "show the front" : "show the back"}`} sx={{ display: "flex", flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start", textAlign: "left", p: 2, height: "100%", textTransform: "none", color: "inherit", fontWeight: 400 }}>
        <Face item={item} flipped={flipped} />
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: "auto", pt: 1 }}>{flipped ? "Tap to go back" : "Tap to flip"}</Typography>
      </Button>
      <Box sx={{ px: 2, pb: 1.5 }}><PartSources numbers={item.sources} /></Box>
    </Card>
  );
}

/** A grid of cards: plain, flipping to a second text, or filtered by tag. */
export default function CardsBlockView({ mode, items }: { mode: "static" | "flip" | "filter"; items: CardItem[] }) {
  const [tag, setTag] = useState<string>("");
  const tags = [...new Set(items.map((i) => i.tag).filter((t): t is string => Boolean(t)))];
  const shown = mode === "filter" && tag ? items.filter((i) => i.tag === tag) : items;
  return (
    <Box>
      {mode === "filter" && (
        <ToggleButtonGroup exclusive size="small" value={tag} onChange={(_, value: string | null) => setTag(value ?? "")} aria-label="Filter by tag" sx={{ mb: 2, flexWrap: "wrap" }}>
          <ToggleButton value="">All</ToggleButton>
          {tags.map((t) => <ToggleButton key={t} value={t}>{t}</ToggleButton>)}
        </ToggleButtonGroup>
      )}
      <Box role="list" sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" }, gap: 2 }}>
        {shown.map((item, i) => (
          <Box key={`${item.title}-${i}`} role="listitem">
            {mode === "flip" ? <FlipCard item={item} /> : <Card variant="outlined" sx={{ p: 2, height: "100%" }}><Face item={item} flipped={false} /><PartSources numbers={item.sources} /></Card>}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
