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

import { useRef, useState, type ReactNode } from "react";
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControlLabel, IconButton, Radio, RadioGroup, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@wso2/oxygen-ui";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "@wso2/oxygen-ui-icons-react";
import type { JourneyBlock } from "../blockShapes";
import { LIMITS, firstProblem, toWire } from "../blockEdit";
import { copyOf, moved, replaceAt, without } from "../listEdit";
import type { JourneySource } from "../journeyTypes";

const lines = (text: string): string[] => text.split("\n").map((l) => l.trim()).filter(Boolean);

function Txt({ label, value, onChange, max, multiline }: { label: string; value: string | undefined; onChange: (v: string) => void; max: number; multiline?: boolean }) {
  const text = value ?? "";
  return <TextField fullWidth size="small" label={label} value={text} multiline={multiline} minRows={multiline ? 2 : undefined} onChange={(e) => onChange(e.target.value)} error={text.length > max} helperText={text.length > max ? `${text.length} of ${max}: too long` : multiline ? `${text.length} of ${max}` : undefined} />;
}

/** One line per paragraph or bullet. It shows what was typed while that still stands for the value, and the value when the value changed some other way (a tab was moved or removed). */
function LinesField({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  const [typed, setTyped] = useState(() => value.join("\n"));
  const joined = value.join("\n");
  const shown = lines(typed).join("\n") === joined ? typed : joined;
  return <TextField fullWidth size="small" multiline minRows={2} label={label} value={shown} onChange={(e) => { setTyped(e.target.value); onChange(lines(e.target.value)); }} helperText="One on each line" />;
}

/** The linked contents a part was written from; the admin may tick the ones a new part came from, or none. */
function Pick({ picked, sources, onChange }: { picked: number[]; sources: JourneySource[]; onChange: (v: number[]) => void }) {
  if (sources.length === 0) return null;
  return (
    <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75, alignItems: "center" }}>
      <Typography variant="caption" color="text.secondary">From:</Typography>
      {sources.map((s, i) => {
        const on = picked.includes(i + 1);
        return <Chip key={i} size="small" clickable color={on ? "primary" : "default"} variant={on ? "filled" : "outlined"} aria-pressed={on} label={s.title} onClick={() => onChange(on ? picked.filter((n) => n !== i + 1) : [...picked, i + 1].sort((a, b) => a - b))} />;
      })}
    </Stack>
  );
}

function Item({ heading, index, count, onMove, onRemove, canRemove = true, children }: { heading: string; index: number; count: number; onMove: (by: -1 | 1) => void; onRemove: () => void; canRemove?: boolean; children: ReactNode }) {
  return (
    <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 1.5 }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}>
        <Typography variant="subtitle2">{heading} {index + 1}</Typography>
        <Stack direction="row">
          <IconButton size="small" aria-label={`Move ${heading.toLowerCase()} ${index + 1} up`} disabled={index === 0} onClick={() => onMove(-1)}><ArrowUpIcon size={14} aria-hidden /></IconButton>
          <IconButton size="small" aria-label={`Move ${heading.toLowerCase()} ${index + 1} down`} disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDownIcon size={14} aria-hidden /></IconButton>
          <IconButton size="small" color="error" aria-label={`Remove ${heading.toLowerCase()} ${index + 1}`} disabled={!canRemove} onClick={onRemove}><Trash2Icon size={14} aria-hidden /></IconButton>
        </Stack>
      </Stack>
      <Stack spacing={1.25}>{children}</Stack>
    </Box>
  );
}

