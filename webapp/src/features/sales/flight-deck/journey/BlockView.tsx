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

import { useId, useState } from "react";
import { Alert, Box, Button, Chip, Stack, Tab, Tabs, Typography } from "@wso2/oxygen-ui";
import type { AccordionBlock, Block, CalloutBlock, CardsBlock, QuizBlock, StepsBlock, TableBlock, TabsBlock, TextBlock } from "./blocks";
import { isBlock } from "./blocks";

const Paras = ({ paragraphs, bullets }: { paragraphs: string[]; bullets?: string[] }) => (
  <Stack spacing={1}>
    {paragraphs.map((p, i) => <Typography key={i} variant="body2">{p}</Typography>)}
    {bullets && bullets.length > 0 && <Box component="ul" sx={{ m: 0, pl: 2.5 }}>{bullets.map((b, i) => <li key={i}><Typography variant="body2">{b}</Typography></li>)}</Box>}
  </Stack>
);

function TextView({ b }: { b: TextBlock }) {
  return <Stack spacing={1}>{b.heading && <Typography variant="h6">{b.heading}</Typography>}<Paras paragraphs={b.paragraphs} bullets={b.bullets} /></Stack>;
}

function CardsView({ b }: { b: CardsBlock }) {
  const [tag, setTag] = useState<string | null>(null);
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const tags = [...new Set(b.cards.map((c) => c.tag).filter((t): t is string => !!t))];
  const shown = b.cards.map((c, i) => ({ c, i })).filter(({ c }) => b.mode !== "filter" || !tag || c.tag === tag);
  return (
    <Stack spacing={1.5}>
      {b.mode === "filter" && tags.length > 0 && (
        <Stack direction="row" spacing={1} role="group" aria-label="Filter by tag" sx={{ flexWrap: "wrap", gap: 1 }}>
          <Chip label="All" color={tag === null ? "primary" : "default"} aria-pressed={tag === null} onClick={() => setTag(null)} />
          {tags.map((t) => <Chip key={t} label={t} color={tag === t ? "primary" : "default"} aria-pressed={tag === t} onClick={() => setTag(t)} />)}
        </Stack>
      )}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" }, gap: 2 }}>
        {shown.map(({ c, i }) => {
          const back = b.mode === "flip" && flipped.has(i);
          const body = (
            <Box sx={{ p: 2, border: 1, borderColor: "divider", borderRadius: 2, height: "100%", textAlign: "left" }}>
              {c.stat && !back && <Typography sx={{ fontWeight: 700, fontSize: 28 }}>{c.stat}</Typography>}
              <Typography sx={{ fontWeight: 600 }}>{back ? "Detail" : c.title}</Typography>
              <Typography variant="body2" color="text.secondary">{back ? (c.back ?? c.body) : c.body}</Typography>
              {c.tag && !back && <Chip size="small" label={c.tag} sx={{ mt: 1 }} />}
            </Box>
          );
          return b.mode === "flip" ? (
            <Box key={i} component="button" type="button" aria-pressed={back} onClick={() => setFlipped((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })} sx={{ all: "unset", cursor: "pointer", display: "block", "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 } }}>{body}</Box>
          ) : <Box key={i}>{body}</Box>;
        })}
      </Box>
    </Stack>
  );
}

function TabsView({ b }: { b: TabsBlock }) {
  const [i, setI] = useState(0);
  const id = useId();
  const t = b.tabs[i] ?? b.tabs[0];
  return (
    <Box>
      <Tabs value={i} onChange={(_, v: number) => setI(v)} variant="scrollable" aria-label="Section tabs">
        {b.tabs.map((x, n) => <Tab key={n} id={`${id}-tab-${n}`} aria-controls={`${id}-panel`} label={x.label} />)}
      </Tabs>
      <Box role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${i}`} sx={{ pt: 2 }}><Paras paragraphs={t.paragraphs} bullets={t.bullets} /></Box>
    </Box>
  );
}

function StepsView({ b }: { b: StepsBlock }) {
  const [at, setI] = useState(0);
  const i = Math.min(at, b.steps.length - 1);
  const s = b.steps[i];
  return (
    <Stack spacing={1.5}>
      <Typography variant="caption" color="text.secondary">{b.mode === "deck" ? "Slide" : "Step"} {i + 1} of {b.steps.length}</Typography>
      <Box sx={{ p: 2, border: 1, borderColor: "divider", borderRadius: 2 }}>
        <Typography sx={{ fontWeight: 600 }}>{s.title}</Typography>
        <Typography variant="body2">{s.body}</Typography>
      </Box>
      <Stack direction="row" spacing={1}>
        <Button size="small" disabled={i === 0} onClick={() => setI(i - 1)}>Back</Button>
        <Button size="small" variant="contained" disabled={i === b.steps.length - 1} onClick={() => setI(i + 1)}>Next</Button>
      </Stack>
    </Stack>
  );
}

function AccordionView({ b }: { b: AccordionBlock }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <Stack spacing={1}>
      {b.items.map((it, i) => (
        <Box key={i} sx={{ border: 1, borderColor: "divider", borderRadius: 2 }}>
          <Button fullWidth aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} sx={{ justifyContent: "flex-start", textTransform: "none", p: 1.5 }}>{it.label}</Button>
          {open === i && <Typography variant="body2" sx={{ px: 1.5, pb: 1.5 }}>{it.detail}</Typography>}
        </Box>
      ))}
    </Stack>
  );
}

function TableView({ b }: { b: TableBlock }) {
  return (
    <Box sx={{ overflowX: "auto" }}>
      <Box component="table" sx={{ borderCollapse: "collapse", width: "100%", "& th, & td": { border: 1, borderColor: "divider", p: 1, textAlign: "left", verticalAlign: "top", fontSize: 14 } }}>
        <thead><tr>{b.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>{b.rows.map((r, i) => <tr key={i}>{b.columns.map((_, j) => <td key={j}>{r[j] ?? ""}</td>)}</tr>)}</tbody>
      </Box>
    </Box>
  );
}

const CALLOUT: Record<CalloutBlock["kind"], { severity: "info" | "warning"; label: string }> = {
  info: { severity: "info", label: "Note" },
  internal: { severity: "warning", label: "Internal only" },
  gap: { severity: "warning", label: "Content gap" },
};
function CalloutView({ b }: { b: CalloutBlock }) {
  const c = CALLOUT[b.kind];
  return <Alert severity={c.severity}><strong>{c.label}. </strong>{b.text}</Alert>;
}

/** Ungraded knowledge check. Answers are locked once chosen and are not stored. */
function QuizView({ b }: { b: QuizBlock }) {
  const [picked, setPicked] = useState<Record<number, number>>({});
  const done = b.questions.every((_, i) => picked[i] !== undefined);
  const score = b.questions.filter((q, i) => picked[i] === q.answer).length;
  return (
    <Stack spacing={2}>
      {b.questions.map((q, qi) => {
        const p = picked[qi];
        return (
          <Box key={qi} role="group" aria-label={q.q}>
            <Typography sx={{ fontWeight: 600 }}>{qi + 1}. {q.q}</Typography>
            <Stack spacing={0.75} sx={{ mt: 1 }}>
              {q.options.map((o, oi) => (
                <Button key={oi} variant="outlined" size="small" aria-disabled={p !== undefined} onClick={() => { if (p === undefined) setPicked((s) => ({ ...s, [qi]: oi })); }}
                  color={p === undefined ? "primary" : oi === q.answer ? "success" : oi === p ? "error" : "inherit"} sx={{ justifyContent: "flex-start", textTransform: "none" }}>
                  {p !== undefined && (oi === q.answer ? "✓ " : oi === p ? "✗ " : "")}{o}
                </Button>
              ))}
            </Stack>
            {p !== undefined && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>{p === q.answer ? "Correct. " : `Not quite. The right answer is "${q.options[q.answer]}". `}{q.why}</Typography>}
          </Box>
        );
      })}
      {done && <Alert severity={score >= b.passMark ? "success" : "info"}>{score} of {b.questions.length} correct. {score >= b.passMark ? "Passed." : `Pass mark is ${b.passMark}.`}</Alert>}
    </Stack>
  );
}

/** Renders one block, or a plain notice when the stored data is not a block we can show. */
export default function BlockView({ block }: { block: unknown }) {
  if (!isBlock(block)) return <Alert severity="warning">This section can&apos;t be displayed.</Alert>;
  const b: Block = block;
  // Keyed on the block, so a block that is edited or reloaded starts with fresh state.
  const key = JSON.stringify(b);
  switch (b.type) {
    case "text": return <TextView key={key} b={b} />;
    case "cards": return <CardsView key={key} b={b} />;
    case "tabs": return <TabsView key={key} b={b} />;
    case "steps": return <StepsView key={key} b={b} />;
    case "accordion": return <AccordionView key={key} b={b} />;
    case "table": return <TableView key={key} b={b} />;
    case "callout": return <CalloutView key={key} b={b} />;
    case "quiz": return <QuizView key={key} b={b} />;
  }
}
