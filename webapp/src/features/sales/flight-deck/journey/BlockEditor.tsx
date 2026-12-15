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

import { useState, type ReactNode } from "react";
import { Box, Button, MenuItem, Radio, Stack, TextField, Typography } from "@wso2/oxygen-ui";
import { PlusIcon, Trash2Icon } from "@wso2/oxygen-ui-icons-react";
import type { Block, CardsBlock, TabsBlock } from "./blocks";

/** Blank-line separated paragraphs in one box, and the list they make. */
const toParagraphs = (t: string): string[] => t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const toLines = (t: string): string[] => t.split("\n").map((l) => l.trim()).filter(Boolean);

function Area({ label, value, onChange, hint, rows = 3 }: { label: string; value: string; onChange: (v: string) => void; hint?: string; rows?: number }) {
  return <TextField fullWidth multiline minRows={rows} size="small" label={label} helperText={hint} value={value} onChange={(e) => onChange(e.target.value)} />;
}

/**
 * A paragraphs or lines box. It keeps the raw text being typed (a trailing space or a new line is not yet part of any
 * item), and shows the items instead when they change from outside, such as after a row is removed.
 */
function ListArea({ label, items, onChange, mode, hint }: { label: string; items: string[]; onChange: (v: string[]) => void; mode: "paragraphs" | "lines"; hint?: string }) {
  const join = mode === "paragraphs" ? "\n\n" : "\n";
  const parse = mode === "paragraphs" ? toParagraphs : toLines;
  const [text, setText] = useState(items.join(join));
  const shown = JSON.stringify(parse(text)) === JSON.stringify(items) ? text : items.join(join);
  return <Area label={label} hint={hint} rows={mode === "paragraphs" ? 4 : 3} value={shown} onChange={(t) => { setText(t); onChange(parse(t)); }} />;
}

function Entries<T>({ items, onChange, make, noun, minimum = 1, children }: { items: T[]; onChange: (v: T[]) => void; make: () => T; noun: string; minimum?: number; children: (item: T, set: (v: T) => void, n: number) => ReactNode }) {
  return (
    <Stack spacing={1.5}>
      {items.map((item, n) => (
        <Box key={n} sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}>
          <Stack spacing={1.25}>
            {children(item, (v) => onChange(items.map((x, i) => (i === n ? v : x))), n)}
            <Box><Button size="small" color="error" startIcon={<Trash2Icon size={14} />} disabled={items.length <= minimum} onClick={() => onChange(items.filter((_, i) => i !== n))}>Remove {noun} {n + 1}</Button></Box>
          </Stack>
        </Box>
      ))}
      <Box><Button size="small" variant="outlined" startIcon={<PlusIcon size={14} />} onClick={() => onChange([...items, make()])}>Add {noun}</Button></Box>
    </Stack>
  );
}

const Field = ({ label, value, onChange, max }: { label: string; value: string; onChange: (v: string) => void; max?: number }) => (
  <TextField fullWidth size="small" label={label} value={value} onChange={(e) => onChange(e.target.value)} slotProps={{ htmlInput: { maxLength: max } }} />
);