function Add({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return <Box><Button size="small" startIcon={<PlusIcon size={14} aria-hidden />} onClick={onClick} disabled={disabled}>{label}</Button></Box>;
}

type Editor<T extends JourneyBlock> = { block: T; sources: JourneySource[]; set: (next: T) => void };

function PartsEditor({ heading, parts, max, sources, onChange }: { heading: string; parts: { text: string; sources: number[] }[]; max: number; sources: JourneySource[]; onChange: (next: { text: string; sources: number[] }[]) => void }) {
  return (
    <>
      {parts.map((p, i) => (
        <Item key={i} heading={heading} index={i} count={parts.length} onMove={(by) => onChange(moved(parts, i, by))} onRemove={() => onChange(without(parts, i))}>
          <Txt label="Text" multiline value={p.text} max={heading === "Paragraph" ? LIMITS.paragraph : LIMITS.bullet} onChange={(text) => onChange(replaceAt(parts, i, { ...p, text }))} />
          <Pick picked={p.sources} sources={sources} onChange={(s) => onChange(replaceAt(parts, i, { ...p, sources: s }))} />
        </Item>
      ))}
      <Add label={`Add ${heading.toLowerCase()}`} disabled={parts.length >= max} onClick={() => onChange([...parts, { text: "", sources: [] }])} />
    </>
  );
}

function TextEditor({ block, sources, set }: Editor<Extract<JourneyBlock, { type: "text" }>>) {
  return (
    <Stack spacing={1.5}>
      <Txt label="Heading (optional)" value={block.heading} max={LIMITS.heading} onChange={(heading) => set({ ...block, heading })} />
      <PartsEditor heading="Paragraph" parts={block.paragraphs} max={LIMITS.paragraphs} sources={sources} onChange={(paragraphs) => set({ ...block, paragraphs })} />
      <PartsEditor heading="Bullet" parts={block.bullets} max={LIMITS.bullets} sources={sources} onChange={(bullets) => set({ ...block, bullets })} />
    </Stack>
  );
}

function CardsEditor({ block, sources, set }: Editor<Extract<JourneyBlock, { type: "cards" }>>) {
  const items = block.items;
  return (
    <Stack spacing={1.5}>
      {items.map((c, i) => (
        <Item key={i} heading="Card" index={i} count={items.length} canRemove={items.length > 1} onMove={(by) => set({ ...block, items: moved(items, i, by) })} onRemove={() => set({ ...block, items: without(items, i) })}>
          <Txt label="Title" value={c.title} max={LIMITS.cardTitle} onChange={(title) => set({ ...block, items: replaceAt(items, i, { ...c, title }) })} />
          <Txt label="Text" multiline value={c.body} max={LIMITS.cardBody} onChange={(body) => set({ ...block, items: replaceAt(items, i, { ...c, body }) })} />
          {block.mode === "static" && <Txt label="Big number (optional)" value={c.bigNumber} max={LIMITS.bigNumber} onChange={(bigNumber) => set({ ...block, items: replaceAt(items, i, { ...c, bigNumber }) })} />}
          {block.mode === "flip" && <Txt label="Back of the card" multiline value={c.back} max={LIMITS.back} onChange={(back) => set({ ...block, items: replaceAt(items, i, { ...c, back }) })} />}
          {block.mode === "filter" && <Txt label="Tag" value={c.tag} max={LIMITS.tag} onChange={(tag) => set({ ...block, items: replaceAt(items, i, { ...c, tag }) })} />}
          <Pick picked={c.sources} sources={sources} onChange={(s) => set({ ...block, items: replaceAt(items, i, { ...c, sources: s }) })} />
        </Item>
      ))}
      <Add label="Add card" disabled={items.length >= LIMITS.cards} onClick={() => set({ ...block, items: [...items, { title: "", body: "", sources: [] }] })} />
    </Stack>
  );
}

function TabsEditor({ block, sources, set }: Editor<Extract<JourneyBlock, { type: "tabs" }>>) {
  const tabs = block.tabs;
  return (
    <Stack spacing={1.5}>
      {tabs.map((t, i) => (
        <Item key={i} heading="Tab" index={i} count={tabs.length} canRemove={tabs.length > 2} onMove={(by) => set({ ...block, tabs: moved(tabs, i, by) })} onRemove={() => set({ ...block, tabs: without(tabs, i) })}>
          <Txt label="Name" value={t.label} max={LIMITS.tabLabel} onChange={(label) => set({ ...block, tabs: replaceAt(tabs, i, { ...t, label }) })} />
          <LinesField label="Paragraphs" value={t.paragraphs} onChange={(paragraphs) => set({ ...block, tabs: replaceAt(tabs, i, { ...t, paragraphs }) })} />
          <LinesField label="Bullets" value={t.bullets} onChange={(bullets) => set({ ...block, tabs: replaceAt(tabs, i, { ...t, bullets }) })} />
          <Pick picked={t.sources} sources={sources} onChange={(s) => set({ ...block, tabs: replaceAt(tabs, i, { ...t, sources: s }) })} />
        </Item>
      ))}
      <Add label="Add tab" disabled={tabs.length >= LIMITS.tabs} onClick={() => set({ ...block, tabs: [...tabs, { label: "", paragraphs: [], bullets: [], sources: [] }] })} />
    </Stack>
  );
}

function StepsEditor({ block, sources, set }: Editor<Extract<JourneyBlock, { type: "steps" }>>) {
  const items = block.items;
  return (
    <Stack spacing={1.5}>
      {items.map((s, i) => (
        <Item key={i} heading="Step" index={i} count={items.length} canRemove={items.length > 2} onMove={(by) => set({ ...block, items: moved(items, i, by) })} onRemove={() => set({ ...block, items: without(items, i) })}>
          <Txt label="Title" value={s.title} max={LIMITS.stepTitle} onChange={(title) => set({ ...block, items: replaceAt(items, i, { ...s, title }) })} />
          <Txt label="Text" multiline value={s.body} max={LIMITS.stepBody} onChange={(body) => set({ ...block, items: replaceAt(items, i, { ...s, body }) })} />
          <Pick picked={s.sources} sources={sources} onChange={(v) => set({ ...block, items: replaceAt(items, i, { ...s, sources: v }) })} />
        </Item>
      ))}
      <Add label="Add step" disabled={items.length >= LIMITS.steps} onClick={() => set({ ...block, items: [...items, { title: "", body: "", sources: [] }] })} />
    </Stack>
  );
}

function AccordionEditor({ block, sources, set }: Editor<Extract<JourneyBlock, { type: "accordion" }>>) {
  const items = block.items;
  return (
    <Stack spacing={1.5}>
      {items.map((it, i) => (
        <Item key={i} heading="Item" index={i} count={items.length} canRemove={items.length > 1} onMove={(by) => set({ ...block, items: moved(items, i, by) })} onRemove={() => set({ ...block, items: without(items, i) })}>
          <Txt label="Title" value={it.label} max={LIMITS.accordionLabel} onChange={(label) => set({ ...block, items: replaceAt(items, i, { ...it, label }) })} />
          <Txt label="Text it opens to" multiline value={it.detail} max={LIMITS.accordionDetail} onChange={(detail) => set({ ...block, items: replaceAt(items, i, { ...it, detail }) })} />
          <Pick picked={it.sources} sources={sources} onChange={(s) => set({ ...block, items: replaceAt(items, i, { ...it, sources: s }) })} />
        </Item>
      ))}
      <Add label="Add item" disabled={items.length >= LIMITS.accordionItems} onClick={() => set({ ...block, items: [...items, { label: "", detail: "", sources: [] }] })} />
    </Stack>
  );
}

function TableEditor({ block, sources, set }: Editor<Extract<JourneyBlock, { type: "table" }>>) {
  const { columns, rows } = block;
  return (
    <Stack spacing={1.5}>
      <Typography variant="subtitle2">Columns</Typography>
      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        {columns.map((c, i) => (
          <Stack key={i} direction="row" sx={{ alignItems: "flex-start", gap: 0.5, flex: "1 1 160px" }}>
            <Txt label={`Column ${i + 1}`} value={c} max={LIMITS.column} onChange={(v) => set({ ...block, columns: replaceAt(columns, i, v) })} />
            <IconButton size="small" color="error" aria-label={`Remove column ${i + 1}`} disabled={columns.length <= 2} onClick={() => set({ ...block, columns: without(columns, i), rows: rows.map((r) => ({ ...r, cells: without(r.cells, i) })) })}><Trash2Icon size={14} aria-hidden /></IconButton>
          </Stack>
        ))}
      </Stack>
      <Add label="Add column" disabled={columns.length >= LIMITS.columns} onClick={() => set({ ...block, columns: [...columns, ""], rows: rows.map((r) => ({ ...r, cells: [...r.cells, ""] })) })} />
      {rows.map((r, i) => (
        <Item key={i} heading="Row" index={i} count={rows.length} canRemove={rows.length > 1} onMove={(by) => set({ ...block, rows: moved(rows, i, by) })} onRemove={() => set({ ...block, rows: without(rows, i) })}>
          {columns.map((c, k) => <Txt key={k} label={c || `Column ${k + 1}`} value={r.cells[k]} max={LIMITS.cell} onChange={(v) => set({ ...block, rows: replaceAt(rows, i, { ...r, cells: replaceAt(r.cells, k, v) }) })} />)}
          <Pick picked={r.sources} sources={sources} onChange={(s) => set({ ...block, rows: replaceAt(rows, i, { ...r, sources: s }) })} />
        </Item>
      ))}
      <Add label="Add row" disabled={rows.length >= LIMITS.rows} onClick={() => set({ ...block, rows: [...rows, { cells: columns.map(() => ""), sources: [] }] })} />
    </Stack>
  );
}

function CalloutEditor({ block, sources, set }: Editor<Extract<JourneyBlock, { type: "callout" }>>) {
  return (
    <Stack spacing={1.5}>
      <ToggleButtonGroup exclusive size="small" value={block.kind} onChange={(_, kind: "info" | "internal" | "gap" | null) => kind && set({ ...block, kind })} aria-label="Kind of note">
        <ToggleButton value="info">Note</ToggleButton>
        <ToggleButton value="internal">Internal only</ToggleButton>
        <ToggleButton value="gap">Missing information</ToggleButton>
      </ToggleButtonGroup>
      <Txt label="Note" multiline value={block.text} max={LIMITS.callout} onChange={(text) => set({ ...block, text })} />
      <Pick picked={block.sources} sources={sources} onChange={(s) => set({ ...block, sources: s })} />
    </Stack>
  );
}

function QuizEditor({ block, sources, set }: Editor<Extract<JourneyBlock, { type: "quiz" }>>) {
  const questions = block.questions;
  return (
    <Stack spacing={1.5}>
      {questions.map((q, i) => {
        const change = (patch: Partial<typeof q>) => set({ ...block, questions: replaceAt(questions, i, { ...q, ...patch }) });
        return (
          <Item key={i} heading="Question" index={i} count={questions.length} canRemove={questions.length > 1} onMove={(by) => set({ ...block, questions: moved(questions, i, by) })} onRemove={() => set({ ...block, questions: without(questions, i) })}>
            <Txt label="Question" multiline value={q.q} max={LIMITS.question} onChange={(v) => change({ q: v })} />
            <RadioGroup value={String(q.answer)} onChange={(_, v) => change({ answer: Number(v) })} aria-label={`Right answer of question ${i + 1}`}>
              {q.options.map((o, k) => (
                <Stack key={k} direction="row" sx={{ alignItems: "flex-start", gap: 0.5 }}>
                  <FormControlLabel value={String(k)} control={<Radio size="small" slotProps={{ input: { "aria-label": `Option ${k + 1} is right` } }} />} label="" sx={{ mr: 0, mt: 0.5 }} />
                  <Txt label={`Option ${k + 1}`} value={o} max={LIMITS.option} onChange={(v) => change({ options: replaceAt(q.options, k, v) })} />
                  <IconButton size="small" color="error" aria-label={`Remove option ${k + 1} of question ${i + 1}`} disabled={q.options.length <= 2} onClick={() => change({ options: without(q.options, k), answer: q.answer === k ? -1 : q.answer > k ? q.answer - 1 : q.answer })}><Trash2Icon size={14} aria-hidden /></IconButton>
                </Stack>
              ))}
            </RadioGroup>
            <Typography variant="caption" color="text.secondary">Tick the circle beside the right answer.</Typography>
            <Add label="Add option" disabled={q.options.length >= LIMITS.options} onClick={() => change({ options: [...q.options, ""] })} />
            <Txt label="Why it is right" multiline value={q.why} max={LIMITS.why} onChange={(v) => change({ why: v })} />
            <Pick picked={q.sources} sources={sources} onChange={(s) => change({ sources: s })} />
          </Item>
        );
      })}
      <Add label="Add question" disabled={questions.length >= LIMITS.questions} onClick={() => set({ ...block, questions: [...questions, { q: "", options: ["", ""], answer: -1, why: "", sources: [] }] })} />
    </Stack>
  );
}

function Fields({ block, sources, set }: { block: JourneyBlock; sources: JourneySource[]; set: (next: JourneyBlock) => void }) {
  switch (block.type) {
    case "text": return <TextEditor block={block} sources={sources} set={set} />;
    case "cards": return <CardsEditor block={block} sources={sources} set={set} />;
    case "tabs": return <TabsEditor block={block} sources={sources} set={set} />;
    case "steps": return <StepsEditor block={block} sources={sources} set={set} />;
    case "accordion": return <AccordionEditor block={block} sources={sources} set={set} />;
    case "table": return <TableEditor block={block} sources={sources} set={set} />;
    case "callout": return <CalloutEditor block={block} sources={sources} set={set} />;
    case "quiz": return <QuizEditor block={block} sources={sources} set={set} />;
    case "media": return null;
  }
}

/** Edit what the AI wrote by hand: the same pieces the section is drawn from, with the same limits. Nothing is sent to the AI. */
export default function JourneyBlockEditorDialog({ block, sources, onSubmit, onClose }: { block: JourneyBlock; sources: JourneySource[]; onSubmit: (wire: Record<string, unknown>) => Promise<string | null>; onClose: () => void }) {
  const [edited, setEdited] = useState<JourneyBlock>(() => copyOf(block));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const sending = useRef(false);
  const problem = firstProblem(edited);

  const save = async () => {
    if (sending.current || problem) return;
    sending.current = true;
    setBusy(true);
    setFailure(null);
    const failed = await onSubmit(toWire(edited));
    sending.current = false;
    setBusy(false);
    if (failed) setFailure(failed);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md" scroll="paper" aria-labelledby="journey-block-editor-title">
      <DialogTitle id="journey-block-editor-title">Edit the draft</DialogTitle>
      <DialogContent dividers>
        <DialogContentText sx={{ mb: 2 }}>Change the words yourself. Nothing is sent to the AI. Your changes become the new draft, and Undo brings the earlier one back. The format stays the same.</DialogContentText>
        <Fields block={edited} sources={sources} set={setEdited} />
        {problem && <Alert severity="warning" sx={{ mt: 2 }}>{problem}</Alert>}
        {failure && <Alert severity="error" sx={{ mt: 2 }}>{failure}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={() => void save()} disabled={busy || problem !== null}>{busy ? "Saving…" : "Save as the new draft"}</Button>
      </DialogActions>
    </Dialog>
  );
}