const Choice = ({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) => (
  <TextField select fullWidth size="small" label={label} value={value} onChange={(e) => onChange(e.target.value)}>
    {options.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
  </TextField>
);

/** The form for one block. Plain fields, no code; the page shows the result beside it as it will look. */
export default function BlockEditor({ block, onChange }: { block: Block; onChange: (b: Block) => void }) {
  switch (block.type) {
    case "text":
      return (
        <Stack spacing={1.5}>
          <Field label="Heading (optional)" value={block.heading ?? ""} onChange={(v) => onChange({ ...block, heading: v || undefined })} max={200} />
          <ListArea label="Paragraphs" mode="paragraphs" hint="Leave a blank line between paragraphs." items={block.paragraphs} onChange={(v) => onChange({ ...block, paragraphs: v })} />
          <ListArea label="Bullet points (optional)" mode="lines" hint="One bullet per line." items={block.bullets ?? []} onChange={(v) => onChange({ ...block, bullets: v.length ? v : undefined })} />
        </Stack>
      );
    case "cards":
      return (
        <Stack spacing={1.5}>
          <Choice label="How the cards behave" value={block.mode} options={[["static", "Just show them"], ["flip", "Tap a card to see more"], ["filter", "Filter by tag"]]} onChange={(v) => onChange({ ...block, mode: v as typeof block.mode })} />
          <Entries items={block.cards} noun="card" onChange={(cards) => onChange({ ...block, cards })} make={(): CardsBlock["cards"][number] => ({ title: "", body: "" })}>
            {(c, set) => (
              <>
                <Field label="Title" value={c.title} onChange={(v) => set({ ...c, title: v })} max={200} />
                <Area label="Text" rows={2} value={c.body} onChange={(v) => set({ ...c, body: v })} />
                <Field label="Big number (optional)" value={c.stat ?? ""} onChange={(v) => set({ ...c, stat: v || undefined })} max={20} />
                {block.mode === "filter" && <Field label="Tag" value={c.tag ?? ""} onChange={(v) => set({ ...c, tag: v || undefined })} max={40} />}
                {block.mode === "flip" && <Area label="Back of the card" rows={2} value={c.back ?? ""} onChange={(v) => set({ ...c, back: v || undefined })} />}
              </>
            )}
          </Entries>
        </Stack>
      );
    case "tabs":
      return (
        <Entries items={block.tabs} noun="tab" onChange={(tabs) => onChange({ ...block, tabs })} make={(): TabsBlock["tabs"][number] => ({ label: "", paragraphs: [""] })}>
          {(t, set) => (
            <>
              <Field label="Tab name" value={t.label} onChange={(v) => set({ ...t, label: v })} max={60} />
              <ListArea label="Paragraphs" mode="paragraphs" hint="Leave a blank line between paragraphs." items={t.paragraphs} onChange={(v) => set({ ...t, paragraphs: v })} />
              <ListArea label="Bullet points (optional)" mode="lines" items={t.bullets ?? []} onChange={(v) => set({ ...t, bullets: v.length ? v : undefined })} />
            </>
          )}
        </Entries>
      );
    case "steps":
      return (
        <Stack spacing={1.5}>
          <Choice label="Shown as" value={block.mode} options={[["deck", "Slides"], ["stepper", "Steps"]]} onChange={(v) => onChange({ ...block, mode: v as typeof block.mode })} />
          <Entries items={block.steps} noun="step" onChange={(steps) => onChange({ ...block, steps })} make={() => ({ title: "", body: "" })}>
            {(s, set) => (
              <>
                <Field label="Title" value={s.title} onChange={(v) => set({ ...s, title: v })} max={200} />
                <Area label="Text" rows={2} value={s.body} onChange={(v) => set({ ...s, body: v })} />
              </>
            )}
          </Entries>
        </Stack>
      );
    case "accordion":
      return (
        <Entries items={block.items} noun="item" onChange={(items) => onChange({ ...block, items })} make={() => ({ label: "", detail: "" })}>
          {(i, set) => (
            <>
              <Field label="What the person sees (tap to open)" value={i.label} onChange={(v) => set({ ...i, label: v })} max={200} />
              <Area label="What it opens to" rows={2} value={i.detail} onChange={(v) => set({ ...i, detail: v })} />
            </>
          )}
        </Entries>
      );
    case "table":
      return (
        <Stack spacing={1.5}>
          <Typography variant="caption" color="text.secondary">Columns. Renaming a heading keeps what is in its cells; removing a column removes only its cells.</Typography>
          {block.columns.map((c, i) => (
            <Stack key={i} direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Field label={`Column ${i + 1} heading`} value={c} onChange={(v) => onChange({ ...block, columns: block.columns.map((x, j) => (j === i ? v : x)) })} max={100} />
              <Button size="small" color="error" disabled={block.columns.length <= 1} aria-label={`Remove column ${i + 1}`}
                onClick={() => onChange({ ...block, columns: block.columns.filter((_, j) => j !== i), rows: block.rows.map((r) => r.filter((_, j) => j !== i)) })}><Trash2Icon size={14} /></Button>
            </Stack>
          ))}
          <Box><Button size="small" variant="outlined" startIcon={<PlusIcon size={14} />} onClick={() => onChange({ ...block, columns: [...block.columns, ""], rows: block.rows.map((r) => [...r, ""]) })}>Add a column</Button></Box>
          <Entries items={block.rows} noun="row" minimum={0} onChange={(rows) => onChange({ ...block, rows })} make={() => block.columns.map(() => "")}>
            {(row, set) => block.columns.map((col, i) => <Field key={i} label={col || `Column ${i + 1}`} value={row[i] ?? ""} onChange={(v) => set(block.columns.map((_, j) => (j === i ? v : (row[j] ?? ""))))} />)}
          </Entries>
        </Stack>
      );
    case "callout":
      return (
        <Stack spacing={1.5}>
          <Choice label="Kind" value={block.kind} options={[["info", "Note"], ["internal", "Internal only (not for customers)"], ["gap", "Content gap (something is missing)"]]} onChange={(v) => onChange({ ...block, kind: v as typeof block.kind })} />
          <Area label="Text" rows={2} value={block.text} onChange={(v) => onChange({ ...block, text: v })} />
        </Stack>
      );
    case "quiz":
      return (
        <Stack spacing={1.5}>
          <TextField size="small" type="number" label="Right answers needed to pass" value={block.passMark} onChange={(e) => onChange({ ...block, passMark: Math.min(block.questions.length, Math.max(0, Math.trunc(Number(e.target.value) || 0))) })} slotProps={{ htmlInput: { min: 0, max: block.questions.length } }} />
          <Entries items={block.questions} noun="question" onChange={(questions) => onChange({ ...block, questions, passMark: Math.min(block.passMark, questions.length) })} make={() => ({ q: "", options: ["", ""], answer: 0, why: "" })}>
            {(q, set) => (
              <>
                <Field label="Question" value={q.q} onChange={(v) => set({ ...q, q: v })} max={300} />
                <Typography variant="caption" color="text.secondary">Answers. Mark the right one.</Typography>
                {q.options.map((o, i) => (
                  <Stack key={i} direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <Radio size="small" checked={q.answer === i} onChange={() => set({ ...q, answer: i })} slotProps={{ input: { "aria-label": `Answer ${i + 1} is right` } }} />
                    <Field label={`Answer ${i + 1}`} value={o} onChange={(v) => set({ ...q, options: q.options.map((x, j) => (j === i ? v : x)) })} max={200} />
                    <Button size="small" color="error" disabled={q.options.length <= 2} aria-label={`Remove answer ${i + 1}`}
                      onClick={() => set({ ...q, options: q.options.filter((_, j) => j !== i), answer: q.answer === i ? -1 : q.answer > i ? q.answer - 1 : q.answer })}><Trash2Icon size={14} /></Button>
                  </Stack>
                ))}
                <Box><Button size="small" onClick={() => set({ ...q, options: [...q.options, ""] })}>Add an answer</Button></Box>
                <Area label="Why that answer is right" rows={2} value={q.why} onChange={(v) => set({ ...q, why: v })} />
              </>
            )}
          </Entries>
        </Stack>
      );
  }
}
